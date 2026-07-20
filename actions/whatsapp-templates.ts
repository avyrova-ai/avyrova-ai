"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { databaseFailure, forbidden, validationFailed } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import { writeAuditEvent } from "@/actions/audit";

const PURPOSES = ["appointment_confirmation", "appointment_reminder", "human_followup", "reengagement", "other"] as const;
const STATUSES = ["pending", "approved", "rejected", "disabled"] as const;

// Template names come from the Meta dashboard verbatim. Meta only accepts
// lowercase letters, digits, and underscores, so anything else is a typo.
const templateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(512)
    .regex(/^[a-z0-9_]+$/, "Template names may contain only lowercase letters, numbers, and underscores."),
  languageCode: z
    .string()
    .trim()
    .min(2)
    .max(16)
    .regex(/^[a-z]{2,3}(?:_[A-Z]{2})?$/, "Use a Meta language code such as en or en_US."),
  purpose: z.enum(PURPOSES).default("other"),
  status: z.enum(STATUSES).default("pending"),
  description: z.string().trim().max(1000).default(""),
});

const updateSchema = templateSchema.partial().extend({ id: z.string().uuid() });
const idSchema = z.object({ id: z.string().uuid() });

async function templateAdminContext() {
  const context = await repositoryContext();
  if (!(["owner", "admin"] as string[]).includes(context.role)) throw forbidden();
  return context;
}

const refresh = () => {
  revalidatePath("/integrations");
  revalidatePath("/settings");
};

export async function listWhatsAppTemplatesAction() {
  const { supabase, organizationId } = await templateAdminContext();
  const { data, error } = await supabase
    .from("whatsapp_templates")
    .select("id,name,language_code,purpose,status,description,updated_at")
    .eq("organization_id", organizationId)
    .order("purpose")
    .order("updated_at", { ascending: false });
  if (error) throw databaseFailure(error);
  return { success: true as const, templates: data ?? [] };
}

export async function saveWhatsAppTemplateAction(input: unknown) {
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) throw validationFailed(parsed.error.issues[0]?.message);
  const { supabase, organizationId } = await templateAdminContext();
  const { data, error } = await supabase
    .from("whatsapp_templates")
    .insert({
      organization_id: organizationId,
      name: parsed.data.name,
      language_code: parsed.data.languageCode,
      purpose: parsed.data.purpose,
      status: parsed.data.status,
      description: parsed.data.description,
    })
    .select("id,name,language_code,purpose,status,description,updated_at")
    .single();
  if (error) {
    // 23505: the tenant already recorded this name+language pair.
    if ((error as { code?: string }).code === "23505")
      throw validationFailed("This template name and language is already recorded.");
    throw databaseFailure(error);
  }
  await writeAuditEvent(supabase, organizationId, "whatsapp_template.created", "whatsapp_template", data.id, { purpose: data.purpose });
  refresh();
  return { success: true as const, template: data };
}

export async function updateWhatsAppTemplateAction(input: unknown) {
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) throw validationFailed(parsed.error.issues[0]?.message);
  const { supabase, organizationId } = await templateAdminContext();
  const { id, languageCode, ...rest } = parsed.data;
  const { data, error } = await supabase
    .from("whatsapp_templates")
    .update({
      ...(rest.name !== undefined ? { name: rest.name } : {}),
      ...(languageCode !== undefined ? { language_code: languageCode } : {}),
      ...(rest.purpose !== undefined ? { purpose: rest.purpose } : {}),
      ...(rest.status !== undefined ? { status: rest.status } : {}),
      ...(rest.description !== undefined ? { description: rest.description } : {}),
    })
    .eq("id", id)
    .eq("organization_id", organizationId)
    .select("id,name,language_code,purpose,status,description,updated_at")
    .single();
  if (error) throw databaseFailure(error);
  await writeAuditEvent(supabase, organizationId, "whatsapp_template.updated", "whatsapp_template", data.id, { status: data.status });
  refresh();
  return { success: true as const, template: data };
}

export async function deleteWhatsAppTemplateAction(input: unknown) {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) throw validationFailed(parsed.error.issues[0]?.message);
  const { supabase, organizationId } = await templateAdminContext();
  const { error } = await supabase.from("whatsapp_templates").delete().eq("id", parsed.data.id).eq("organization_id", organizationId);
  if (error) throw databaseFailure(error);
  await writeAuditEvent(supabase, organizationId, "whatsapp_template.deleted", "whatsapp_template", parsed.data.id, {});
  refresh();
  return { success: true as const };
}
