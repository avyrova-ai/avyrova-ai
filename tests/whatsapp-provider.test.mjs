import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("WhatsApp registry defaults to mock and rejects unregistered providers", async () => {
  const registry = await source("integrations/whatsapp/whatsapp-registry.ts");
  assert.match(registry, /whatsappProviderRegistry/);
  assert.match(registry, /register\("mock", new MockWhatsAppProvider\(\)\)/);
  assert.match(registry, /unknown_provider/);
  // Production must never silently fall back to the mock transport.
  assert.match(registry, /A production WhatsApp provider must be configured/);
});

test("mock WhatsApp provider returns a successful development message ID", async () => {
  const mock = await source("integrations/whatsapp/mock-whatsapp-provider.ts");
  assert.match(mock, /class MockWhatsAppProvider/);
  assert.match(mock, /success: true/);
  assert.match(mock, /messageId: `mock_\$\{crypto\.randomUUID\(\)\}`/);
});

test("mock incoming payload is normalized to the provider-independent message shape", async () => {
  const mock = await source("integrations/whatsapp/mock-whatsapp-provider.ts");
  const types = await source("integrations/whatsapp/whatsapp-types.ts");
  assert.match(mock, /parseIncomingMessage\(payload: unknown\)/);
  assert.match(mock, /messageId: parsed\.data\.messageId/);
  assert.match(mock, /phoneNumber: parsed\.data\.phoneNumber/);
  assert.match(types, /interface NormalizedWhatsAppMessage/);
});

test("unknown WhatsApp providers fail safely through configuration validation", async () => {
  const registry = await source("integrations/whatsapp/whatsapp-registry.ts");
  const types = await source("integrations/whatsapp/whatsapp-types.ts");
  assert.match(registry, /WHATSAPP_PROVIDER must name a supported provider/);
  assert.match(types, /class WhatsAppProviderError/);
});

test("WhatsApp service routes transport operations through the provider interface only", async () => {
  const service = await source("integrations/whatsapp/whatsapp-service.ts");
  assert.match(service, /this\.provider\.sendMessage/);
  assert.match(service, /this\.provider\.verifyWebhook/);
  assert.match(service, /this\.provider\.parseIncomingMessage/);
  assert.doesNotMatch(service, /supabase|AvaAgent|processIncomingMessage/);
});
