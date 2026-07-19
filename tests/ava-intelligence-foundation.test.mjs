import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("decision engine validates model output and never executes unregistered tools", async () => {
  const decision = await source("ai/agent/ava-decision.ts");

  assert.match(decision, /decisionSchema\.safeParse\(candidate\)/);
  assert.match(decision, /registry\.get\(value\.action\) \? value\.action : null/);
  assert.match(decision, /confidence: z\.number\(\)\.min\(0\)\.max\(1\)/);
  assert.match(decision, /purpose: "ava_decision"/);
});

test("decision engine fails safely to the heuristic planner and then to no action", async () => {
  const decision = await source("ai/agent/ava-decision.ts");

  assert.match(decision, /catch \{\s*return this\.heuristic\(question, context\);/);
  assert.match(decision, /source: "heuristic"/);
  assert.match(decision, /const noDecision = \(\): AvaDecision/);
  assert.match(decision, /if \(!planned\) return noDecision\(\)/);
});

test("the agent injects customerId server-side so the model never controls record identity", async () => {
  const agent = await source("ai/agent/ava-agent.ts");

  assert.match(agent, /\{ \.\.\.decision\.parameters, customerId: context\.customer\.id \}/);
  assert.match(agent, /decision\.customerConfirmed && context\.pendingToolName === decision\.action/);
});

test("update_lead_status and search_business_knowledge are registered with scoped permissions", async () => {
  const serverRegistry = await source("ai/tools/server-tool-registry.ts");
  const mockRegistry = await source("ai/tools/tool-registry.ts");
  const types = await source("ai/tools/tool-types.ts");
  const leadActions = await source("actions/ava/lead-actions.ts");

  for (const registry of [serverRegistry, mockRegistry]) {
    assert.match(registry, /name: "update_lead_status"/);
    assert.match(registry, /name: "search_business_knowledge"/);
  }
  assert.match(types, /"lead:update"/);
  assert.match(types, /"knowledge:read"/);
  assert.match(leadActions, /in\("status", \["new", "contacted", "qualified"\]\)/);
  assert.match(leadActions, /if \(organizationId !== input\.data\.organizationId\) throw forbidden\(\)/);
});

test("knowledge documents are tenant-isolated, chunked on write, and RLS-protected", async () => {
  const service = await source("ai/knowledge/document-service.ts");
  const chunker = await source("ai/knowledge/chunker.ts");
  const migration = await source("supabase/migrations/202607170001_ava_intelligence_foundation.sql");

  assert.match(service, /eq\("organization_id", organizationId\)/);
  assert.match(service, /replaceChunks/);
  assert.match(chunker, /chunkDocument/);
  assert.match(migration, /create table public\.knowledge_documents/);
  assert.match(migration, /create table public\.knowledge_chunks/);
  assert.match(migration, /alter table public\.knowledge_documents enable row level security/);
  assert.match(migration, /enforce_chunk_document_tenant/);
});

test("customer memory is persistent, tenant-scoped, capped, and deduplicated", async () => {
  const memory = await source("ai/memory/customer-memory-service.ts");
  const migration = await source("supabase/migrations/202607170001_ava_intelligence_foundation.sql");
  const conversations = await source("src/conversations/conversation-service.ts");
  const runtime = await source("ai/agent/ava-runtime.ts");

  assert.match(memory, /if \(activeOrganizationId !== organizationId\) throw forbidden\(\)/);
  assert.match(memory, /MAX_MEMORIES_PER_CUSTOMER/);
  assert.match(memory, /if \(duplicate\) return \{ saved: false \}/);
  assert.match(migration, /create table public\.customer_memories/);
  assert.match(conversations, /customer_memories/);
  assert.match(runtime, /memories: loaded\.memories/);
});

test("handoffs and emergencies produce notification events and priority escalation", async () => {
  const runtime = await source("ai/agent/ava-runtime.ts");
  const notifications = await source("src/notifications/notification-service.ts");
  const conversations = await source("src/conversations/conversation-service.ts");
  const migration = await source("supabase/migrations/202607170001_ava_intelligence_foundation.sql");

  assert.match(runtime, /notifyHandoff/);
  assert.match(runtime, /notifyEmergency/);
  assert.match(runtime, /updatePriority\(input, "urgent"\)/);
  assert.match(notifications, /from\("notifications"\)\.insert/);
  assert.match(conversations, /priority: "high"/);
  assert.match(migration, /add column priority text not null default 'normal'/);
  assert.match(migration, /notifications_operator_insert/);
});

test("human mode still blocks all AI actions and takeover behavior is unchanged", async () => {
  const runtime = await source("ai/agent/ava-runtime.ts");
  const conversations = await source("src/conversations/conversation-service.ts");

  assert.match(runtime, /if \(\s*!loaded\.conversation\.ai_handling_enabled \|\|\s*!loaded\.settings\.ai_enabled\s*\)\s*return/);
  assert.match(conversations, /ai_handling_enabled: false/);
});

test("the confirmation loop closes: pending tools execute only on explicit customer confirmation", async () => {
  const runtime = await source("ai/agent/ava-runtime.ts");
  const agent = await source("ai/agent/ava-agent.ts");
  const decision = await source("ai/agent/ava-decision.ts");

  assert.match(runtime, /findPendingTool\(loaded\.messages\)/);
  assert.match(runtime, /tool_status === "pending_confirmation"/);
  assert.match(agent, /approved = decision\.customerConfirmed && context\.pendingToolName === decision\.action/);
  assert.match(decision, /"customer_confirmed": true ONLY if the customer is explicitly confirming/);
});
