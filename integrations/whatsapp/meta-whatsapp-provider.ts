import { z } from "zod";
import type { WhatsAppProvider } from "./whatsapp-provider";
import { WhatsAppProviderError, type NormalizedWhatsAppMessage, type NormalizedWhatsAppStatus, type WhatsAppConnectionCheck, type WhatsAppDeliveryStatus, type WhatsAppErrorCode, type WhatsAppInboundType, type WhatsAppSendMessageInput, type WhatsAppSendMessageResult, type WhatsAppSendTemplateInput, type WhatsAppWebhookVerificationInput, type WhatsAppWebhookVerificationResult } from "./whatsapp-types";

export const DEFAULT_GRAPH_VERSION = "v21.0";
const REQUEST_TIMEOUT_MS = 10_000;

export interface MetaWhatsAppConfig {
  accessToken: string; phoneNumberId: string; verifyToken: string;
  wabaId?: string; graphVersion?: string; displayPhoneNumber?: string;
}

/** Meta Graph API responses only ever surface an ID; bodies are never logged. */
const sendResponseSchema = z.object({ messages: z.array(z.object({ id: z.string().min(1) })).min(1) });
const errorResponseSchema = z.object({ error: z.object({ message: z.string().optional(), code: z.number().optional(), error_subcode: z.number().optional() }) });

const interactiveSchema = z.object({
  type: z.string(),
  button_reply: z.object({ id: z.string(), title: z.string() }).optional(),
  list_reply: z.object({ id: z.string(), title: z.string(), description: z.string().optional() }).optional(),
});
const mediaSchema = z.object({ id: z.string(), mime_type: z.string().optional(), filename: z.string().optional(), caption: z.string().optional() });
const messageSchema = z.object({
  id: z.string().min(1), from: z.string().min(1), timestamp: z.string().optional(), type: z.string().optional(),
  text: z.object({ body: z.string() }).optional(), interactive: interactiveSchema.optional(),
  image: mediaSchema.optional(), document: mediaSchema.optional(), audio: mediaSchema.optional(),
});
const statusSchema = z.object({ id: z.string().min(1), status: z.string(), timestamp: z.string().optional(), recipient_id: z.string().optional(), errors: z.array(z.object({ code: z.number().optional() })).optional() });
const valueSchema = z.object({
  metadata: z.object({ phone_number_id: z.string().min(1), display_phone_number: z.string().optional() }).optional(),
  contacts: z.array(z.object({ wa_id: z.string().optional(), profile: z.object({ name: z.string().optional() }).optional() })).optional(),
  messages: z.array(messageSchema).optional(), statuses: z.array(statusSchema).optional(),
});
const envelopeSchema = z.object({ object: z.string().optional(), entry: z.array(z.object({ changes: z.array(z.object({ value: valueSchema })).optional() })).optional() });

export class MetaWhatsAppProvider implements WhatsAppProvider {
  readonly id = "meta";
  private readonly config: MetaWhatsAppConfig;

  constructor(config: MetaWhatsAppConfig) {
    if (!config.accessToken?.trim() || !config.phoneNumberId?.trim())
      throw new WhatsAppProviderError("Meta WhatsApp requires an access token and phone number ID.", "invalid_configuration");
    this.config = { ...config, graphVersion: config.graphVersion?.trim() || DEFAULT_GRAPH_VERSION };
  }

  async sendMessage(input: WhatsAppSendMessageInput): Promise<WhatsAppSendMessageResult> {
    return this.post({ messaging_product: "whatsapp", recipient_type: "individual", to: normalizeRecipient(input.phoneNumber), type: "text", text: { preview_url: false, body: input.message } });
  }

  async sendTemplateMessage(input: WhatsAppSendTemplateInput): Promise<WhatsAppSendMessageResult> {
    return this.post({
      messaging_product: "whatsapp", recipient_type: "individual", to: normalizeRecipient(input.phoneNumber), type: "template",
      template: { name: input.templateName, language: { code: input.languageCode }, ...(input.components?.length ? { components: input.components.map(toGraphComponent) } : {}) },
    });
  }

  verifyWebhook(input: WhatsAppWebhookVerificationInput): WhatsAppWebhookVerificationResult {
    const expected = this.config.verifyToken;
    if (!expected || input.mode !== "subscribe" || !input.challenge || !input.token) return { verified: false };
    return constantTimeEquals(input.token, expected) ? { verified: true, challenge: input.challenge } : { verified: false };
  }

  parseIncomingMessage(payload: unknown): NormalizedWhatsAppMessage | null {
    const value = firstValue(payload);
    const message = value?.messages?.[0];
    if (!value || !message) return null;
    const recipientId = value.metadata?.phone_number_id;
    const type = message.type ?? "text";
    const contactName = value.contacts?.[0]?.profile?.name;
    const base = { messageId: message.id, phoneNumber: message.from, timestamp: toIsoTimestamp(message.timestamp), recipientId, contactName };

    if (type === "text" && message.text?.body?.trim())
      return { ...base, text: message.text.body, messageType: "text" };

    if (type === "interactive") {
      const reply = message.interactive?.button_reply ?? message.interactive?.list_reply;
      if (reply)
        return { ...base, text: reply.title, messageType: "interactive", interaction: { kind: message.interactive?.button_reply ? "button_reply" : "list_reply", id: reply.id, title: reply.title, description: message.interactive?.list_reply?.description } };
    }

    const media = message.image ?? message.document ?? message.audio;
    if (media && (type === "image" || type === "document" || type === "audio"))
      return { ...base, text: media.caption?.trim() || UNSUPPORTED_MEDIA_TEXT[type], messageType: type as WhatsAppInboundType, media: { mediaId: media.id, mimeType: media.mime_type, filename: media.filename, caption: media.caption } };

    return { ...base, text: UNSUPPORTED_FALLBACK_TEXT, messageType: "unsupported", unsupported: true };
  }

