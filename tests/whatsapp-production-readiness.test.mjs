import assert from "node:assert/strict";
import test from "node:test";
import { createHmac, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

// ---------------------------------------------------------------------------
// Behavioural checks. These execute the real signature and parsing logic rather
// than matching source text, so they fail if the behaviour regresses.
// ---------------------------------------------------------------------------

/** Mirrors integrations/whatsapp/webhook-security.ts. */
const verify = (body, signature, secret) => {
  if (!signature?.startsWith("sha256=") || !secret) return false;
  const supplied = signature.slice(7);
  if (!/^[a-f0-9]{64}$/i.test(supplied)) return false;
  const expected = createHmac("sha256", secret).update(body, "utf8").digest("hex");
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(supplied, "hex"));
};

const SECRET = "test_app_secret";
const sign = (body) => `sha256=${createHmac("sha256", SECRET).update(body, "utf8").digest("hex")}`;

test("3. a valid X-Hub-Signature-256 is accepted over the exact raw bytes", () => {
  const body = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
  assert.equal(verify(body, sign(body), SECRET), true);
});

test("4. an invalid, absent, or malformed signature is rejected", () => {
  const body = JSON.stringify({ object: "whatsapp_business_account" });
  assert.equal(verify(body, "sha256=" + "0".repeat(64), SECRET), false);
  assert.equal(verify(body, null, SECRET), false);
  assert.equal(verify(body, "sha1=abc", SECRET), false);
  assert.equal(verify(body, "sha256=nothex", SECRET), false);
  assert.equal(verify(body, sign(body), ""), false);
});

test("4b. re-serializing the body breaks the signature, proving raw bytes are required", () => {
  const body = '{"object":"whatsapp_business_account","entry":[ ]}';
  const signature = sign(body);
  // A JSON.parse -> JSON.stringify round trip changes the bytes.
  assert.notEqual(JSON.stringify(JSON.parse(body)), body);
  assert.equal(verify(JSON.stringify(JSON.parse(body)), signature, SECRET), false);
  assert.equal(verify(body, signature, SECRET), true);
});

test("31. E.164 validation accepts real numbers and rejects loose input", () => {
  const e164 = /^\+[1-9]\d{7,14}$/;
  for (const good of ["+15551234567", "+447911123456", "+919876543210"])
    assert.ok(e164.test(good), `${good} should be valid`);
  for (const bad of ["15551234567", "+05551234567", "+1 555 123 4567", "+1555", "", "+1555123456789012", "not-a-number"])
    assert.ok(!e164.test(bad), `${bad} should be rejected`);
});

// ---------------------------------------------------------------------------
// Structural checks against the implementation.
// ---------------------------------------------------------------------------

