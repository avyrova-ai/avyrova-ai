import "server-only";
import { forbidden, notFound, databaseFailure } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import type { AvaConversationState, ConversationContext, ConversationContextInput } from "./conversation-types";
import type { TenantDatabaseContextFactory } from "./database-context";

export class ConversationService {
  constructor(private readonly context: TenantDatabaseContextFactory = repositoryContext) {}
  async loadContext(input: ConversationContextInput): Promise<ConversationContext> {
    const { supabase, organizationId } = await this.context();
    if (organizationId !== input.organizationId) throw forbidden();
    const [conversationResult, customerResult, messagesResult, settingsResult, knowledgeResult, faqResult, leadResult, appointmentsResult] = await Promise.all([
      supabase.from("conversations").select("*").eq("organization_id", organizationId).eq("id", input.conversationId).maybeSingle(),
      supabase.from("customers").select("*").eq("organization_id", organizationId).eq("id", input.customerId).maybeSingle(),
      supabase.from("messages").select("*").eq("organization_id", organizationId).eq("conversation_id", input.conversationId).order("created_at"),
      supabase.from("organization_settings").select("*").eq("organization_id", organizationId).single(),
      supabase.from("knowledge_base_entries").select("title,content").eq("organization_id", organizationId).eq("active", true).order("sort_order"),
      supabase.from("faqs").select("question,answer").eq("organization_id", organizationId).eq("active", true).order("sort_order"),
      supabase.from("leads").select("*").eq("organization_id", organizationId).eq("customer_id", input.customerId).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("appointments").select("*").eq("organization_id", organizationId).eq("customer_id", input.customerId).order("starts_at"),
    ]);
    const error = [conversationResult, customerResult, messagesResult, settingsResult, knowledgeResult, faqResult, leadResult, appointmentsResult].find(result => result.error)?.error;
    if (error) throw databaseFailure(error);
    if (!conversationResult.data) throw notFound("Conversation");
    if (!customerResult.data || conversationResult.data.customer_id !== customerResult.data.id) throw notFound("Customer");
    if (!settingsResult.data) throw notFound("Organization settings");
    return { ...input, conversation: conversationResult.data, customer: customerResult.data, messages: messagesResult.data ?? [], settings: settingsResult.data, knowledge: [...(knowledgeResult.data ?? []).map(item => ({ title: item.title, content: item.content })), ...(faqResult.data ?? []).map(item => ({ title: item.question, content: item.answer }))], lead: leadResult.data ?? undefined, appointments: appointmentsResult.data ?? [] };
  }

  async updateAvaState(input: ConversationContextInput, state: AvaConversationState): Promise<void> {
    const { supabase, organizationId } = await this.context();
    if (organizationId !== input.organizationId) throw forbidden();
    const update = state === "handoff" ? { ai_handling_enabled: false, status: "open" as const } : { status: "open" as const };
    const { error } = await supabase.from("conversations").update(update).eq("organization_id", organizationId).eq("id", input.conversationId);
    if (error) throw databaseFailure(error);
  }

  async findOrCreateWhatsAppConversation(organizationId: string, customerId: string): Promise<ConversationContext["conversation"]> { const { supabase, organizationId: activeOrganizationId } = await this.context(); if (activeOrganizationId !== organizationId) throw forbidden(); const { data: existing, error: readError } = await supabase.from("conversations").select("*").eq("organization_id", organizationId).eq("customer_id", customerId).eq("channel", "whatsapp").eq("status", "open").order("last_message_at", { ascending: false }).limit(1).maybeSingle(); if (readError) throw databaseFailure(readError); if (existing) return existing; const { data, error } = await supabase.from("conversations").insert({ organization_id: organizationId, customer_id: customerId, channel: "whatsapp", status: "open", ai_handling_enabled: true, unread_count: 0 }).select().single(); if (error) throw databaseFailure(error); return data; }
}