  parseStatusUpdate(payload: unknown): NormalizedWhatsAppStatus[] {
    const value = firstValue(payload);
    return (value?.statuses ?? []).flatMap(entry => {
      const status = toDeliveryStatus(entry.status);
      return status ? [{ messageId: entry.id, status, timestamp: toIsoTimestamp(entry.timestamp), recipientId: entry.recipient_id, errorCode: entry.errors?.[0]?.code }] : [];
    });
  }

  async validateConnection(): Promise<WhatsAppConnectionCheck> {
    try {
      const response = await fetch(`${this.baseUrl()}?fields=display_phone_number`, { headers: { Authorization: `Bearer ${this.config.accessToken}` }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      if (!response.ok) return { connected: false, error: describeFailure(await safeJson(response), response.status) };
      const body = await safeJson(response);
      const parsed = z.object({ display_phone_number: z.string().optional() }).safeParse(body);
      return { connected: true, displayPhoneNumber: parsed.success ? parsed.data.display_phone_number : undefined };
    } catch { return { connected: false, error: "The Meta Graph API could not be reached." }; }
  }

  private baseUrl(): string { return `https://graph.facebook.com/${this.config.graphVersion}/${this.config.phoneNumberId}`; }

  private async post(payload: Record<string, unknown>): Promise<WhatsAppSendMessageResult> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl()}/messages`, {
        method: "POST", headers: { Authorization: `Bearer ${this.config.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload), signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch { return { success: false, error: "The Meta Graph API could not be reached.", errorCode: "transport", retryable: true }; }

    const body = await safeJson(response);
    if (!response.ok) {
      const errorCode = classifyFailure(body, response.status);
      return { success: false, error: describeFailure(body, response.status), errorCode, retryable: isRetryable(errorCode, response.status) };
    }
    const parsed = sendResponseSchema.safeParse(body);
    if (!parsed.success) return { success: false, error: "The Meta Graph API returned an unexpected response.", errorCode: "unknown", retryable: false };
    return { success: true, messageId: parsed.data.messages[0].id };
  }
}

const UNSUPPORTED_FALLBACK_TEXT = "[Unsupported WhatsApp message]";
const UNSUPPORTED_MEDIA_TEXT: Record<string, string> = { image: "[Image received]", document: "[Document received]", audio: "[Voice note received]" };

const firstValue = (payload: unknown) => {
  const parsed = envelopeSchema.safeParse(payload);
  if (!parsed.success) return null;
  for (const entry of parsed.data.entry ?? [])
    for (const change of entry.changes ?? [])
      if (change.value.messages?.length || change.value.statuses?.length) return change.value;
  return parsed.data.entry?.[0]?.changes?.[0]?.value ?? null;
};

/** Meta expects digits only with country code and no leading plus. */
const normalizeRecipient = (value: string) => value.trim().replace(/\D/g, "");

const toIsoTimestamp = (value?: string) => {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000).toISOString() : new Date().toISOString();
};

const toDeliveryStatus = (value: string): WhatsAppDeliveryStatus | null =>
  value === "sent" || value === "delivered" || value === "read" || value === "failed" ? value : null;

const toGraphComponent = (component: { type: string; parameters: { type: "text"; text: string }[]; subType?: string; index?: string }) => ({
  type: component.type, ...(component.subType ? { sub_type: component.subType } : {}), ...(component.index ? { index: component.index } : {}), parameters: component.parameters,
});

const safeJson = async (response: Response): Promise<unknown> => { try { return await response.json(); } catch { return null; } };

const metaErrorCode = (body: unknown): number | undefined => {
  const parsed = errorResponseSchema.safeParse(body);
  return parsed.success ? parsed.data.error.code : undefined;
};

/** Meta 131047 and 131051 indicate the customer-service window has closed. */
const classifyFailure = (body: unknown, status: number): WhatsAppErrorCode => {
  const code = metaErrorCode(body);
  if (code === 131047 || code === 131051) return "outside_service_window";
  if (status === 401 || status === 403 || code === 190) return "authentication";
  if (status === 429 || code === 130429 || code === 80007) return "rate_limited";
  if (status >= 500) return "provider_unavailable";
  if (status >= 400) return "invalid_request";
  return "unknown";
};

const isRetryable = (code: WhatsAppErrorCode, status: number) => code === "rate_limited" || code === "provider_unavailable" || code === "transport" || status >= 500;

/** Generic messages only: Meta error text can echo recipient identifiers. */
const describeFailure = (body: unknown, status: number): string => {
  switch (classifyFailure(body, status)) {
    case "authentication": return "The Meta WhatsApp access token was rejected.";
    case "rate_limited": return "Meta is rate limiting WhatsApp sends. Retry shortly.";
    case "outside_service_window": return "The 24-hour customer-service window has closed. An approved template is required.";
    case "provider_unavailable": return "Meta WhatsApp is temporarily unavailable.";
    case "invalid_request": return "Meta rejected the WhatsApp request as invalid.";
    default: return "The WhatsApp message could not be sent.";
  }
};

/** Length-independent comparison so verify-token checks do not leak timing. */
function constantTimeEquals(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a), right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  for (let index = 0; index < Math.max(left.length, right.length); index += 1)
    diff |= (left[index] ?? 0) ^ (right[index] ?? 0);
  return diff === 0;
}
