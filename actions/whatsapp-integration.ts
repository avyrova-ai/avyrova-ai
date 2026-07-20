"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createConfiguredWhatsAppService } from "@/integrations/whatsapp/whatsapp-service";
import { databaseFailure, forbidden, validationFailed } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import { writeAuditEvent } from "@/actions/audit";
import { AIRateLimitService, RateLimitExceeded } from "@/ai/usage/rate-limit-service";

const WHATSAPP_INTEGRATION_PROVIDERS = ["whatsapp", "mock", "meta"];

// `recipientId` is intentionally absent: for Meta the tenant key IS the phone
// number ID, and accepting it separately invites a typo that silently breaks routing.
const connectSchema = z.object({
  provider: z.enum(["mock", "meta"]),
  phoneNumber: z.string().trim().min(7).max(32),
  phoneNumberId: z.string().trim().min(2).max(128),
  verifyToken: z.string().trim().min(8).max(256),
});

// A test send leaves the platform and costs money, so the recipient must be a
// full E.164 number the operator controls — not a loosely formatted string.
const testSchema = z.object({
  phoneNumber: z
    .string()
    .trim()
    .regex(
      /^\+[1-9]\d{7,14}$/,
      "Enter the test number in international E.164 format, for example +15551234567.",
    ),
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

  if (parsed.data.provider === "meta") {
    if (process.env.WHATSAPP_PROVIDER !== "meta")
      throw validationFailed(
        "Set WHATSAPP_PROVIDER to meta on the server before connecting a Meta number.",
      );
    if (
      process.env.META_PHONE_NUMBER_ID &&
      process.env.META_PHONE_NUMBER_ID !== parsed.data.phoneNumberId
    )
      throw validationFailed(
        "This phone number ID does not match META_PHONE_NUMBER_ID on the server.",
      );
  }

  const now = new Date().toISOString();
  const configuration = {
    transport_provider: parsed.data.provider,
    phone_number: parsed.data.phoneNumber,
    phone_number_id: parsed.data.phoneNumberId,
    // The Meta phone number ID is the trusted webhook-to-tenant routing key.
    recipient_id: parsed.data.phoneNumberId,
    verify_token_configured: true,
    connected_at: now,
  };
  const { data: existing, error: readError } = await supabase
    .from("integrations")
    .select("id")
    .eq("organization_id", organizationId)
    .in("provider", WHATSAPP_INTEGRATION_PROVIDERS)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (readError) throw databaseFailure(readError);

  const query = existing
    ? supabase
        .from("integrations")
        .update({
          provider: parsed.data.provider,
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
          provider: parsed.data.provider,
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
  await writeAuditEvent(
    supabase,
    organizationId,
    "whatsapp.integration_enabled",
    "whatsapp",
    data.id,
    { provider: parsed.data.provider },
  );
  refreshIntegrationRoutes();
  return { success: true as const, integration: data };
}

export async function sendWhatsAppTestMessageAction(input: unknown) {
  const parsed = testSchema.safeParse(input);
  if (!parsed.success) throw validationFailed(parsed.error.issues[0]?.message);
  // The organization comes from the session; a caller can never supply one.
  const { supabase, organizationId } = await integrationAdminContext();

  try {
    await new AIRateLimitService(async () => ({
      supabase,
      organizationId,
    })).consume({
      organizationId,
      scope: "whatsapp_test_message",
      key: organizationId,
      limit: 5,
      windowSeconds: 3600,
    });
  } catch (cause) {
    if (cause instanceof RateLimitExceeded)
      return {
        success: false as const,
        message: `Too many test messages. Try again in ${Math.ceil(cause.retryAfterSeconds / 60)} minute(s).`,
      };
    throw cause;
  }

  try {
    const service = createConfiguredWhatsAppService();
    const result = await service.sendMessage(parsed.data);
    // Categories only: a Meta error string can echo the recipient's number.
    await writeAuditEvent(
      supabase,
      organizationId,
      result.success ? "whatsapp.test_message_sent" : "whatsapp.message_failed",
      "whatsapp",
      null,
      {
        integration_test: true,
        provider: service.providerId,
        error_code: result.errorCode ?? null,
      },
    );
    if (!result.success)
      return {
        success: false as const,
        message: describeTestFailure(result.errorCode),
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

/** Operator-facing copy only. Meta codes and credentials are never surfaced. */
function describeTestFailure(errorCode?: string): string {
  switch (errorCode) {
    case "authentication":
      return "WhatsApp rejected the stored credentials. Ask your platform administrator to refresh the access token.";
    case "rate_limited":
      return "WhatsApp is rate limiting this number. Wait a few minutes and try again.";
    case "outside_service_window":
      return "This number has not messaged your business in the last 24 hours, so WhatsApp only allows an approved template. Ask it to message you first, or configure a template.";
    case "provider_unavailable":
      return "WhatsApp is temporarily unavailable. Try again shortly.";
    case "invalid_request":
      return "WhatsApp rejected the request. Confirm the test number is a valid WhatsApp account.";
    default:
      return "The test message could not be delivered.";
  }
}

/** Owner/admin connection check. Returns status only, never credential values. */
export async function validateWhatsAppConnectionAction() {
  const { supabase, organizationId } = await integrationAdminContext();
  try {
    const service = createConfiguredWhatsAppService();
    const check = await service.validateConnection();
    await supabase
      .from("integrations")
      .update({
        status: check.connected ? "connected" : "error",
        last_synced_at: new Date().toISOString(),
      })
      .eq("organization_id", organizationId)
      .in("provider", WHATSAPP_INTEGRATION_PROVIDERS);
    await writeAuditEvent(
      supabase,
      organizationId,
      "whatsapp.integration_validated",
      "whatsapp",
      null,
      { provider: service.providerId, connected: check.connected },
    );
    refreshIntegrationRoutes();
    return {
      success: check.connected,
      message: check.connected
        ? "The WhatsApp connection is healthy."
        : "WhatsApp could not be reached. Ask your platform administrator to check the server credentials.",
      displayPhoneNumber: check.displayPhoneNumber,
    };
  } catch {
    return {
      success: false,
      message:
        "The WhatsApp provider is not configured on the server. Contact your platform administrator.",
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
    .in("provider", WHATSAPP_INTEGRATION_PROVIDERS);
  if (error) throw databaseFailure(error);
  await writeAuditEvent(
    supabase,
    organizationId,
    "integration.disconnected",
    "integration",
    null,
    { provider: "whatsapp" },
  );
  await writeAuditEvent(
    supabase,
    organizationId,
    "whatsapp.integration_disabled",
    "whatsapp",
    null,
    { provider: "whatsapp" },
  );
  refreshIntegrationRoutes();
  return { success: true as const };
}
