import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { processIncomingMessage } from "@/ai/agent/ava-runtime";
import { createConfiguredAvaAgent } from "@/ai/server";
import { ConversationService } from "@/src/conversations/conversation-service";
import { MessageService } from "@/src/conversations/message-service";
import {
  AIRateLimitService,
  RateLimitExceeded,
} from "@/ai/usage/rate-limit-service";
import { AIUsageService } from "@/ai/usage/usage-service";
import { NotificationService } from "@/src/notifications/notification-service";
import { CustomerMemoryService } from "@/ai/memory/customer-memory-service";
import { normalizeEmail, normalizePhone } from "@/src/crm/customer-identity";

// The public API deliberately uses an admin client only after resolving the opaque
// public id and validating the signed visitor token/origin on the server.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = any;
const visitorTokenSchema = z.preprocess(
  (value) =>
    typeof value === "string" && value.length >= 32 && value.length <= 200
      ? value
      : undefined,
  z.string().min(32).max(200).optional(),
);
const bootstrapSchema = z.object({
  businessId: z.string().uuid(),
  visitorToken: visitorTokenSchema,
});
const messageSchema = bootstrapSchema.extend({
  message: z.string().trim().min(1).max(4000),
  identity: z
    .object({
      name: z.string().trim().min(2).max(120).optional(),
      email: z.string().email().optional(),
      phone: z.string().trim().min(3).max(50).optional(),
    })
    .optional(),
});
const hash = async (value: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  )
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
const newToken = () =>
  `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, "");
const visitorName = (token: string) =>
  `Visitor #${token.slice(-4).toUpperCase()}`;

async function resolve(db: Admin, publicId: string, origin: string | null) {
  const { data: organization, error } = await db
    .from("organizations")
    .select("id,name,public_id")
    .eq("public_id", publicId)
    .maybeSingle();
  if (error || !organization)
    throw new PublicWidgetError("Widget is unavailable.", 404);
  const { data: settings, error: settingsError } = await db
    .from("widget_settings")
    .select(
      "enabled,welcome_message,color,position,launcher_label,widget_size,allowed_origins",
    )
    .eq("organization_id", organization.id)
    .maybeSingle();
  if (settingsError || !settings || !settings.enabled)
    throw new PublicWidgetError("This chat is unavailable.", 404);
  const allowed = settings.allowed_origins as string[];
  if (origin && allowed.length && !allowed.includes(origin))
    throw new PublicWidgetError(
      "This website is not approved for this widget.",
      403,
    );
  return { organization, settings };
}
async function session(
  db: Admin,
  organizationId: string,
  token: string | undefined,
  origin: string | null,
) {
  const tokenValue = token ?? newToken(),
    tokenHash = await hash(tokenValue);
  const { data: existing, error } = await db
    .from("widget_visitor_sessions")
    .select("*")
    .eq("token_hash", tokenHash)
    .eq("organization_id", organizationId)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw new PublicWidgetError("Unable to start chat.", 503);
  if (existing) {
    await db
      .from("widget_visitor_sessions")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("id", existing.id);
    return { record: existing, token: tokenValue };
  }
  const { data, error: insertError } = await db
    .from("widget_visitor_sessions")
    .insert({ organization_id: organizationId, token_hash: tokenHash, origin })
    .select()
    .single();
  if (insertError) throw new PublicWidgetError("Unable to start chat.", 503);
  return { record: data, token: tokenValue };
}
const contextFor = (db: Admin, organizationId: string) => async () => ({
  supabase: db,
  organizationId,
});

export class PublicWidgetError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}
export async function bootstrapWidget(raw: unknown, origin: string | null) {
  const input = bootstrapSchema.parse(raw),
    db = createAdminClient() as Admin,
    resolved = await resolve(db, input.businessId, origin),
    visitor = await session(
      db,
      resolved.organization.id,
      input.visitorToken,
      origin,
    );
  let messages: unknown[] = [];
  if (visitor.record.conversation_id) {
    const { data } = await db
      .from("messages")
      .select("id,sender_type,body,created_at")
      .eq("organization_id", resolved.organization.id)
      .eq("conversation_id", visitor.record.conversation_id)
      .order("created_at")
      .limit(80);
    messages = data ?? [];
  }
  return {
    visitorToken: visitor.token,
    business: {
      name: resolved.organization.name,
      welcomeMessage: resolved.settings.welcome_message,
      color: resolved.settings.color,
      position: resolved.settings.position,
      launcherLabel: resolved.settings.launcher_label,
      size: resolved.settings.widget_size,
    },
    messages,
  };
}

