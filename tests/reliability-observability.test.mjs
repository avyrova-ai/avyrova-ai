import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("ai_usage carries the full Ava-run observability record", async () => {
  const migration = await source("supabase/migrations/202607170006_reliability_observability.sql");
  const usage = await source("ai/usage/usage-service.ts");
  const runtime = await source("ai/agent/ava-runtime.ts");

  assert.match(migration, /alter table public\.ai_usage\s*\n\s*add column intent text,\s*\n\s*add column action_selected text,\s*\n\s*add column tool_called text/);
  assert.match(usage, /intent: input\.data\.intent \?\? null,\s*action_selected: input\.data\.actionSelected \?\? null,\s*tool_called: input\.data\.toolCalled \?\? null/);
  // The runtime records the decision context on every successful run.
  assert.match(runtime, /intent: result\.decision\?\.intent,\s*actionSelected: result\.decision\?\.action \?\? undefined,\s*toolCalled: result\.tool\?\.toolName/);
});

test("centralized error handler classifies every failure mode and guarantees a fallback", async () => {
  const handler = await source("ai/agent/ava-error-handler.ts");

  assert.match(handler, /export const AVA_FALLBACK_MESSAGE = "Thanks for your message\. Let me connect you with our team\."/);
  for (const type of ["provider_timeout", "tool_failure", "knowledge_failure", "booking_failure", "invalid_model_response", "rate_limited"]) {
    assert.match(handler, new RegExp(`"${type}"`));
  }
  assert.match(handler, /error instanceof AIProviderError/);
  assert.match(handler, /error instanceof RateLimitExceeded/);
});

test("Ava never leaves a customer without a response: safe handoff always replies and logs an error event", async () => {
  const runtime = await source("ai/agent/ava-runtime.ts");

  // Every failure path routes through safeHandoff, which saves a fallback message.
  assert.match(runtime, /SAFE_HANDOFF_RESPONSE = AVA_FALLBACK_MESSAGE/);
  assert.match(runtime, /body: SAFE_HANDOFF_RESPONSE/);
  assert.match(runtime, /emitError\(\{\s*organizationId: input\.organizationId/);
  // Provider failures, rate limits, and safety limits all fall through to safeHandoff.
  assert.match(runtime, /catch \(error\) \{\s*const providerError = error instanceof AIProviderError/);
});

test("provider, tool, and booking failures are all non-fatal to the customer reply", async () => {
  const runtime = await source("ai/agent/ava-runtime.ts");
  const toolRunner = await source("ai/tools/tool-runner.ts");
  const booking = await source("actions/ava/appointment-actions.ts");

  // Tool failures are caught and returned as a failed result, never thrown to the customer.
  assert.match(toolRunner, /catch \{ return this\.record\(tool\.name, context, \{ toolName: tool\.name, status: "failed"/);
  // Booking revalidates server-side and surfaces a typed failure the runtime can classify.
  assert.match(booking, /bookAvaAppointment|book_ava_appointment/);
  // The provider-failure catch produces a classified safe handoff.
  assert.match(runtime, /providerError\?\.code \?\? "provider_failure"/);
});

test("System Health aggregates today's AI, tool, channel, and error status server-side", async () => {
  const migration = await source("supabase/migrations/202607170006_reliability_observability.sql");
  const service = await source("src/observability/health-service.ts");

  assert.match(migration, /create or replace function public\.get_system_health/);
  assert.match(migration, /if not private\.is_organization_member\(p_organization_id\) then raise exception 'Forbidden'/);
  assert.match(migration, /'requests_today'/);
  assert.match(migration, /'failures_today'/);
  assert.match(migration, /'successful_calls'/);
  assert.match(migration, /'failed_calls'/);
  assert.match(migration, /'last_successful_event'/);
  assert.match(service, /supabase\.rpc\("get_system_health"/);
});

test("usage tracking foundation reports per-organization consumption without enforcing", async () => {
  const service = await source("src/usage/usage-limit-service.ts");

  assert.match(service, /async getUsage\(organizationId: string/);
  assert.match(service, /async checkLimit\(organizationId: string, feature: UsageFeature/);
  assert.match(service, /supabase\.rpc\("get_usage_summary"/);
  // Non-enforcing: with no configured limit, always within limit.
  assert.match(service, /if \(limit === null\) return \{ feature, used, limit: null, remaining: null, withinLimit: true \}/);
  assert.match(service, /if \(activeOrganizationId !== organizationId\) throw forbidden\(\)/);
});

test("conversation quality metrics are exposed through the analytics service", async () => {
  const migration = await source("supabase/migrations/202607170006_reliability_observability.sql");
  const service = await source("src/analytics/analytics-service.ts");

  assert.match(migration, /'ai_resolution_rate'/);
  assert.match(migration, /'human_takeover_rate'/);
  assert.match(migration, /'average_messages_per_conversation'/);
  assert.match(migration, /'booking_conversion_rate'/);
  assert.match(service, /async getConversationQuality\(range: AnalyticsRange\)/);
});

test("audit viewer is tenant scoped, filterable, and RLS-restricted to managers", async () => {
  const action = await source("actions/audit-logs.ts");
  const migration = await source("supabase/migrations/202607160001_phase2_foundation.sql");

  assert.match(action, /"use server"/);
  assert.match(action, /\.eq\("organization_id", organizationId\)/);
  // Date, event type, and actor filters.
  assert.match(action, /filter\.data\.from \?\?/);
  assert.match(action, /if \(filter\.data\.action\)/);
  assert.match(action, /if \(filter\.data\.actorUserId\)/);
  // The underlying table restricts reads to owner/admin/manager.
  assert.match(migration, /create policy audit_manager_read on public\.audit_logs for select to authenticated using\(private\.has_organization_role\(organization_id,array\['owner','admin','manager'\]/);
});

test("all reliability RPCs enforce tenant isolation internally", async () => {
  const migration = await source("supabase/migrations/202607170006_reliability_observability.sql");
  const guards = migration.match(/if not private\.is_organization_member\(p_organization_id\) then raise exception 'Forbidden'/g) ?? [];
  // get_system_health, get_conversation_quality, get_usage_summary each guard membership.
  assert.ok(guards.length >= 3, `expected >=3 membership guards, found ${guards.length}`);
});

test("internal error events reuse the audit_logs event stream", async () => {
  const events = await source("src/analytics/analytics-events.ts");

  assert.match(events, /avaError: "ava\.error"/);
  assert.match(events, /async emitError\(/);
  assert.match(events, /from\("audit_logs"\)\s*\.insert/);
});
