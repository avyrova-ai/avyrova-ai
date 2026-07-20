import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("the Meta provider implements the full provider surface", async () => {
  const provider = await source("integrations/whatsapp/meta-whatsapp-provider.ts");
  assert.match(provider, /class MetaWhatsAppProvider implements WhatsAppProvider/);
  for (const method of ["sendMessage", "sendTemplateMessage", "verifyWebhook", "parseIncomingMessage", "parseStatusUpdate", "validateConnection"])
    assert.match(provider, new RegExp(`\\b${method}\\(`), `missing ${method}`);
});

test("outbound sends target the Graph messages endpoint with a bounded timeout", async () => {
  const provider = await source("integrations/whatsapp/meta-whatsapp-provider.ts");
  assert.match(provider, /https:\/\/graph\.facebook\.com\/\$\{this\.config\.graphVersion\}\/\$\{this\.config\.phoneNumberId\}/);
  assert.match(provider, /\/messages/);
  assert.match(provider, /messaging_product: "whatsapp"/);
  assert.match(provider, /AbortSignal\.timeout\(REQUEST_TIMEOUT_MS\)/);
});

test("verify-token comparison is constant time and never logged", async () => {
  const provider = await source("integrations/whatsapp/meta-whatsapp-provider.ts");
  assert.match(provider, /constantTimeEquals\(input\.token, expected\)/);
  assert.match(provider, /diff \|= \(left\[index\] \?\? 0\) \^ \(right\[index\] \?\? 0\)/);
  assert.doesNotMatch(provider, /console\.(?:log|info|warn|error)/);
});

test("provider errors are classified and never echo Meta error text", async () => {
  const provider = await source("integrations/whatsapp/meta-whatsapp-provider.ts");
  assert.match(provider, /131047 \|\| code === 131051\) return "outside_service_window"/);
  assert.match(provider, /code === 190\) return "authentication"/);
  assert.match(provider, /const isRetryable/);
  // describeFailure must return fixed copy, never interpolate the Meta payload.
  assert.doesNotMatch(provider, /return `[^`]*\$\{[^}]*(?:body|error\.message)/);
});

test("access tokens are only ever sent as an Authorization header", async () => {
  const provider = await source("integrations/whatsapp/meta-whatsapp-provider.ts");
  assert.match(provider, /Authorization: `Bearer \$\{this\.config\.accessToken\}`/);
  // A token in a query string would leak into Meta-side request logs.
  assert.doesNotMatch(provider, /access_token=/);
});

test("inbound parsing covers text, both interactive replies, and an unsupported fallback", async () => {
  const provider = await source("integrations/whatsapp/meta-whatsapp-provider.ts");
  assert.match(provider, /button_reply/);
  assert.match(provider, /list_reply/);
  assert.match(provider, /messageType: "unsupported", unsupported: true/);
  // The tenant key must come from Meta's own metadata, never the payload body.
  assert.match(provider, /recipientId = value\.metadata\?\.phone_number_id/);
});

test("delivery statuses never move backwards and resolve the tenant from the stored message", async () => {
  const service = await source("integrations/whatsapp/delivery-status-service.ts");
  assert.match(service, /queued: 0, sent: 1, delivered: 2, read: 3, failed: 4/);
  assert.match(service, /if \(!isAdvance\(message\.delivery_status, status\.status\)\) continue/);
  // A status event that matches two rows is ambiguous and must be skipped.
  assert.match(service, /data\.length !== 1\) continue/);
  assert.match(service, /eq\("organization_id", message\.organization_id\)/);
});

test("the registry only exposes Meta once its server credentials are present", async () => {
  const registry = await source("integrations/whatsapp/whatsapp-registry.ts");
  assert.match(registry, /if \(accessToken && phoneNumberId && verifyToken\)/);
  assert.match(registry, /register\("meta", new MetaWhatsAppProvider/);
});

test("the webhook verifies the signature before parsing the body", async () => {
  const route = await source("app/api/webhooks/whatsapp/route.ts");
  const signatureIndex = route.indexOf("verifyWhatsAppWebhookSignature(body");
  const parseIndex = route.indexOf("JSON.parse(body)");
  assert.ok(signatureIndex > 0 && parseIndex > 0, "both steps must be present");
  assert.ok(signatureIndex < parseIndex, "unverified input must never be parsed");
});

test("status events are acknowledged without touching the conversation bridge", async () => {
  const route = await source("app/api/webhooks/whatsapp/route.ts");
  assert.match(route, /const statuses = service\.parseStatusUpdates\(event\.data\)/);
  assert.match(route, /if \(statuses\.length\) \{/);
});
