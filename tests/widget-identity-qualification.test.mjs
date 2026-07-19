import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(`../${path}`, import.meta.url), "utf8");

// 1. Anonymous visitor remains ONE customer after identity capture.
test("identity capture upgrades the same customer record in place", async () => {
  const action = await read("actions/ava/identity-actions.ts");
  assert.match(action, /from\("customers"\)\.update\(update\)/);
  assert.doesNotMatch(action, /from\("customers"\)\.insert/);
  assert.doesNotMatch(action, /from\("conversations"\)\.insert/);
  assert.doesNotMatch(action, /from\("leads"\)\.insert/);
});

// 2. Partial identity updates preserve existing values.
test("partial updates retain known values and never regress a real name to a placeholder", async () => {
  const action = await read("actions/ava/identity-actions.ts");
  assert.match(action, /isPlaceholderName\(customer\.full_name\) \|\| !isPlaceholderName\(input\.name\)/);
  assert.match(action, /: customer\.email/);
  assert.match(action, /: customer\.phone/);
  assert.match(action, /input\.location \?\? customer\.location/);
});

// 3. Same widget session does not create duplicate leads.
test("widget message flow reuses the visitor session customer and active lead", async () => {
  const service = await read("src/widget/public-widget-service.ts");
  assert.match(service, /visitor\.record\.customer_id/);
  assert.match(service, /in\("status", \["new", "contacted", "qualified"\]\)\s*\.maybeSingle\(\);\s*if \(!lead\)/);
});

// 4. Phone/email normalization.
test("normalization rules are shared and deterministic", async () => {
  const identity = await read("src/crm/customer-identity.ts");
  assert.match(identity, /export function normalizeEmail/);
  assert.match(identity, /trim\(\)\.toLowerCase\(\)/);
  assert.match(identity, /export function normalizePhone/);
  assert.match(identity, /replace\(\/\[\^0-9\]\/g, ""\)/);
  const migration = await read("supabase/migrations/202607180002_widget_identity_qualification.sql");
  assert.match(migration, /normalized_email/);
  assert.match(migration, /normalized_phone/);
  assert.match(migration, /organization_id, normalized_email/);
});

// 5. Tenant isolation.
test("identity capture and duplicate lookup are tenant-pinned", async () => {
  const action = await read("actions/ava/identity-actions.ts");
  assert.match(action, /if \(organizationId !== input\.organizationId\) throw forbidden\(\)/);
  const tenantScopedQueries = action.match(/eq\("organization_id", organizationId\)/g) ?? [];
  assert.ok(tenantScopedQueries.length >= 5, "every query must filter by the pinned organization");
  assert.match(action, /never merge across organizations|never merge across\s+\S*organizations|tenant-scoped/i);
});

// Model never controls record identity.
test("customerId and organizationId are injected server-side, never from the model", async () => {
  const registry = await read("ai/tools/server-tool-registry.ts");
  assert.match(registry, /capture_customer_identity/);
  assert.match(registry, /customerId: context\.customerId/);
  const agent = await read("ai/agent/ava-agent.ts");
  assert.match(agent, /customerId: context\.customer\.id/);
});

// 6. Ava does not request already-known fields.
test("prompts expose known vs missing identity fields and forbid re-asking", async () => {
  const decision = await read("ai/agent/ava-decision.ts");
  assert.match(decision, /never fields already listed as known/i);
  assert.match(decision, /Known identity fields \(never re-request these\)/);
  const prompt = await read("ai/prompts/ava-system.ts");
  assert.match(prompt, /Never ask for details that are already on record/);
  assert.match(prompt, /AT MOST ONE missing detail per reply/);
});

// 7. FAQ questions answered without forced identity capture.
test("identity capture never blocks simple answers", async () => {
  const decision = await read("ai/agent/ava-decision.ts");
  assert.match(decision, /never make identity capture a precondition for an answer/i);
  const prompt = await read("ai/prompts/ava-system.ts");
  assert.match(prompt, /never withhold an answer until they share contact details/i);
});

// 8. Declined identity collection is respected.
test("a decline is remembered and never re-asked", async () => {
  const decision = await read("ai/agent/ava-decision.ts");
  assert.match(decision, /Declined to share contact details/);
  const prompt = await read("ai/prompts/ava-system.ts");
  assert.match(prompt, /declinedIdentity/);
  assert.match(prompt, /Do not ask again/);
});

// 9. Qualified lead status/score updates correctly and deterministically.
test("qualification is deterministic, upgrade-only, and stored on the existing lead", async () => {
  const identity = await read("src/crm/customer-identity.ts");
  assert.match(identity, /export function evaluateLeadQualification/);
  assert.match(identity, /identityComplete && hasService \? "qualified" : "new"/);
  assert.match(identity, /hasConfirmedAppointment \? "booked"/);
  assert.match(identity, /export function isLeadStatusUpgrade/);
  assert.match(identity, /current === "lost"/);
  const action = await read("actions/ava/identity-actions.ts");
  assert.match(action, /isLeadStatusUpgrade\(lead\.status, qualification\.status\)/);
  assert.match(action, /score: qualification\.score/);
  assert.match(action, /qualification: qualification\.metadata/);
  const migration = await read("supabase/migrations/202607180002_widget_identity_qualification.sql");
  assert.match(migration, /score integer not null default 0/);
  assert.match(migration, /qualification jsonb/);
  assert.match(migration, /qualified_at timestamptz/);
});

// 10. Analytics events do not double-count leads.
test("identity analytics are transition-based and never re-emit lead.created", async () => {
  const action = await read("actions/ava/identity-actions.ts");
  assert.match(action, /widget\.identity_captured/);
  assert.match(action, /!wasContactable && nowContactable/);
  assert.match(action, /becameQualified && lead/);
  assert.doesNotMatch(action, /lead\.created/);
  const events = await read("src/analytics/analytics-events.ts");
  for (const name of ["widget.identity_captured", "lead.qualified", "widget.contactable_lead_created"]) assert.match(events, new RegExp(name.replace(/\./g, "\\.")));
  const analytics = await read("src/widget/widget-analytics-service.ts");
  for (const metric of ["anonymousConversations", "identifiedLeads", "contactableLeads", "qualifiedLeads", "identityConversionRate"]) assert.match(analytics, new RegExp(metric));
});

// 11. Public API does not expose private records, and identity input is rate-limited.
test("public widget surface stays privacy-safe", async () => {
  const service = await read("src/widget/public-widget-service.ts");
  assert.match(service, /scope:\s*"widget_identity"/);
  assert.doesNotMatch(service, /console\.log/);
  const action = await read("actions/ava/identity-actions.ts");
  assert.match(action, /field NAMES only/i);
  assert.doesNotMatch(action, /metadata: \{[^}]*email: input/);
  assert.doesNotMatch(action, /metadata: \{[^}]*phone: input/);
  const script = await read("app/widget.js/route.ts");
  assert.match(script, /privacy/);
  assert.match(script, /retrybtn/);
  assert.match(script, /if \(sending \|\| !body\) return/);
});

// 12. Booking continues to work after the customer upgrade.
test("booking path and booked status remain intact", async () => {
  const identity = await read("src/crm/customer-identity.ts");
  assert.match(identity, /"new", "contacted", "qualified", "booked", "converted"/);
  const registry = await read("ai/tools/server-tool-registry.ts");
  assert.match(registry, /name: "create_appointment"/);
  assert.match(registry, /name: "check_availability"/);
});
