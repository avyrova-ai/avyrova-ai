import assert from "node:assert/strict";
import test from "node:test";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = relativePath => readFile(path.join(root, relativePath), "utf8");

test("production environment diagnostics never include secret values", async () => {
  const environment = await source("lib/env/production.ts");
  const example = await source(".env.example");
  assert.match(environment, /NEXT_PUBLIC_SUPABASE_URL/);
  assert.match(environment, /OPENAI_API_KEY/);
  assert.match(environment, /META_APP_SECRET/);
  assert.match(environment, /Values and secrets are never included/);
  assert.doesNotMatch(example, /(?:OPENAI_API_KEY|GROQ_API_KEY|META_WHATSAPP_TOKEN|META_APP_SECRET)=\S+/);
});

test("every migrated public table enables row level security", async () => {
  const migrationNames = (await readdir(path.join(root, "supabase/migrations"))).filter(name => name.endsWith(".sql"));
  const sql = (await Promise.all(migrationNames.map(name => source(`supabase/migrations/${name}`)))).join("\n");
  const tables = [...sql.matchAll(/create table public\.([a-z_]+)/g)].map(match => match[1]);
  assert.ok(tables.length >= 20);
  for (const table of tables) assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`), `${table} must enable RLS`);
  assert.doesNotMatch(sql, /using\s*\(\s*true\s*\)|with check\s*\(\s*true\s*\)/i);
  assert.match(sql, /ai_usage_conversation_tenant_fkey/);
  assert.match(sql, /ai_usage_message_tenant_fkey/);
});

test("WhatsApp POST webhooks require bounded signed payloads in production", async () => {
  const route = await source("app/api/webhooks/whatsapp/route.ts");
  const security = await source("integrations/whatsapp/webhook-security.ts");
  const proxy = await source("lib/supabase/proxy.ts");
  assert.match(route, /MAX_WEBHOOK_BODY_BYTES/);
  assert.match(route, /x-hub-signature-256/);
  assert.match(route, /NODE_ENV === "production"/);
  assert.match(security, /createHmac\("sha256"/);
  assert.match(security, /timingSafeEqual/);
  assert.match(proxy, /"\/api\/webhooks\/whatsapp"/);
});

test("WhatsApp CRM tools retain the resolved tenant database context", async () => {
  const handler = await source("integrations/whatsapp/whatsapp-conversation-handler.ts");
  const server = await source("ai/server.ts");
  const registry = await source("ai/tools/server-tool-registry.ts");
  assert.match(handler, /createConfiguredAvaAgent\(undefined,context\)/);
  assert.match(server, /createDatabaseToolRegistry\(databaseContext\)/);
  assert.match(registry, /createAvaLead\([\s\S]*databaseContext\)/);
});

test("the Bright Dental demo covers qualification, booking, notes, and handoff", async () => {
  const seed = await source("supabase/seed.sql");
  assert.match(seed, /Bright Dental Clinic/);
  assert.match(seed, /demo_flow":"lead_qualification/);
  assert.match(seed, /demo_flow":"booking/);
  assert.match(seed, /demo_flow":"human_handoff/);
  assert.match(seed, /insert into public\.internal_notes/);
  assert.match(seed, /request_human_handoff/);
});

test("product routes provide loading, empty-state, and safe error recovery foundations", async () => {
  const loading = await source("app/[slug]/loading.tsx");
  const error = await source("app/[slug]/error.tsx");
  const dashboard = await source("components/dashboard-page.tsx");
  const conversations = await source("components/conversations-page.tsx");
  assert.match(loading, /route-loading/);
  assert.match(error, /Try again/);
  assert.doesNotMatch(error, /error\.message/);
  assert.match(dashboard, /EmptyState/);
  assert.match(conversations, /EmptyState/);
});
