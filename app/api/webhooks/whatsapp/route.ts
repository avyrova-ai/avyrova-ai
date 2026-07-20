import { createConfiguredWhatsAppService } from "@/integrations/whatsapp/whatsapp-service";
import { webhookEventSchema, webhookVerificationSchema, type NormalizedIncomingMessage } from "@/integrations/whatsapp/webhook-types";
import { WhatsAppConversationHandler } from "@/integrations/whatsapp/whatsapp-conversation-handler";
import { WhatsAppDeliveryStatusService } from "@/integrations/whatsapp/delivery-status-service";
import { createAdminClient } from "@/lib/supabase/admin";
import { RateLimitExceeded } from "@/ai/usage/rate-limit-service";
import { MAX_WEBHOOK_BODY_BYTES, verifyWhatsAppWebhookSignature } from "@/integrations/whatsapp/webhook-security";

const forbidden = () => new Response("Forbidden", { status: 403 });
const invalidPayload = () => Response.json({ error: "Invalid WhatsApp webhook payload." }, { status: 400 });
const unauthorizedPayload = () => Response.json({ error: "Webhook authentication failed." }, { status: 401 });
const unavailable = () => Response.json({ error: "Webhook processing is not configured." }, { status: 503 });
const acknowledged = () => Response.json({ received: true }, { status: 200 });

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const verification = webhookVerificationSchema.safeParse({ mode: url.searchParams.get("hub.mode"), token: url.searchParams.get("hub.verify_token"), challenge: url.searchParams.get("hub.challenge") });
  if (!verification.success || !process.env.META_VERIFY_TOKEN) return forbidden();
  try {
    const service = createConfiguredWhatsAppService();
    const result = service.verifyWebhook(verification.data);
    if (!result.verified || !result.challenge) return forbidden();
    logWebhook(service.providerId, "verification");
    return new Response(result.challenge, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  } catch { return forbidden(); }
}

export async function POST(request: Request): Promise<Response> {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_WEBHOOK_BODY_BYTES) return Response.json({ error: "Webhook payload is too large." }, { status: 413 });
  let body: string;
  try { body = await request.text(); } catch { return invalidPayload(); }
  if (new TextEncoder().encode(body).byteLength > MAX_WEBHOOK_BODY_BYTES) return Response.json({ error: "Webhook payload is too large." }, { status: 413 });

  // The signature is checked before the body is parsed so unverified input is never deserialized.
  const appSecret = process.env.META_APP_SECRET;
  const signatureRequired = process.env.NODE_ENV === "production" || Boolean(appSecret);
  if (signatureRequired && !appSecret) return unavailable();
  if (signatureRequired && !verifyWhatsAppWebhookSignature(body, request.headers.get("x-hub-signature-256"), appSecret!)) return unauthorizedPayload();

  let raw: unknown;
  try { raw = JSON.parse(body); } catch { return invalidPayload(); }
  const event = webhookEventSchema.safeParse(raw);
  if (!event.success) return invalidPayload();

  try {
    const service = createConfiguredWhatsAppService();

    // Delivery receipts carry no message content and are acknowledged on their own.
    const statuses = service.parseStatusUpdates(event.data);
    if (statuses.length) {
      await new WhatsAppDeliveryStatusService(createAdminClient()).apply(statuses);
      logWebhook(service.providerId, "status");
      return acknowledged();
    }

    const message = service.parseIncomingEvent(event.data);
    if (!message) return invalidPayload();
    const normalized: NormalizedIncomingMessage = { ...message, provider: service.providerId };
    logWebhook(normalized.provider, "message", normalized.messageId);
    const conversation = await new WhatsAppConversationHandler(service).handle(normalized);
    return Response.json({ received: true, conversationId: conversation.conversationId }, { status: 200 });
  } catch (error) {
    if (error instanceof RateLimitExceeded) return Response.json({ error: "Too many WhatsApp requests. Please retry shortly." }, { status: 429, headers: { "Retry-After": String(error.retryAfterSeconds) } });
    return Response.json({ error: "WhatsApp event could not be processed." }, { status: 503 });
  }
}

const logWebhook = (provider: string, eventType: "verification" | "message" | "status", messageId?: string) => { if (process.env.NODE_ENV !== "production") console.info("WhatsApp webhook received", { provider, eventType, messageId }); };
