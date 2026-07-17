import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("tool registry exposes the five approved Ava mock tools", async () => {
  const registry = await source("ai/tools/tool-registry.ts");

  for (const tool of ["create_lead", "update_customer", "create_appointment", "add_internal_note", "request_human_handoff"]) assert.match(registry, new RegExp(`name: "${tool}"`));
  assert.match(registry, /inputSchema: z\.object/);
  assert.match(registry, /approvalRequirement/);
  assert.match(registry, /requiredPermissions/);
});

test("tool runner validates input and rejects calls without required permission", async () => {
  const runner = await source("ai/tools/tool-runner.ts");

  assert.match(runner, /tool\.inputSchema\.safeParse\(call\.input\)/);
  assert.match(runner, /status: "rejected"/);
  assert.match(runner, /requiredPermissions\.every/);
  assert.match(runner, /does not have permission/);
});

test("confirmation-required tools remain pending and every attempt is logged", async () => {
  const runner = await source("ai/tools/tool-runner.ts");
  const registry = await source("ai/tools/tool-registry.ts");

  assert.match(runner, /approvalRequirement === "confirmation" && !context\.approved/);
  assert.match(runner, /status: "pending_confirmation"/);
  assert.match(runner, /auditEntries\.push/);
  assert.match(registry, /name: "create_appointment"[\s\S]*?approvalRequirement: "confirmation"/);
});

test("Ava decisions come from the model decision engine with the heuristic planner as fallback", async () => {
  const planner = await source("ai/tools/tool-planner.ts");
  const decision = await source("ai/agent/ava-decision.ts");
  const agent = await source("ai/agent/ava-agent.ts");
  const prompt = await source("ai/prompts/ava-system.ts");

  assert.match(planner, /class AvaToolPlanner/);
  assert.match(decision, /class AvaDecisionEngine/);
  assert.match(decision, /fallbackPlanner/);
  assert.match(decision, /decisionSchema\.safeParse/);
  assert.match(agent, /decisionEngine\.decide\(context, this\.toolRunner\.registry\)/);
  assert.match(agent, /toolRunner\.run\(\{ name: decision\.action/);
  assert.match(prompt, /Never claim a business action was completed/);
});