export async function sendWidgetMessage(raw: unknown, origin: string | null) {
  const input = messageSchema.parse(raw),
    db = createAdminClient() as Admin,
    resolved = await resolve(db, input.businessId, origin),
    visitor = await session(
      db,
      resolved.organization.id,
      input.visitorToken,
      origin,
    ),
    context = contextFor(db, resolved.organization.id);
  const limiter = new AIRateLimitService(context);
  try {
    await limiter.consume({
      organizationId: resolved.organization.id,
      scope: "website_widget_visitor",
      key: visitor.record.id,
      limit: 20,
      windowSeconds: 3600,
    });
  } catch (error) {
    if (error instanceof RateLimitExceeded)
      throw new PublicWidgetError(
        "Please wait a moment before sending another message.",
        429,
      );
    throw new PublicWidgetError("Chat is temporarily unavailable.", 503);
  }
  // Identity payloads are rate-limited separately: contact-detail churn is far rarer than chat.
  if (input.identity) {
    try {
      await limiter.consume({
        organizationId: resolved.organization.id,
        scope: "widget_identity",
        key: visitor.record.id,
        limit: 10,
        windowSeconds: 3600,
      });
    } catch (error) {
      if (error instanceof RateLimitExceeded)
        throw new PublicWidgetError(
          "Please wait a moment before updating your details.",
          429,
        );
      throw new PublicWidgetError("Chat is temporarily unavailable.", 503);
    }
  }
  let customerId = visitor.record.customer_id as string | null,
    conversationId = visitor.record.conversation_id as string | null;
  const identityColumns = (identity: {
    name?: string;
    email?: string;
    phone?: string;
  }) => ({
    ...(identity.name ? { full_name: identity.name } : {}),
    ...(identity.email
      ? {
          email: identity.email,
          normalized_email: normalizeEmail(identity.email) ?? null,
        }
      : {}),
    ...(identity.phone
      ? {
          phone: identity.phone,
          normalized_phone: normalizePhone(identity.phone) ?? null,
        }
      : {}),
    ...(identity.name ? { identified_at: new Date().toISOString() } : {}),
  });
  if (!customerId) {
    const { data, error } = await db
      .from("customers")
      .insert({
        organization_id: resolved.organization.id,
        full_name: visitorName(visitor.token),
        preferred_channel: "website",
        tags: ["website_widget"],
        status: "active",
        ...(input.identity ? identityColumns(input.identity) : {}),
      })
      .select("id")
      .single();
    if (error) throw new PublicWidgetError("Unable to start chat.", 503);
    customerId = data.id;
    const { data: lead } = await db
      .from("leads")
      .select("id")
      .eq("organization_id", resolved.organization.id)
      .eq("customer_id", customerId)
      .in("status", ["new", "contacted", "qualified"])
      .maybeSingle();
    if (!lead)
      await db.from("leads").insert({
        organization_id: resolved.organization.id,
        customer_id: customerId,
        source: "website_widget",
        status: "new",
        estimated_value: 0,
        notes: "Created by Ava website widget",
      });
  } else if (input.identity) {
    await db
      .from("customers")
      .update(identityColumns(input.identity))
      .eq("organization_id", resolved.organization.id)
      .eq("id", customerId);
  }
  if (!conversationId) {
    const { data, error } = await db
      .from("conversations")
      .insert({
        organization_id: resolved.organization.id,
        customer_id: customerId,
        channel: "website",
        status: "open",
        ai_handling_enabled: true,
        unread_count: 0,
      })
      .select("id")
      .single();
    if (error) throw new PublicWidgetError("Unable to start chat.", 503);
    conversationId = data.id;
    await db
      .from("widget_visitor_sessions")
      .update({
        customer_id: customerId,
        conversation_id: conversationId,
        last_seen_at: new Date().toISOString(),
      })
      .eq("id", visitor.record.id);
    await db
      .from("audit_logs")
      .insert({
        organization_id: resolved.organization.id,
        action: "conversation.started",
        entity_type: "conversation",
        entity_id: conversationId,
        metadata: { channel: "website_widget" },
      })
      .then(
        () => undefined,
        () => undefined,
      );
  }
  const result = await processIncomingMessage(
    {
      organizationId: resolved.organization.id,
      conversationId: conversationId!,
      customerId: customerId!,
      message: input.message,
      channel: "website_widget",
      provider: "website_widget",
    },
    {
      conversations: new ConversationService(context),
      messages: new MessageService(context),
      rateLimiter: limiter,
      usage: new AIUsageService(context),
      agent: createConfiguredAvaAgent(undefined, context),
      notifications: new NotificationService(context),
      customerMemory: new CustomerMemoryService(context),
    },
  );
  return {
    visitorToken: visitor.token,
    conversationId,
    response: result.response,
    state: result.state,
    requiresApproval: result.requiresApproval,
  };
}