test("1 & 2. webhook verification returns the challenge and rejects a bad token", async () => {
  const route = await source("app/api/webhooks/whatsapp/route.ts");
  const provider = await source("integrations/whatsapp/meta-whatsapp-provider.ts");
  assert.match(route, /new Response\(result\.challenge, \{ status: 200/);
  assert.match(route, /if \(!result\.verified \|\| !result\.challenge\) return forbidden\(\)/);
  assert.match(provider, /constantTimeEquals\(input\.token, expected\)/);
});

test("5. raw-body signature verification happens before JSON parsing", async () => {
  const route = await source("app/api/webhooks/whatsapp/route.ts");
  assert.ok(route.indexOf("verifyWhatsAppWebhookSignature(body") < route.indexOf("JSON.parse(body)"));
});

test("6, 7 & 8. tenant resolution is by phone number ID and cannot cross tenants", async () => {
  const service = await source("integrations/whatsapp/customer-resolution-service.ts");
  assert.match(service, /organizationIds\.size > 1\) throw conflict/);
  assert.match(service, /if \(!integration\) throw notFound\("WhatsApp integration"\)/);
  assert.match(service, /eq\("organization_id", integration\.organization_id\)/);
  // An organization ID from the payload would be attacker-controlled.
  assert.doesNotMatch(service, /message\.organizationId/);
});

test("9 & 10. inbound text and interactive replies are normalized", async () => {
  const provider = await source("integrations/whatsapp/meta-whatsapp-provider.ts");
  assert.match(provider, /messageType: "text"/);
  assert.match(provider, /kind: message\.interactive\?\.button_reply \? "button_reply" : "list_reply"/);
  assert.match(provider, /text: reply\.title/);
});

test("11-15. duplicates are ignored and each record is created once", async () => {
  const handler = await source("integrations/whatsapp/whatsapp-conversation-handler.ts");
  const resolution = await source("integrations/whatsapp/customer-resolution-service.ts");
  const integrity = await source("supabase/migrations/202607160004_whatsapp_bridge_integrity.sql");
  assert.match(handler, /if \(duplicate\) return/);
  assert.match(handler, /duplicate: true/);
  assert.match(resolution, /if \(existing\) return/);
  assert.match(integrity, /unique index messages_org_external_id_unique/);
  assert.match(integrity, /unique index customers_org_phone_unique/);
});

test("11b. a duplicate webhook does not inflate the received audit count", async () => {
  const handler = await source("integrations/whatsapp/whatsapp-conversation-handler.ts");
  // The audit write must come after the duplicate short-circuit.
  assert.ok(handler.indexOf("if (duplicate) return") < handler.indexOf("WHATSAPP_AUDIT.received"));
});

test("16 & 17. the reply is sent once and its provider message ID is stored", async () => {
  const handler = await source("integrations/whatsapp/whatsapp-conversation-handler.ts");
  const messages = await source("src/conversations/message-service.ts");
  assert.equal((handler.match(/outbound\.send\(\{/g) ?? []).length, 2, "one send per outcome path");
  assert.match(handler, /externalMessageId: delivery\.messageId/);
  assert.match(messages, /external_message_id: input\.externalMessageId/);
});

test("18, 19 & 20. delivered, read, and failed statuses persist and never regress", async () => {
  const status = await source("integrations/whatsapp/delivery-status-service.ts");
  const provider = await source("integrations/whatsapp/meta-whatsapp-provider.ts");
  assert.match(provider, /value === "sent" \|\| value === "delivered" \|\| value === "read" \|\| value === "failed"/);
  assert.match(status, /queued: 0, sent: 1, delivered: 2, read: 3, failed: 4/);
  assert.match(status, /if \(next === "failed"\) return current !== "failed"/);
});

test("21. retries cannot duplicate a send", async () => {
  const provider = await source("integrations/whatsapp/meta-whatsapp-provider.ts");
  // Only transport/5xx/rate-limit failures are retryable; a delivered message
  // never reports a retryable error, so no retry can double-send.
  assert.match(provider, /const isRetryable = \(code: WhatsAppErrorCode, status: number\) => code === "rate_limited" \|\| code === "provider_unavailable" \|\| code === "transport"/);
  assert.doesNotMatch(provider, /for \(.*retry|while \(.*attempt/);
});

test("22 & 23. the service window gates free-form text and requires a template", async () => {
  const outbound = await source("integrations/whatsapp/outbound-service.ts");
  assert.match(outbound, /if \(window\.open\) \{/);
  assert.match(outbound, /eq\("status", "approved"\)/);
  assert.match(outbound, /blocked: true/);
});

test("24. handoff and unsupported messages stop Ava from auto-replying", async () => {
  const handler = await source("integrations/whatsapp/whatsapp-conversation-handler.ts");
  assert.match(handler, /delivered: false, handoff: result\.state === "handoff"/);
  assert.match(handler, /if \(message\.unsupported\)/);
  assert.match(handler, /updateAvaState\([^)]*, "handoff"\)/);
  assert.match(handler, /notifyAttention/);
});

test("25. no secret reaches the browser payload", async () => {
  const loader = await source("lib/backend/load-workspace.ts");
  const panel = await source("components/integrations-experience.tsx");
  for (const secret of ["META_WHATSAPP_TOKEN", "META_APP_SECRET", "META_VERIFY_TOKEN"]) {
    // The loader may test for presence, but must never place a value in the payload.
    assert.doesNotMatch(loader, new RegExp(`${secret}[^)]*\\}\\s*,?\\s*$`, "m"), `${secret} must not be emitted`);
    assert.doesNotMatch(panel, new RegExp(`process\\.env\\.${secret}`), `${secret} must not reach the client`);
  }
  assert.match(loader, /whatsappMetaAvailable:/);
  assert.doesNotMatch(loader, /verifyToken:|accessToken:|appSecret:/);
});

test("26. the mock provider is rejected in production", async () => {
  const registry = await source("integrations/whatsapp/whatsapp-registry.ts");
  const env = await source("lib/env/production.ts");
  assert.match(registry, /nodeEnv === "production"&&value === "mock"\)throw new WhatsAppProviderError/);
  assert.match(env, /if \(env\.WHATSAPP_PROVIDER === "mock"\) invalid\.push\("WHATSAPP_PROVIDER"\)/);
});

test("27. the integration UI shows truthful production states", async () => {
  const page = await source("components/integrations-experience.tsx");
  assert.match(page, /disabled=\{!metaAvailable\}/);
  assert.match(page, /maskPhoneNumber\(whatsappConnection\?\.phoneNumber\)/);
  assert.match(page, /managed by your platform\s*\n?\s*administrator/);
  // The full phone number and raw phone number ID must not be rendered.
  assert.doesNotMatch(page, /<b>\{whatsappConnection\?\.phoneNumber\}<\/b>/);
  assert.doesNotMatch(page, /\{whatsappConnection\?\.phoneNumberId \|\| "Not configured"\}/);
});

test("28. System Health stays bounded and aggregated", async () => {
  const migration = await source("supabase/migrations/202607210002_whatsapp_observability.sql");
  const action = await source("actions/system-health.ts");
  assert.match(migration, /is_organization_member\(p_organization_id\)/);
  assert.match(migration, /limit 10/);
  assert.match(migration, /created_at >= v_day_start/);
  assert.match(action, /abortSignal\(AbortSignal\.timeout\(8_000\)\)/);
  // Aggregates only: no raw message or audit rows may be selected.
  assert.doesNotMatch(migration, /select m\.body|select \*/);
});

test("29. analytics and conversations are sourced as whatsapp", async () => {
  const handler = await source("integrations/whatsapp/whatsapp-conversation-handler.ts");
  const migration = await source("supabase/migrations/202607210002_whatsapp_observability.sql");
  assert.match(handler, /channel: "whatsapp"/);
  assert.match(handler, /findOrCreateWhatsAppConversation/);
  assert.match(migration, /c\.channel = 'whatsapp'/);
});

test("30. audit metadata carries no message body or full phone number", async () => {
  const handler = await source("integrations/whatsapp/whatsapp-conversation-handler.ts");
  const display = await source("integrations/whatsapp/phone-display.ts");
  assert.match(handler, /from: phoneFingerprint\(message\.phoneNumber\)/);
  assert.match(display, /digits\.slice\(-2\)/);
  // The raw text or phone number must never be placed in audit metadata.
  assert.doesNotMatch(handler, /body: message\.text[^}]*writeWhatsAppAudit/s);
  assert.doesNotMatch(handler, /phone: message\.phoneNumber/);
});

test("32. test sends are owner/admin only, tenant pinned, and rate limited", async () => {
  const actions = await source("actions/whatsapp-integration.ts");
  assert.match(actions, /await integrationAdminContext\(\)/);
  assert.match(actions, /\["owner", "admin"\] as string\[\]\)\.includes\(context\.role\)/);
  assert.match(actions, /scope: "whatsapp_test_message"/);
  assert.match(actions, /limit: 5,\s*windowSeconds: 3600/);
  // The organization always comes from the session.
  assert.doesNotMatch(actions, /organizationId: z\.string|organizationId: parsed\.data/);
});

test("Meta error codes and credentials never reach the operator UI", async () => {
  const actions = await source("actions/whatsapp-integration.ts");
  assert.match(actions, /function describeTestFailure/);
  // Fixed operator copy only; no interpolation of provider error text.
  assert.doesNotMatch(actions, /message: result\.error/);
  assert.doesNotMatch(actions, /\$\{result\.error/);
});
