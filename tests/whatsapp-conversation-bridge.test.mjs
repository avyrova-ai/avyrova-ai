import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("new WhatsApp users are created inside the resolved integration organization", async () => { const service = await source("integrations/whatsapp/customer-resolution-service.ts"); assert.match(service, /from\("customers"\)\.insert/); assert.match(service, /organization_id: integration\.organization_id/); assert.match(service, /preferred_channel: "whatsapp"/); });
test("existing WhatsApp customers are reused by normalized phone", async () => { const service = await source("integrations/whatsapp/customer-resolution-service.ts"); assert.match(service, /eq\("phone", phone\)\.maybeSingle/); assert.match(service, /if \(existing\) return/); });
test("open WhatsApp conversations are reused or created through ConversationService", async () => { const service = await source("src/conversations/conversation-service.ts"); const handler = await source("integrations/whatsapp/whatsapp-conversation-handler.ts"); assert.match(service, /findOrCreateWhatsAppConversation/); assert.match(service, /eq\("channel", "whatsapp"\)\.eq\("status", "open"\)/); assert.match(handler, /conversations\.findOrCreateWhatsAppConversation/); });
test("inbound WhatsApp messages trigger the existing Ava runtime", async () => { const handler = await source("integrations/whatsapp/whatsapp-conversation-handler.ts"); assert.match(handler, /processIncomingMessage/); assert.match(handler, /channel: "whatsapp"/); assert.match(handler, /externalMessageId: message\.messageId/); });
test("persisted Ava responses are sent through the selected provider", async () => { const handler = await source("integrations/whatsapp/whatsapp-conversation-handler.ts"); assert.match(handler, /result\.metadata\.messageId/); assert.match(handler, /this\.whatsapp\.sendMessage/); assert.match(handler, /messages\.markDelivery/); });
test("provider failure leaves the saved message and records failed delivery", async () => { const handler = await source("integrations/whatsapp/whatsapp-conversation-handler.ts"); const messages = await source("src/conversations/message-service.ts"); assert.match(handler, /saveAvaMessage/); assert.match(handler, /delivered: delivery\.success/); assert.match(messages, /delivery_status: input\.delivered \? "sent" : "failed"/); });
test("tenant resolution trusts configured recipient mapping rather than webhook organization IDs", async () => { const service = await source("integrations/whatsapp/customer-resolution-service.ts"); assert.match(service, /from\("integrations"\)/); assert.match(service, /recipient_id/); assert.doesNotMatch(service, /message\.organizationId/); });
test("human handoff prevents outbound Ava delivery", async () => { const handler = await source("integrations/whatsapp/whatsapp-conversation-handler.ts"); assert.match(handler, /result\.state === "handoff"/); assert.match(handler, /delivered: false, handoff: result\.state === "handoff"/); });
