"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createConfiguredWhatsAppService } from "@/integrations/whatsapp/whatsapp-service";
import { databaseFailure, forbidden, validationFailed } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import { writeAuditEvent } from "@/actions/audit";

const connectSchema = z.object({
  provider: z.literal("mock"),
  phoneNumber: z.string().trim().min(7).max(32),
  phoneNumberId: z.string().trim().min(2).max(128),
  recipientId: z.string().trim().min(2).max(128),
  verifyToken: z.string().trim().min(8).max(256),
});

const testSchema = z.object({
  phoneNumber: z.string().trim().min(7).max(32),
  message: z
    .string()
    .trim()
    .min(1)
    .max(4096)
    .default("Your Avyrova WhatsApp connection is ready."),
});

async function integrationAdminContext() {
  const context = await repositoryContext();
  if (!(["owner", "admin"] as string[]).includes(context.role))
    throw forbidden();
  return context;
}

function refreshIntegrationRoutes() {
  revalidatePath("/integrations");
  revalidatePath("/settings");
}

export async function connectWhatsAppAction(input: unknown) {
  const parsed = connectSchema.safeParse(input);
  if (!parsed.success) throw validationFailed(parsed.error.issues[0]?.message);
  const { supabase, organizationId } = await integrationAdminContext();
  const configuredVerifyToken = process.env.META_VERIFY_TOKEN;
  if (!configuredVerifyToken)
    throw validationFailed(
      "Set META_VERIFY_TOKEN on the server before connecting WhatsApp.",
    );
  if (parsed.data.verifyToken !== configuredVerifyToken)
    throw validationFailed(
      "The verification token does not match the server configuration.",
    );

  const now = new Date().toISOString();
  const configuration = {
    transport_provider: parsed.data.provider,
    phone_number: parsed.data.phoneNumber,
    phone_number_id: parsed.data.phoneNumberId,
    recipient_id: parsed.data.recipientId,
    verify_token_configured: true,
    connected_at: now,
  };
  const { data: existing, error: readError } = await supabase
    .from("integrations")
    .select("id")
    .eq("organization_id", organizationId)
    .in("provider", ["whatsapp", "mock"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (readError) throw databaseFailure(readError);

  const query = existing
    ? supabase
        .from("integrations")
        .update({
          provider: "mock",
          status: "connected",
          configuration,
          last_synced_at: now,
        })
        .eq("id", existing.id)
        .eq("organization_id", organizationId)
    : supabase
        .from("integrations")
        .insert({
          organization_id: organizationId,
          provider: "mock",
          status: "connected",
          configuration,
          last_synced_at: now,
        });
  const { data, error } = await query
    .select("id,provider,status,created_at,last_synced_at")
    .single();
  if (error) throw databaseFailure(error);
  await writeAuditEvent(
    supabase,
    organizationId,
    "integration.connected",
    "integration",
    data.id,
    { provider: parsed.data.provider },
  );
  refreshIntegrationRoutes();
  return { success: true as const, integration: data };
}

export async function sendWhatsAppTestMessageAction(input: unknown) {
  const parsed = testSchema.safeParse(input);
  if (!parsed.success) throw validationFailed(parsed.error.issues[0]?.message);
  await integrationAdminContext();
  try {
    const service = createConfiguredWhatsAppService();
    const result = await service.sendMessage(parsed.data);
    if (!result.success)
      return {
        success: false as const,
        message: "The test message could not be delivered.",
      };
    return {
      success: true as const,
      message: "Test message sent successfully.",
      messageId: result.messageId,
    };
  } catch {
    return {
      success: false as const,
      message:
        "The WhatsApp provider is unavailable. Check the server configuration and try again.",
    };
  }
}

export async function disconnectWhatsAppAction() {
  const { supabase, organizationId } = await integrationAdminContext();
  const { error } = await supabase
    .from("integrations")
    .update({
      status: "disconnected",
      last_synced_at: new Date().toISOString(),
    })
    .eq("organization_id", organizationId)
    .in("provider", ["whatsapp", "mock"]);
  if (error) throw databaseFailure(error);
  await writeAuditEvent(
    supabase,
    organizationId,
    "integration.disconnected",
    "integration",
    null,
    { provider: "whatsapp" },
  );
  refreshIntegrationRoutes();
  return { success: true as const };
}
