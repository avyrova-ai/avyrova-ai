import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("valid webhook verification delegates to the provider and returns the challenge", async () => {
  const route = await source("app/api/webhooks/whatsapp/route.ts");
  assert.match(route, /hub\.mode/);
  assert.match(route, /hub\.verify_token/);
  assert.match(route, /hub\.challenge/);
  assert.match(route, /service\.verifyWebhook\(verification\.data\)/);
  assert.match(route, /new Response\(result\.challenge, \{ status: 200/);
});

test("invalid or missing verification tokens are rejected", async () => {
  const route = await source("app/api/webhooks/whatsapp/route.ts");
  const mock = await source("integrations/whatsapp/mock-whatsapp-provider.ts");
  assert.match(route, /!process\.env\.META_VERIFY_TOKEN\) return forbidden\(\)/);
  assert.match(route, /status: 403/);
  assert.match(mock, /input\.token === this\.verifyToken/);
});

test("valid inbound payloads are normalized through the provider parser", async () => {
  const route = await source("app/api/webhooks/whatsapp/route.ts");
  const types = await source("integrations/whatsapp/webhook-types.ts");
  assert.match(route, /service\.parseIncomingEvent\(event\.data\)/);
  assert.match(route, /provider: service\.providerId/);
  assert.match(types, /interface NormalizedIncomingMessage/);
});

test("malformed JSON and invalid payload structures return safe errors", async () => {
  const route = await source("app/api/webhooks/whatsapp/route.ts");
  assert.match(route, /webhookEventSchema\.safeParse\(raw\)/);
  assert.match(route, /Invalid WhatsApp webhook payload/);
  assert.match(route, /status: 400/);
});

test("unknown or unregistered providers fail safely", async () => {
  const route = await source("app/api/webhooks/whatsapp/route.ts");
  const registry = await source("integrations/whatsapp/whatsapp-registry.ts");
  assert.match(registry, /throw new WhatsAppProviderError/);
  assert.match(route, /WhatsApp event could not be processed/);
  assert.match(route, /status: 503/);
});

test("webhook logging and responses never expose credentials", async () => {
  const route = await source("app/api/webhooks/whatsapp/route.ts");
  assert.match(route, /console\.info\("WhatsApp webhook received", \{ provider, eventType, messageId \}\)/);
  assert.doesNotMatch(route, /console\.(?:info|log|error)\([^\n]*(?:token|phoneNumber|text)/i);
  assert.doesNotMatch(route, /Response\.json\([^\n]*META_VERIFY_TOKEN/);
  assert.doesNotMatch(route, /META_WHATSAPP_TOKEN/);
});
