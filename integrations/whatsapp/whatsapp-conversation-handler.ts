import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { processIncomingMessage } from "@/ai/agent/ava-runtime";
import { ConversationService } from "@/src/conversations/conversation-service";
import { MessageService } from "@/src/conversations/message-service";
import type { TenantDatabaseContextFactory } from "@/src/conversations/database-context";
import type { WhatsAppService } from "./whatsapp-service";
import type { NormalizedIncomingMessage } from "./webhook-types";
import { CustomerResolutionService } from "./customer-resolution-service";
import { WhatsAppOutboundService } from "./outbound-service";
import { WHATSAPP_AUDIT, writeWhatsAppAudit } from "./whatsapp-audit";
import { phoneFingerprint } from "./phone-display";
import { AIRateLimitService } from "@/ai/usage/rate-limit-service";
import { AIUsageService } from "@/ai/usage/usage-service";
import { CustomerMemoryService } from "@/ai/memory/customer-memory-service";
import { NotificationService } from "@/src/notifications/notification-service";
import { AnalyticsEventService } from "@/src/analytics/analytics-events";
import { AVA_FALLBACK_MESSAGE } from "@/ai/agent/ava-error-handler";
import { createConfiguredAvaAgent } from "@/ai/server";

export interface WhatsAppConversationResult { organizationId: string; customerId: string; conversationId: string; inboundMessageId: string; avaMessageId?: string; delivered: boolean; deliveryMessageId?: string; handoff: boolean; duplicate?: boolean; usedTemplate?: boolean; }

