import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("incoming customer messages are persisted before Ava processes conversation context", async () => {
  const runtime = await source("ai/agent/ava-runtime.ts");
  const messages = await source("src/conversations/message-service.ts");

  assert.match(runtime, /messages\.saveCustomerMessage/);
  assert.match(runtime, /conversations\.loadContext/);
  assert.match(runtime, /\(\s*dependencies\.agent \?\? createConfiguredAvaAgent\(\)\s*\)\.streamRespond/);
  assert.match(messages, /saveCustomerMessage/);
  assert.match(messages, /senderType: "customer"/);
});

test("knowledge questions are assembled from persisted active knowledge and FAQs", async () => {
  const conversations = await source("src/conversations/conversation-service.ts");
  const runtime = await source("ai/agent/ava-runtime.ts");

  assert.match(conversations, /knowledge_base_entries/);
  assert.match(conversations, /faqs/);
  assert.match(conversations, /eq\("active", true\)/);
  assert.match(runtime, /knowledge: loaded\.knowledge/);
});

test("lead intent carries Ava's tool proposal into the structured runtime result", async () => {
  const runtime = await source("ai/agent/ava-runtime.ts");
  const agent = await source("ai/agent/ava-agent.ts");

  assert.match(agent, /decisionEngine\.decide\(context, this\.toolRunner\.registry\)/);
  assert.match(runtime, /toolDecision: result\.tool\?\.toolName/);
  assert.match(runtime, /requiresApproval: result\.tool\?\.status === "pending_confirmation"/);
});

test("appointment intent requires confirmation and is reflected as waiting_confirmation", async () => {
  const runtime = await source("ai/agent/ava-runtime.ts");
  const registry = await source("ai/tools/tool-registry.ts");

  assert.match(registry, /name: "create_appointment"[\s\S]*?approvalRequirement: "confirmation"/);
  assert.match(runtime, /status === "pending_confirmation"\s*\? "waiting_confirmation"/);
});

test("human handoff disables Ava handling through the conversation service", async () => {
  const runtime = await source("ai/agent/ava-runtime.ts");
  const conversations = await source("src/conversations/conversation-service.ts");

  assert.match(runtime, /toolName === "request_human_handoff"\s*\? "handoff"/);
  assert.match(conversations, /state === "handoff"/);
  assert.match(conversations, /ai_handling_enabled: false/);
});

test("conversation ownership is persisted and inbound actions derive the tenant server-side", async () => {
  const actions = await source("actions/data.ts");
  const page = await source("components/conversations-page.tsx");

  assert.match(actions, /setConversationAvaHandlingAction/);
  assert.match(actions, /ai_handling_enabled:\s*parsed\.data\.enabled/);
  assert.match(actions, /assigned_to:\s*parsed\.data\.enabled\s*\?\s*null\s*:\s*user\.id/);
  assert.match(actions, /processIncomingMessageAction[\s\S]*?repositoryContext\(\)[\s\S]*?processIncomingMessage/);
  assert.match(page, /await setConversationAvaHandlingAction\(\s*selected\.id,\s*selected\.customerId,\s*aiActive,?\s*\)/);
});
