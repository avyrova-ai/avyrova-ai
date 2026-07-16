import "server-only";
import { z } from "zod";
import { databaseFailure, notFound } from "@/lib/errors";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { NormalizedIncomingMessage } from "./webhook-types";

type AdminClient = ReturnType<typeof createAdminClient>;
export interface WhatsAppCustomerResolution { organizationId: string; customer: { id: string; phone: string | null; full_name: string }; }

export class CustomerResolutionService {
  constructor(private readonly admin: AdminClient) {}
  async resolve(message: NormalizedIncomingMessage): Promise<WhatsAppCustomerResolution> { const recipientId = z.string().min(1).parse(message.recipientId); const { data: integrations, error: integrationError } = await this.admin.from("integrations").select("organization_id,configuration").in("provider", ["whatsapp", message.provider]).eq("status", "connected"); if (integrationError) throw databaseFailure(integrationError); const integration = (integrations ?? []).find(row => isRecipient(row.configuration, recipientId)); if (!integration) throw notFound("WhatsApp integration"); const phone = normalizePhone(message.phoneNumber); const { data: existing, error: readError } = await this.admin.from("customers").select("id,phone,full_name").eq("organization_id", integration.organization_id).eq("phone", phone).maybeSingle(); if (readError) throw databaseFailure(readError); if (existing) return { organizationId: integration.organization_id, customer: existing }; const { data, error } = await this.admin.from("customers").insert({ organization_id: integration.organization_id, full_name: `WhatsApp Customer ${phone.slice(-4)}`, phone, preferred_channel: "whatsapp", tags: ["WhatsApp"], status: "active", lifetime_value: 0 }).select("id,phone,full_name").single(); if (error) throw databaseFailure(error); return { organizationId: integration.organization_id, customer: data }; }
}

const normalizePhone = (value: string) => value.trim().replace(/(?!^)\D/g, "");
const isRecipient = (configuration: unknown, recipientId: string) => Boolean(configuration && typeof configuration === "object" && !Array.isArray(configuration) && (configuration as Record<string, unknown>).recipient_id === recipientId);
