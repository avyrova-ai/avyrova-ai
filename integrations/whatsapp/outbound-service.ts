import "server-only";
import { databaseFailure } from "@/lib/errors";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { WhatsAppService } from "./whatsapp-service";
import type { WhatsAppSendMessageResult, WhatsAppTemplateComponent } from "./whatsapp-types";

type AdminClient = ReturnType<typeof createAdminClient>;

/** Meta permits free-form session replies for 24 hours after the last inbound message. */
export const SERVICE_WINDOW_HOURS = 24;
export type TemplatePurpose = "appointment_confirmation" | "appointment_reminder" | "human_followup" | "reengagement" | "other";

export interface ServiceWindowState { open: boolean; lastInboundAt: string | null; expiresAt: string | null; }
export interface OutboundSendResult extends WhatsAppSendMessageResult { usedTemplate: boolean; windowOpen: boolean; blocked: boolean; }

export class WhatsAppOutboundService {
  constructor(private readonly whatsapp: WhatsAppService, private readonly admin: AdminClient) {}

  /** Derived from the newest inbound message so no window state can drift. */
  async serviceWindow(organizationId: string, conversationId: string, now = new Date()): Promise<ServiceWindowState> {
    const { data, error } = await this.admin.from("messages").select("created_at").eq("organization_id", organizationId).eq("conversation_id", conversationId).eq("sender_type", "customer").order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw databaseFailure(error);
    if (!data) return { open: false, lastInboundAt: null, expiresAt: null };
    const expiresAt = new Date(new Date(data.created_at).getTime() + SERVICE_WINDOW_HOURS * 3_600_000);
    return { open: expiresAt.getTime() > now.getTime(), lastInboundAt: data.created_at, expiresAt: expiresAt.toISOString() };
  }

  async approvedTemplate(organizationId: string, purpose: TemplatePurpose) {
    const { data, error } = await this.admin.from("whatsapp_templates").select("name,language_code,purpose").eq("organization_id", organizationId).eq("purpose", purpose).eq("status", "approved").order("updated_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw databaseFailure(error);
    return data;
  }

  /**
   * The single outbound path. Free-form text is sent only inside the service
   * window; outside it Avyrova sends an approved template or nothing at all, so
   * a message can never be silently dropped by Meta instead.
   */
  async send(input: { organizationId: string; conversationId: string; phoneNumber: string; message: string; templatePurpose?: TemplatePurpose; templateComponents?: WhatsAppTemplateComponent[] }): Promise<OutboundSendResult> {
    const window = await this.serviceWindow(input.organizationId, input.conversationId);
    if (window.open) {
      const result = await this.whatsapp.sendMessage({ phoneNumber: input.phoneNumber, message: input.message });
      return { ...result, usedTemplate: false, windowOpen: true, blocked: false };
    }

    const template = await this.approvedTemplate(input.organizationId, input.templatePurpose ?? "reengagement");
    if (!template)
      return { success: false, error: "The 24-hour customer-service window has closed and no approved template is configured for this purpose.", errorCode: "outside_service_window", retryable: false, usedTemplate: false, windowOpen: false, blocked: true };

    const result = await this.whatsapp.sendTemplateMessage({ phoneNumber: input.phoneNumber, templateName: template.name, languageCode: template.language_code, components: input.templateComponents });
    return { ...result, usedTemplate: true, windowOpen: false, blocked: false };
  }
}
