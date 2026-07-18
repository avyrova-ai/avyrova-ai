import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("System Health uses one bounded aggregate RPC and no parallel service fan-out", async () => {
  const action = await read("actions/system-health.ts");
  assert.match(action, /rpc\("get_system_health_dashboard"/);
  assert.match(action, /AbortSignal\.timeout\(8_000\)/);
  assert.doesNotMatch(action, /Promise\.all/);
  assert.doesNotMatch(action, /new (HealthService|UsageLimitService|AnalyticsService)/);
});

test("System Health aggregate has strict windows and bounded dynamic groups", async () => {
  const migration = await read("supabase/migrations/202607190001_system_health_dashboard.sql");
  assert.match(migration, /p_usage_end - p_usage_start > interval '32 days'/);
  assert.match(migration, /p_quality_end - p_quality_start > interval '31 days'/);
  assert.ok((migration.match(/limit 20/g) ?? []).length >= 2);
  assert.match(migration, /created_at >= v_now - interval '30 days'/);
  assert.doesNotMatch(migration, /select \*/i);
});

test("direct System Health loads only the minimal authenticated shell", async () => {
  const route = await read("app/[slug]/page.tsx");
  const workspace = await read("lib/backend/load-workspace.ts");
  assert.match(route, /slug === "system-health" \? loadWorkspaceShell\(\) : loadWorkspace\(\)/);
  assert.match(workspace, /export const loadWorkspaceShell=cache\(loadWorkspaceShellUncached\)/);
});

test("System Health contains a recoverable error state", async () => {
  const page = await read("components/system-health-page.tsx");
  assert.match(page, /Unable to load System Health/);
  assert.match(page, /Try again/);
});
