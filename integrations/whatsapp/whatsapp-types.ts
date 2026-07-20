export interface WhatsAppSendMessageInput { phoneNumber: string; message: string; }
export interface WhatsAppTemplateComponent { type: "header" | "body" | "button"; parameters: { type: "text"; text: string }[]; subType?: string; index?: string; }
export interface WhatsAppSendTemplateInput { phoneNumber: string; templateName: string; languageCode: string; components?: WhatsAppTemplateComponent[]; }
export interface WhatsAppSendMessageResult { success: boolean; messageId?: string; error?: string; errorCode?: WhatsAppErrorCode; retryable?: boolean; }
export interface WhatsAppWebhookVerificationInput { mode?: string; token?: string; challenge?: string; }
export interface WhatsAppWebhookVerificationResult { verified: boolean; challenge?: string; }
export interface WhatsAppConnectionCheck { connected: boolean; error?: string; displayPhoneNumber?: string; }

/** Provider-neutral inbound message. `text` carries the resolved intent for interactive replies. */
export interface NormalizedWhatsAppMessage {
  messageId: string; phoneNumber: string; text: string; timestamp: string; recipientId?: string;
  messageType?: WhatsAppInboundType; interaction?: WhatsAppInteractionPayload; contactName?: string; unsupported?: boolean; media?: WhatsAppMediaMetadata;
}
export type WhatsAppInboundType = "text" | "interactive" | "image" | "document" | "audio" | "unsupported";
export interface WhatsAppInteractionPayload { kind: "button_reply" | "list_reply"; id: string; title: string; description?: string; }
export interface WhatsAppMediaMetadata { mediaId: string; mimeType?: string; filename?: string; caption?: string; }

/** Provider-neutral outbound delivery status, ordered from least to most advanced. */
export type WhatsAppDeliveryStatus = "queued" | "sent" | "delivered" | "read" | "failed";
export interface NormalizedWhatsAppStatus { messageId: string; status: WhatsAppDeliveryStatus; timestamp: string; recipientId?: string; errorCode?: number; }

export type WhatsAppErrorCode = "invalid_request" | "authentication" | "rate_limited" | "outside_service_window" | "transport" | "provider_unavailable" | "unknown";
export type WhatsAppProviderName = "mock" | "meta" | "twilio" | "360dialog";

export class WhatsAppProviderError extends Error {
  constructor(message: string, public readonly code: "unknown_provider" | "invalid_configuration" | "invalid_payload") { super(message); this.name = "WhatsAppProviderError"; }
}
