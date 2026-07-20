import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("WhatsApp integration page renders the production setup experience", async () => {
  const page = await source("components/integrations-experience.tsx");
  assert.match(page, /WhatsApp Business/);
  assert.match(page, /Choose a provider/);
  assert.match(page, /Webhook instructions/);
  assert.match(page, /Send Test Message/);
});

test("disconnected state offers a guided connection flow", async () => {
  const page = await source("components/integrations-experience.tsx");
  // Assert on rendered JSX copy, not comments: a previous version of this test
  // passed against a code comment and silently covered nothing.
  assert.match(page, /\? "WhatsApp isn’t connected yet"/);
  assert.match(page, /\{metaAvailable \? "Start setup" : "Open development setup"\}/);
  assert.match(page, /Connect your business WhatsApp number|Connect WhatsApp Business/);
});

test("the Meta option unlocks only from a server-side credential check", async () => {
  const page = await source("components/integrations-experience.tsx");
  const loader = await source("lib/backend/load-workspace.ts");
  assert.match(page, /payload\?\.whatsappMetaAvailable \?\? false/);
  assert.match(page, /disabled=\{!metaAvailable\}/);
  assert.match(loader, /whatsappMetaAvailable:/);
  // The flag is a boolean; credential values must never reach the browser.
  assert.match(loader, /Boolean\(process\.env\.META_WHATSAPP_TOKEN\?\.trim\(\)\)/);
  assert.doesNotMatch(loader, /metaAccessToken|META_APP_SECRET/);
});

test("the wizard no longer accepts a hand-entered recipient ID", async () => {
  const page = await source("components/integrations-experience.tsx");
  const actions = await source("actions/whatsapp-integration.ts");
  assert.doesNotMatch(page, /setRecipientId/);
  // The Meta phone number ID is the trusted routing key and is derived, not typed.
  assert.match(actions, /recipient_id: parsed\.data\.phoneNumberId/);
  assert.doesNotMatch(actions, /recipientId: z\.string/);
});

test("connected state is driven by the sanitized workspace integration", async () => {
  const page = await source("components/integrations-experience.tsx");
  const loader = await source("lib/backend/load-workspace.ts");
  assert.match(page, /payload\?\.whatsappIntegration/);
  assert.match(page, /Ava is ready to answer WhatsApp customers/);
  assert.match(loader, /whatsappIntegration/);
  assert.match(loader, /verifyTokenConfigured/);
});

test("test messages route through the server action and WhatsApp service", async () => {
  const page = await source("components/integrations-experience.tsx");
  const actions = await source("actions/whatsapp-integration.ts");
  assert.match(page, /sendWhatsAppTestMessageAction/);
  assert.match(actions, /createConfiguredWhatsAppService\(\)/);
  assert.match(actions, /service\.sendMessage\(parsed\.data\)/);
});

test("disconnect requires confirmation and only disables the integration", async () => {
  const page = await source("components/integrations-experience.tsx");
  const actions = await source("actions/whatsapp-integration.ts");
  assert.match(page, /window\.confirm\(\s*"Disconnect WhatsApp\?/);
  assert.match(actions, /update\(\{\s*status: "disconnected"/);
  assert.doesNotMatch(actions, /from\("messages"\)\.delete/);
});

test("integration writes are tenant scoped and verification secrets are never persisted or returned", async () => {
  const actions = await source("actions/whatsapp-integration.ts");
  const loader = await source("lib/backend/load-workspace.ts");
  assert.match(actions, /repositoryContext\(\)/);
  assert.match(actions, /eq\("organization_id", organizationId\)/);
  assert.match(actions, /parsed\.data\.verifyToken !== configuredVerifyToken/);
  assert.match(actions, /verify_token_configured: true/);
  assert.doesNotMatch(actions, /verify_token:\s*parsed\.data\.verifyToken/);
  assert.doesNotMatch(loader, /verifyToken:/);
});
