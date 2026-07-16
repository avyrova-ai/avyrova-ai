import "server-only";
import { z } from "zod";
import { databaseFailure, forbidden, validationFailed } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import type { ConversationContextInput, MessageRow } from "./conversation-types";
import type { Json } from "@/types/database";
import type { TenantDatabaseContextFactory } from "./database-context";

const bodySchema = z.string().trim().min(1).max(10000);

export class MessageService {
  constructor(private readonly context: TenantDatabaseContextFactory = repositoryContext) {}
  async saveCustomerMessage(input: ConversationContextInput & { body: string; metadata?: Record<string, unknown>; externalMessageId?: string }): Promise<MessageRow> { return this.save(input, "customer", "received", input.metadata ?? { source: "ava_runtime" }, input.externalMessageId); }
  async saveAvaMessage(input: ConversationContextInput & { body: string; metadata?: Record<string, unknown> }): Promise<MessageRow> { return this.save(input, "ai", "sent", input.metadata ?? { source: "ava_runtime" }); }
  async history(input: ConversationContextInput): Promise<MessageRow[]> { const { supabase, organizationId } = await this.context(); if (organizationId !== input.organizationId) throw forbidden(); const { data, error } = await supabase.from("messages").select("*").eq("organization_id", organizationId).eq("conversation_id", input.conversationId).order("created_at"); if (error) throw databaseFailure(error); return data ?? []; }
  async markDelivery(input: ConversationContextInput & { messageId: string; externalMessageId?: string; delivered: boolean }): Promise<void> { const { supabase, organizationId } = await this.context(); if (organizationId !== input.organizationId) throw forbidden(); const { error } = await supabase.from("messages").update({ delivery_status: input.delivered ? "sent" : "failed", external_message_id: input.externalMessageId }).eq("organization_id", organizationId).eq("conversation_id", input.conversationId).eq("id", input.messageId); if (error) throw databaseFailure(error); }

  private async save(input: ConversationContextInput & { body: string }, senderType: "customer" | "ai", deliveryStatus: string, metadata: Record<string, unknown>, externalMessageId?: string): Promise<MessageRow> {
    const body = bodySchema.safeParse(input.body); if (!body.success) throw validationFailed(body.error.issues[0].message);
    const { supabase, organizationId } = await this.context(); if (organizationId !== input.organizationId) throw forbidden();
    const { data, error } = await supabase.from("messages").insert({ organization_id: organizationId, conversation_id: input.conversationId, sender_type: senderType, body: body.data, message_type: "text", delivery_status: deliveryStatus, metadata: metadata as Json, external_message_id: externalMessageId }).select().single();
    if (error) throw databaseFailure(error);
    const { error: conversationError } = await supabase.from("conversations").update({ last_message_at: new Date().toISOString(), ...(senderType === "customer" ? { unread_count: 1 } : {}) }).eq("organization_id", organizationId).eq("id", input.conversationId);
    if (conversationError) throw databaseFailure(conversationError);
    return data;
  }
}
