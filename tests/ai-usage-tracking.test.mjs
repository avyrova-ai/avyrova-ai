import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("Ava response writes a tenant-scoped AI usage record after message persistence", async () => {
  const runtime = await source("ai/agent/ava-runtime.ts");
  const usage = await source("ai/usage/usage-service.ts");

  assert.match(runtime, /messages\.saveAvaMessage/);
  assert.match(runtime, /new AIUsageService\(\)\.record/);
  assert.match(usage, /from\("ai_usage"\)\.insert/);
  assert.match(usage, /organization_id: organizationId/);
  assert.match(usage, /message_id: input\.data\.messageId/);
});

test("provider token metadata is stored with safe zero-token defaults", async () => {
  const runtime = await source("ai/agent/ava-runtime.ts");
  const usage = await source("ai/usage/usage-service.ts");

  assert.match(runtime, /inputTokens:\s*\(result\.completion\.usage\?\.inputTokens \?\? 0\)\s*\+\s*decisionUsage\.inputTokens/);
  assert.match(runtime, /outputTokens:\s*\(result\.completion\.usage\?\.outputTokens \?\? 0\)\s*\+\s*decisionUsage\.outputTokens/);
  assert.match(usage, /totalTokens = input\.data\.totalTokens \?\? input\.data\.inputTokens \+ input\.data\.outputTokens/);
});

test("AI usage migration enforces RLS and organization-scoped policies", async () => {
  const migration = await source("supabase/migrations/202607160003_ai_usage_tracking.sql");

  assert.match(migration, /alter table public\.ai_usage enable row level security/);
  assert.match(migration, /private\.is_organization_member\(organization_id\)/);
  assert.match(migration, /private\.has_organization_role\(organization_id/);
  assert.match(migration, /organization_id uuid not null/);
});

test("cost calculator isolates provider/model pricing from Ava orchestration", async () => {
  const costs = await source("ai/usage/cost-calculator.ts");
  const runtime = await source("ai/agent/ava-runtime.ts");

  assert.match(costs, /openai:gpt-4o-mini/);
  assert.match(costs, /groq:llama-3\.3-70b-versatile/);
  assert.match(costs, /calculateEstimatedCost/);
  assert.doesNotMatch(runtime, /inputPerMillionTokens/);
});

test("usage analytics exposes organization, conversation, and monthly summaries", async () => {
  const usage = await source("ai/usage/usage-service.ts");

  assert.match(usage, /getOrganizationUsage/);
  assert.match(usage, /getConversationUsage/);
  assert.match(usage, /getMonthlyUsage/);
  assert.match(usage, /topModels/);
});

test("usage persistence errors do not block an Ava response or provider changes", async () => {
  const runtime = await source("ai/agent/ava-runtime.ts");
  const types = await source("ai/usage/usage-types.ts");

  assert.match(runtime, /catch \{\s*\/\* Usage analytics must never interrupt a delivered Ava response/);
  assert.match(types, /provider: string; model: string/);
});
