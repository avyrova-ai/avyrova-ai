import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("widget setup uses the real runtime and validates origins", async () => {
  const [settings, preview, action] = await Promise.all([
    read("components/widget-settings-panel.tsx"),
    read("components/widget-preview-page.tsx"),
    read("actions/widget-settings.ts"),
  ]);
  assert.match(settings, /WordPress/);
  assert.match(settings, /Shopify/);
  assert.match(settings, /Copy embed code/);
  assert.match(preview, /widget\.js/);
  assert.match(action, /file:\/\//i);
  assert.match(action, /\["http:", "https:"\]\.includes\(url\.protocol\)/);
});

test("production analytics never renders demo chart trends as live data", async () => {
  const dashboard = await read("components/dashboard-page.tsx");
  assert.match(dashboard, /isDemo\s*\?\s*chartData\s*:\s*\[\]/);
  assert.match(dashboard, /No comparison data/);
  assert.match(dashboard, /count\s*===\s*0\s*\?\s*0\s*:\s*\(count \/ funnelMax\)/);
});

test("system health stays bounded and uses the workspace timezone", async () => {
  const migration = await read(
    "supabase/migrations/202607190003_production_polish.sql",
  );
  assert.match(migration, /v_day_start/);
  assert.match(migration, /at time zone coalesce\(v_timezone, 'UTC'\)/);
  assert.match(migration, /interval '32 days'/);
  assert.doesNotMatch(
    migration,
    /select \* from public\.(?:audit_logs|ai_usage)/i,
  );
});

test("audit log queries are tenant scoped, paginated and bounded", async () => {
  const action = await read("actions/audit-logs.ts");
  assert.match(action, /\.eq\("organization_id", organizationId\)/);
  assert.match(action, /\.range\(offset, offset \+ filter\.data\.limit - 1\)/);
  assert.match(action, /max\(50\)/);
  assert.match(action, /180 \* 86_400_000/);
});

test("conversation creation requires a customer and an available channel", async () => {
  const source = await read("components/conversations-page.tsx");
  assert.match(source, /Search customers/);
  assert.match(source, /No customers yet/);
  assert.match(source, /whatsapp\?\.status\s*===\s*"connected"/);
  assert.match(source, /disabled=\{!newCustomerId \|\| !availableChannels\.includes\(newChannel\)\}/);
});

test("appointment creation revalidates a tenant slot before insert", async () => {
  const source = await read("actions/data.ts");
  assert.match(source, /isSlotAvailable/);
  assert.match(source, /\.eq\("organization_id", organizationId\)/);
  assert.match(source, /booked_by:\s*"human"/);
  assert.match(source, /source:\s*"manual"/);
});

test("integration UI hides development providers in production", async () => {
  const source = await read("components/integrations-experience.tsx");
  assert.match(source, /process\.env\.NODE_ENV\s*!==\s*"production"/);
  assert.match(source, /Development only/);
  assert.match(source, /Not configured/);
  assert.match(source, /Coming soon/);
});

test("customer phone validation follows workspace country", async () => {
  const [form, localization] = await Promise.all([
    read("components/crm-pages.tsx"),
    read("lib/localization.ts"),
  ]);
  assert.match(form, /payload\?\.localization\.countryCode/);
  assert.match(form, /isValidPhoneForCountry/);
  assert.match(localization, /country === "PK"/);
  assert.match(localization, /country === "US" \|\| country === "CA"/);
});
