import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(`../${path}`, import.meta.url), "utf8");

// Bug 1: get_system_health crashed coercing the 'not_connected' sentinel into the
// integration_status enum when an org had no WhatsApp integration row.
test("get_system_health casts integration status to text before the not_connected fallback", async () => {
  const sql = await read("supabase/migrations/202607170006_reliability_observability.sql");
  assert.match(sql, /select status::text from public\.integrations/);
  assert.doesNotMatch(sql, /select status from public\.integrations[^;]*'whatsapp'[^;]*'not_connected'/);
});

// Bugs 2 & 4: tables created after the phase-2 foundation were missing DML grants
// for authenticated (RLS "permission denied") and service_role (admin client).
test("grant migration restores authenticated + service_role table privileges and keeps visitor sessions server-only", async () => {
  const sql = await read("supabase/migrations/202607180003_grant_authenticated_table_privileges.sql");
  assert.match(sql, /grant select, insert, update, delete on all tables in schema public to authenticated/);
  assert.match(sql, /grant select, insert, update, delete on all tables in schema public to service_role/);
  // widget_visitor_sessions stays revoked from anon/authenticated (admin client only).
  assert.match(sql, /revoke all on public\.widget_visitor_sessions from anon, authenticated/);
});

// Bug 3: saveWidgetSettingsAction used upsert, but widget_settings has no INSERT
// RLS policy (rows are trigger-created), so finishing onboarding failed.
test("saveWidgetSettingsAction updates the trigger-created row instead of upserting", async () => {
  const action = await read("actions/widget-settings.ts");
  assert.match(action, /from\("widget_settings"\)\s*\.update\(/);
  assert.doesNotMatch(action, /from\("widget_settings"\)\s*\.upsert\(/);
});
