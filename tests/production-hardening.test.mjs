import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("temporary provider failures receive bounded retries", async () => {
  const provider = await source("ai/providers/resilient-provider.ts");
  assert.match(provider, /retry <= this\.maxRetries/);
  assert.match(provider, /providerError\.retryable/);
  assert.match(provider, /retryDelayMs \* \(retry \+ 1\)/);
});

test("provider requests time out with a typed retryable error", async () => {
  const provider = await source("ai/providers/resilient-provider.ts");
  const errors = await source("ai/providers/provider-errors.ts");
  assert.match(provider, /Promise\.race/);
  assert.match(provider, /new ProviderTimeout\(provider\)/);
  assert.match(errors, /class ProviderTimeout extends AIProviderError/);
  assert.match(errors, /"timeout", provider, true/);
});

test("configured fallback provider is attempted after primary exhaustion", async () => {
  const provider = await source("ai/providers/resilient-provider.ts");
  const registry = await source("ai/providers/provider-registry.ts");
  const server = await source("ai/server.ts");
  assert.match(provider, /\[this\.primary, this\.fallback\]/);
  assert.match(provider, /fallbackUsed: provider !== this\.primary/);
  assert.match(registry, /AI_FALLBACK_PROVIDER/);
  assert.match(server, /new ResilientAIProvider\(getAIProvider\(configuration\), getAIFallbackProvider\(configuration\)\)/);
});

test("rate limiting is atomic, tenant scoped, and returns HTTP 429", async () => {
  const migration = await source("supabase/migrations/202607160005_production_hardening.sql");
  const service = await source("ai/usage/rate-limit-service.ts");
  const route = await source("app/api/webhooks/whatsapp/route.ts");
  assert.match(migration, /primary key \(organization_id, scope, key_hash\)/);
  assert.match(migration, /on conflict \(organization_id, scope, key_hash\) do update/);
  assert.match(migration, /private\.is_organization_member\(p_organization_id\)/);
  assert.match(service, /organizationId !== input\.data\.organizationId/);
  assert.match(route, /status: 429/);
  assert.match(route, /Retry-After/);
});

test("provider failure saves the required safe response and hands off", async () => {
  const runtime = await source("ai/agent/ava-runtime.ts");
  assert.match(runtime, /I am having trouble processing this\. Let me connect you with our team\./);
  assert.match(runtime, /updateAvaState\(input, "handoff"\)/);
  assert.match(runtime, /saveAvaMessage/);
  assert.match(runtime, /status: "failed"/);
});

test("conversation context, turn count, and repeated-message loops are bounded", async () => {
  const runtime = await source("ai/agent/ava-runtime.ts");
  assert.match(runtime, /MAX_CONTEXT_MESSAGES/);
  assert.match(runtime, /MAX_CONTEXT_CHARACTERS/);
  assert.match(runtime, /MAX_AI_TURNS_PER_DAY/);
  assert.match(runtime, /runaway_loop_prevention/);
});

test("AI monitoring records latency, failures, attempts, and fallback use", async () => {
  const runtime = await source("ai/agent/ava-runtime.ts");
  const usage = await source("ai/usage/usage-service.ts");
  const migration = await source("supabase/migrations/202607160005_production_hardening.sql");
  assert.match(runtime, /latencyMs/);
  assert.match(usage, /error_code/);
  assert.match(usage, /attempt_count/);
  assert.match(usage, /fallback_used/);
  assert.match(migration, /add column latency_ms/);
});
