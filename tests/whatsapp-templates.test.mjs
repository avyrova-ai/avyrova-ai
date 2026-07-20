import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("the service window is derived from the last inbound message, not stored", async () => {
  const outbound = await source("integrations/whatsapp/outbound-service.ts");
  assert.match(outbound, /SERVICE_WINDOW_HOURS = 24/);
  assert.match(outbound, /eq\("sender_type", "customer"\)/);
  assert.match(outbound, /order\("created_at", \{ ascending: false \}\)/);
  // A stored window column would be a second source of truth that can drift.
  const migration = await source("supabase/migrations/202607210001_whatsapp_templates.sql");
  assert.doesNotMatch(migration, /window_expires_at|service_window_/);
});

test("free-form text is never sent once the window has closed", async () => {
  const outbound = await source("integrations/whatsapp/outbound-service.ts");
  assert.match(outbound, /if \(window\.open\) \{/);
  assert.match(outbound, /this\.whatsapp\.sendTemplateMessage\(/);
  // With no approved template the send is blocked outright rather than attempted.
  assert.match(outbound, /blocked: true/);
  assert.match(outbound, /errorCode: "outside_service_window"/);
});

test("only Meta-approved templates are eligible to send", async () => {
  const outbound = await source("integrations/whatsapp/outbound-service.ts");
  assert.match(outbound, /eq\("status", "approved"\)/);
  assert.match(outbound, /eq\("organization_id", organizationId\)/);
});

test("the conversation handler sends through the single guarded outbound path", async () => {
  const handler = await source("integrations/whatsapp/whatsapp-conversation-handler.ts");
  assert.match(handler, /new WhatsAppOutboundService\(this\.whatsapp, this\.admin\)/);
  assert.match(handler, /outbound\.send\(\{/);
  // Bypassing the gate with a direct transport call would defeat the window rule.
  assert.doesNotMatch(handler, /this\.whatsapp\.sendMessage\(/);
});

test("template names are recorded verbatim and never generated", async () => {
  const actions = await source("actions/whatsapp-templates.ts");
  const panel = await source("components/whatsapp-templates-panel.tsx");
  assert.match(actions, /\^\[a-z0-9_\]\+\$/);
  assert.match(actions, /status: z\.enum\(STATUSES\)\.default\("pending"\)/);
  // No invented names may appear as literal defaults anywhere in the UI.
  assert.doesNotMatch(panel, /name:\s*"[a-z0-9_]{3,}"/);
  assert.match(panel, /exactly_as_approved_in_meta/);
});

test("template mutations are admin-only and tenant scoped", async () => {
  const actions = await source("actions/whatsapp-templates.ts");
  assert.match(actions, /\["owner", "admin"\] as string\[\]\)\.includes\(context\.role\)/);
  // Reads, updates, and deletes filter by organization; the insert pins it directly.
  const filtered = actions.match(/eq\("organization_id", organizationId\)/g) ?? [];
  assert.ok(filtered.length >= 3, `expected list/update/delete to filter by tenant, saw ${filtered.length}`);
  assert.match(actions, /organization_id: organizationId/);
  // The tenant must come from the session, never from caller input.
  assert.doesNotMatch(actions, /organizationId: z\.string|organization_id: parsed\.data/);
  assert.match(actions, /writeAuditEvent\(/);
});

test("the templates table is tenant scoped with admin-only writes and explicit grants", async () => {
  const migration = await source("supabase/migrations/202607210001_whatsapp_templates.sql");
  assert.match(migration, /enable row level security/);
  assert.match(migration, /whatsapp_templates_member_read/);
  assert.match(migration, /has_organization_role\(organization_id,array\['owner','admin'\]/);
  assert.match(migration, /unique index whatsapp_templates_org_name_language_unique/);
  // Tables created after 202607180003 do not inherit its blanket grants.
  assert.match(migration, /grant select, insert, update, delete on public\.whatsapp_templates to service_role/);
});

test("the UI states plainly when an approved template is still required", async () => {
  const panel = await source("components/whatsapp-templates-panel.tsx");
  assert.match(panel, /template types are not\s*\n?\s*approved yet/);
  assert.match(panel, /Not configured/);
  assert.match(panel, /24 hours after a customer’s/);
  for (const purpose of ["appointment_confirmation", "appointment_reminder", "human_followup", "reengagement"])
    assert.match(panel, new RegExp(purpose), `missing purpose ${purpose}`);
});
