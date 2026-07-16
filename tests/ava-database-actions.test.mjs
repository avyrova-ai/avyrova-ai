import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("create_lead tool delegates to the tenant-scoped Ava lead action", async () => {
  const actions = await source("actions/ava/lead-actions.ts");
  const registry = await source("ai/tools/server-tool-registry.ts");

  assert.match(actions, /from\("leads"\)\.insert/);
  assert.match(actions, /organization_id: organizationId/);
  assert.match(actions, /customer_id: input\.data\.customerId/);
  assert.match(registry, /createAvaLead/);
  assert.match(registry, /result\.leadId/);
});

test("update_customer accepts only the allowed Ava fields and uses the active organization", async () => {
  const actions = await source("actions/ava/customer-actions.ts");

  assert.match(actions, /name: z\.string/);
  assert.match(actions, /email: z\.string\(\)\.email/);
  assert.match(actions, /phone: z\.string/);
  assert.match(actions, /company: z\.string/);
  assert.match(actions, /notes: z\.string/);
  assert.match(actions, /eq\("organization_id", organizationId\)/);
  assert.doesNotMatch(actions, /organization_id:\s*input\.data/);
});

test("appointment database action remains confirmation-gated in the tool runner", async () => {
  const registry = await source("ai/tools/server-tool-registry.ts");
  const runner = await source("ai/tools/tool-runner.ts");

  assert.match(registry, /name: "create_appointment"[\s\S]*?approvalRequirement: "confirmation"/);
  assert.match(runner, /approvalRequirement === "confirmation" && !context\.approved/);
  assert.match(registry, /createAvaAppointment/);
});

test("Ava database actions reject cross-organization requests before writes", async () => {
  const files = await Promise.all(["lead-actions.ts", "customer-actions.ts", "appointment-actions.ts", "note-actions.ts"].map(file => source(`actions/ava/${file}`)));

  for (const action of files) {
    assert.match(action, /organizationId !== input\.data\.organizationId\) throw forbidden\(\)/);
    assert.match(action, /eq\("organization_id", organizationId\)/);
  }
});

test("failed database tools are audited and prompt Ava not to claim completion", async () => {
  const runner = await source("ai/tools/tool-runner.ts");
  const types = await source("ai/tools/tool-types.ts");
  const prompt = await source("ai/prompts/ava-system.ts");
  const auditAction = await source("actions/ava/audit-actions.ts");

  assert.match(types, /"failed"/);
  assert.match(runner, /status: "failed"/);
  assert.match(runner, /input, result:/);
  assert.match(prompt, /If a tool result is failed or rejected/);
  assert.match(auditAction, /from\("audit_logs"\)\.insert/);
  assert.match(auditAction, /action: `ava\.tool\.\$\{entry\.toolName\}`/);
});