export class WhatsAppConversationHandler {
  constructor(private readonly whatsapp: WhatsAppService, private readonly admin = createAdminClient()) {}
  async handle(message: NormalizedIncomingMessage): Promise<WhatsAppConversationResult> {
    const resolved = await new CustomerResolutionService(this.admin).resolve(message);
    const context: TenantDatabaseContextFactory = async () => ({ supabase: this.admin, organizationId: resolved.organizationId });
    const conversations = new ConversationService(context), messages = new MessageService(context);
    const rateLimiter = new AIRateLimitService(context);
    const outbound = new WhatsAppOutboundService(this.whatsapp, this.admin);
    await rateLimiter.consume({ organizationId: resolved.organizationId, scope: "whatsapp_webhook", key: message.phoneNumber, limit: 60, windowSeconds: 60 });
    const conversation = await conversations.findOrCreateWhatsAppConversation(resolved.organizationId, resolved.customer.id);
    const { data: duplicate } = await this.admin.from("messages").select("id").eq("organization_id", resolved.organizationId).eq("external_message_id", message.messageId).maybeSingle();
    // Redelivered webhooks must not inflate today's received count, so the audit
    // event is written only once the message is known to be new.
    if (duplicate) return { organizationId: resolved.organizationId, customerId: resolved.customer.id, conversationId: conversation.id, inboundMessageId: duplicate.id, delivered: false, handoff: !conversation.ai_handling_enabled, duplicate: true };
    // Metadata carries no message body and no full phone number.
    await writeWhatsAppAudit(this.admin, resolved.organizationId, WHATSAPP_AUDIT.received, { provider: message.provider, message_type: message.messageType ?? "text", from: phoneFingerprint(message.phoneNumber) }, conversation.id);
    const notifications = new NotificationService(context);

    // An unsupported attachment cannot be answered by Ava, so a human is asked
    // to look rather than the customer receiving a confused automatic reply.
    if (message.unsupported) {
      await conversations.updateAvaState({ organizationId: resolved.organizationId, conversationId: conversation.id, customerId: resolved.customer.id }, "handoff");
      await messages.saveCustomerMessage({ organizationId: resolved.organizationId, conversationId: conversation.id, customerId: resolved.customer.id, body: message.text, metadata: { channel: "whatsapp", provider: message.provider, unsupported: true }, externalMessageId: message.messageId });
      await this.notifyAttention(notifications, resolved.organizationId, conversation.id, "Unsupported WhatsApp message", "A customer sent a message type Ava cannot read. Open the conversation to respond.");
      const unsupportedInbound = await this.findInbound(resolved.organizationId, message.messageId);
      return { organizationId: resolved.organizationId, customerId: resolved.customer.id, conversationId: conversation.id, inboundMessageId: unsupportedInbound, delivered: false, handoff: true };
    }

    try {
      const result = await processIncomingMessage({ organizationId: resolved.organizationId, conversationId: conversation.id, customerId: resolved.customer.id, message: message.text, channel: "whatsapp", provider: message.provider, externalMessageId: message.messageId }, { conversations, messages, rateLimiter, usage: new AIUsageService(context), agent: createConfiguredAvaAgent(undefined,context), notifications, customerMemory: new CustomerMemoryService(context), analyticsEvents: new AnalyticsEventService(context) });
      const inbound = await this.findInbound(resolved.organizationId, message.messageId);
      if (!result.response || (result.state === "handoff" && !result.metadata.fallback)) return { organizationId: resolved.organizationId, customerId: resolved.customer.id, conversationId: conversation.id, inboundMessageId: inbound, avaMessageId: result.metadata.messageId || undefined, delivered: false, handoff: result.state === "handoff" };
      const delivery = await outbound.send({ organizationId: resolved.organizationId, conversationId: conversation.id, phoneNumber: message.phoneNumber, message: result.response });
      await this.auditDelivery(resolved.organizationId, conversation.id, delivery, message.provider, notifications);
      await messages.markDelivery({ organizationId: resolved.organizationId, conversationId: conversation.id, customerId: resolved.customer.id, messageId: result.metadata.messageId, externalMessageId: delivery.messageId, delivered: delivery.success });
      return { organizationId: resolved.organizationId, customerId: resolved.customer.id, conversationId: conversation.id, inboundMessageId: inbound, avaMessageId: result.metadata.messageId, delivered: delivery.success, deliveryMessageId: delivery.messageId, handoff: result.state === "handoff", usedTemplate: delivery.usedTemplate };
    } catch {
      const inbound = await this.findInbound(resolved.organizationId, message.messageId);
      const fallback = AVA_FALLBACK_MESSAGE;
      await conversations.updateAvaState({ organizationId: resolved.organizationId, conversationId: conversation.id, customerId: resolved.customer.id }, "handoff");
      const saved = await messages.saveAvaMessage({ organizationId: resolved.organizationId, conversationId: conversation.id, customerId: resolved.customer.id, body: fallback, metadata: { channel: "whatsapp", provider: message.provider, fallback: true } });
      const delivery = await outbound.send({ organizationId: resolved.organizationId, conversationId: conversation.id, phoneNumber: message.phoneNumber, message: fallback, templatePurpose: "human_followup" });
      await this.auditDelivery(resolved.organizationId, conversation.id, delivery, message.provider, notifications);
      await messages.markDelivery({ organizationId: resolved.organizationId, conversationId: conversation.id, customerId: resolved.customer.id, messageId: saved.id, externalMessageId: delivery.messageId, delivered: delivery.success });
      return { organizationId: resolved.organizationId, customerId: resolved.customer.id, conversationId: conversation.id, inboundMessageId: inbound, avaMessageId: saved.id, delivered: delivery.success, deliveryMessageId: delivery.messageId, handoff: true, usedTemplate: delivery.usedTemplate };
    }
  }
  /** Records the outbound outcome as a category only; never the reply text. */
  private async auditDelivery(organizationId: string, conversationId: string, delivery: { success: boolean; errorCode?: string; usedTemplate: boolean; windowOpen: boolean; blocked: boolean }, provider: string, notifications?: NotificationService): Promise<void> {
    await writeWhatsAppAudit(this.admin, organizationId, delivery.success ? WHATSAPP_AUDIT.sent : WHATSAPP_AUDIT.failed, { provider, used_template: delivery.usedTemplate, window_open: delivery.windowOpen, blocked: delivery.blocked, error_code: delivery.errorCode ?? null }, conversationId);
    if (delivery.success || !notifications) return;
    // A customer is waiting on a reply that never left, so staff are told.
    await this.notifyAttention(notifications, organizationId, conversationId, delivery.blocked ? "WhatsApp reply needs a template" : "WhatsApp reply could not be delivered", delivery.blocked ? "The 24-hour window has closed and no approved template is configured, so Ava's reply was not sent." : "Ava's reply could not be delivered to this customer. Open the conversation to follow up.");
  }

  /** Best-effort: an alerting failure must not break the customer flow. */
  private async notifyAttention(notifications: NotificationService, organizationId: string, conversationId: string, title: string, body: string): Promise<void> {
    try {
      await notifications.emit({ organizationId, type: "action_pending", title, body, metadata: { channel: "whatsapp", conversationId } });
    } catch {
      // Intentionally ignored.
    }
  }

  private async findInbound(organizationId: string, externalMessageId: string): Promise<string> { const { data, error } = await this.admin.from("messages").select("id").eq("organization_id", organizationId).eq("external_message_id", externalMessageId).single(); if (error) throw error; return data.id; }
}
