import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { processIncomingMessage } from "@/ai/agent/ava-runtime";
import { ConversationService } from "@/src/conversations/conversation-service";
import { MessageService } from "@/src/conversations/message-service";
import type { TenantDatabaseContextFactory } from "@/src/conversations/database-context";
import type { WhatsAppService } from "./whatsapp-service";
import type { NormalizedIncomingMessage } from "./webhook-types";
import { CustomerResolutionService } from "./customer-resolution-service";
import { AIRateLimitService } from "@/ai/usage/rate-limit-service";
import { AIUsageService } from "@/ai/usage/usage-service";
import { CustomerMemoryService } from "@/ai/memory/customer-memory-service";
import { NotificationService } from "@/src/notifications/notification-service";
import { AnalyticsEventService } from "@/src/analytics/analytics-events";
import { AVA_FALLBACK_MESSAGE } from "@/ai/agent/ava-error-handler";
import { createConfiguredAvaAgent } from "@/ai/server";

export interface WhatsAppConversationResult { organizationId: string; customerId: string; conversationId: string; inboundMessageId: string; avaMessageId?: string; delivered: boolean; deliveryMessageId?: string; handoff: boolean; duplicate?: boolean; }

export class WhatsAppConversationHandler {
  constructor(private readonly whatsapp: WhatsAppService, private readonly admin = createAdminClient()) {}
  async handle(message: NormalizedIncomingMessage): Promise<WhatsAppConversationResult> {
    const resolved = await new CustomerResolutionService(this.admin).resolve(message);
    const context: TenantDatabaseContextFactory = async () => ({ supabase: this.admin, organizationId: resolved.organizationId });
    const conversations = new ConversationService(context), messages = new MessageService(context);
    const rateLimiter = new AIRateLimitService(context);
    await rateLimiter.consume({ organizationId: resolved.organizationId, scope: "whatsapp_webhook", key: message.phoneNumber, limit: 60, windowSeconds: 60 });
    const conversation = await conversations.findOrCreateWhatsAppConversation(resolved.organizationId, resolved.customer.id);
    const { data: duplicate } = await this.admin.from("messages").select("id").eq("organization_id", resolved.organizationId).eq("external_message_id", message.messageId).maybeSingle();
    if (duplicate) return { organizationId: resolved.organizationId, customerId: resolved.customer.id, conversationId: conversation.id, inboundMessageId: duplicate.id, delivered: false, handoff: !conversation.ai_handling_enabled, duplicate: true };
    try {
      const result = await processIncomingMessage({ organizationId: resolved.organizationId, conversationId: conversation.id, customerId: resolved.customer.id, message: message.text, channel: "whatsapp", provider: message.provider, externalMessageId: message.messageId }, { conversations, messages, rateLimiter, usage: new AIUsageService(context), agent: createConfiguredAvaAgent(undefined,context), notifications: new NotificationService(context), customerMemory: new CustomerMemoryService(context), analyticsEvents: new AnalyticsEventService(context) });
      const inbound = await this.findInbound(resolved.organizationId, message.messageId);
      if (!result.response || (result.state === "handoff" && !result.metadata.fallback)) return { organizationId: resolved.organizationId, customerId: resolved.customer.id, conversationId: conversation.id, inboundMessageId: inbound, avaMessageId: result.metadata.messageId || undefined, delivered: false, handoff: result.state === "handoff" };
      const delivery = await this.whatsapp.sendMessage({ phoneNumber: message.phoneNumber, message: result.response });
      await messages.markDelivery({ organizationId: resolved.organizationId, conversationId: conversation.id, customerId: resolved.customer.id, messageId: result.metadata.messageId, externalMessageId: delivery.messageId, delivered: delivery.success });
      return { organizationId: resolved.organizationId, customerId: resolved.customer.id, conversationId: conversation.id, inboundMessageId: inbound, avaMessageId: result.metadata.messageId, delivered: delivery.success, deliveryMessageId: delivery.messageId, handoff: result.state === "handoff" };
    } catch {
      const inbound = await this.findInbound(resolved.organizationId, message.messageId);
      const fallback = AVA_FALLBACK_MESSAGE;
      await conversations.updateAvaState({ organizationId: resolved.organizationId, conversationId: conversation.id, customerId: resolved.customer.id }, "handoff");
      const saved = await messages.saveAvaMessage({ organizationId: resolved.organizationId, conversationId: conversation.id, customerId: resolved.customer.id, body: fallback, metadata: { channel: "whatsapp", provider: message.provider, fallback: true } });
      const delivery = await this.whatsapp.sendMessage({ phoneNumber: message.phoneNumber, message: fallback });
      await messages.markDelivery({ organizationId: resolved.organizationId, conversationId: conversation.id, customerId: resolved.customer.id, messageId: saved.id, externalMessageId: delivery.messageId, delivered: delivery.success });
      return { organizationId: resolved.organizationId, customerId: resolved.customer.id, conversationId: conversation.id, inboundMessageId: inbound, avaMessageId: saved.id, delivered: delivery.success, deliveryMessageId: delivery.messageId, handoff: true };
    }
  }
  private async findInbound(organizationId: string, externalMessageId: string): Promise<string> { const { data, error } = await this.admin.from("messages").select("id").eq("organization_id", organizationId).eq("external_message_id", externalMessageId).single(); if (error) throw error; return data.id; }
}
