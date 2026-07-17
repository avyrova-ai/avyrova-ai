import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("AI provider contract supports completion, streaming, usage, and model metadata", async () => {
  const provider = await source("ai/providers/ai-provider.ts");
  const mockProvider = await source("ai/providers/mock-provider.ts");

  assert.match(provider, /interface AIProvider/);
  assert.match(provider, /sendMessage\(request: AICompletionRequest\)/);
  assert.match(provider, /streamMessage\(request: AICompletionRequest\)/);
  assert.match(provider, /getUsage\(\): Promise<AIUsage>/);
  assert.match(mockProvider, /class MockAIProvider/);
  assert.match(mockProvider, /supportsStreaming: true/);
});

test("Ava agent builds a prompt, delegates to its provider, and records conversation memory", async () => {
  const agent = await source("ai/agent/ava-agent.ts");

  assert.match(agent, /buildAvaSystemPrompt\(context, knowledge, tool, decision\)/);
  assert.match(agent, /provider\.sendMessage/);
  assert.match(agent, /memory\?\.append\("conversation", context\.conversationId/);
  assert.match(agent, /organizationId: context\.business\.organizationId/);
});

test("conversation context builder creates a complete typed Ava context and settings configuration", async () => {
  const context = await source("ai/agent/conversation-context.ts");

  assert.match(context, /buildAvaContext/);
  assert.match(context, /appointments: \[\.\.\.input\.appointments\]\.sort/);
  assert.match(context, /createAvaConfiguration/);
  assert.match(context, /personality: input\.personality \?\? "friendly"/);
  assert.match(context, /responseStyle: input\.responseStyle \?\? "balanced"/);
});

test("Ava system prompt establishes the receptionist role, goals, and safety guardrails", async () => {
  const prompt = await source("ai/prompts/ava-system.ts");

  assert.match(prompt, /AI receptionist/);
  assert.match(prompt, /Never invent pricing, availability, policies/i);
  assert.match(prompt, /Escalate to the team/i);
  assert.match(prompt, /collect/i);
});
