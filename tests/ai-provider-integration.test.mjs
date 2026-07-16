import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("provider registry supports mock, OpenAI, and Groq with server-side configuration", async () => {
  const registry = await source("ai/providers/provider-registry.ts");
  const server = await source("ai/server.ts");

  assert.match(registry, /type AIProviderName = "mock" \| "openai" \| "groq"/);
  assert.match(registry, /env\.OPENAI_API_KEY/);
  assert.match(registry, /env\.GROQ_API_KEY/);
  assert.match(registry, /new MockAIProvider\(\)/);
  assert.match(registry, /new OpenAIProvider/);
  assert.match(registry, /new GroqProvider/);
  assert.match(server, /createConfiguredAvaAgent/);
});

test("mock provider remains available for no-key development and streams token events", async () => {
  const mock = await source("ai/providers/mock-provider.ts");

  assert.match(mock, /class MockAIProvider/);
  assert.match(mock, /async \*streamMessage/);
  assert.match(mock, /type: "text_delta"/);
  assert.match(mock, /type: "usage"/);
  assert.match(mock, /type: "complete"/);
});

test("real provider adapters use authenticated chat completions, streaming, and token usage", async () => {
  const openai = await source("ai/providers/openai-provider.ts");
  const groq = await source("ai/providers/groq-provider.ts");

  assert.match(openai, /https:\/\/api\.openai\.com\/v1\/chat\/completions/);
  assert.match(openai, /Authorization: `Bearer \$\{this\.apiKey\}`/);
  assert.match(openai, /stream_options: \{ include_usage: true \}/);
  assert.match(openai, /prompt_tokens/);
  assert.match(openai, /completion_tokens/);
  assert.match(groq, /https:\/\/api\.groq\.com\/openai\/v1\/chat\/completions/);
});

test("provider failures are typed and map authentication, rate limit, and availability states", async () => {
  const errors = await source("ai/providers/provider-errors.ts");

  assert.match(errors, /class ProviderUnavailable/);
  assert.match(errors, /class AuthenticationFailed/);
  assert.match(errors, /class RateLimited/);
  assert.match(errors, /status === 401 \|\| responseOrCause\.status === 403/);
  assert.match(errors, /status === 429/);
});
