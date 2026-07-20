import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("System Health uses only bounded aggregate RPCs and no service fan-out", async () => {
  const action = await read("actions/system-health.ts");
  assert.match(action, /rpc\("get_system_health_dashboard"/);
  // The original hazard was fanning out to services that each issue many
  // queries. That ban is what matters and is asserted directly below; a blanket
  // Promise.all ban would also forbid two bounded aggregates, which is safe.
  assert.doesNotMatch(action, /new (HealthService|UsageLimitService|AnalyticsService)/);

  const rpcCalls = action.match(/\.rpc\(/g) ?? [];
  assert.ok(rpcCalls.length <= 2, `System Health must issue at most 2 RPCs, found ${rpcCalls.length}`);
  // Every RPC must carry its own timeout so a slow aggregate cannot hang the Worker.
  const timeouts = action.match(/abortSignal\(AbortSignal\.timeout\(8_000\)\)/g) ?? [];
  assert.equal(timeouts.length, rpcCalls.length, "every System Health RPC needs a bounded timeout");

  // No unbounded table reads may creep back into the action.
  assert.doesNotMatch(action, /\.from\(["'](?:messages|audit_logs|ai_usage|conversations)["']\)/);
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
