export interface WhatsAppSendMessageInput { phoneNumber: string; message: string; }
export interface WhatsAppSendMessageResult { success: boolean; messageId?: string; error?: string; }
export interface WhatsAppWebhookVerificationInput { mode?: string; token?: string; challenge?: string; }
export interface WhatsAppWebhookVerificationResult { verified: boolean; challenge?: string; }
export interface NormalizedWhatsAppMessage { messageId: string; phoneNumber: string; text: string; timestamp: string; recipientId?: string; }
export type WhatsAppProviderName = "mock" | "meta" | "twilio" | "360dialog";

export class WhatsAppProviderError extends Error {
  constructor(message: string, public readonly code: "unknown_provider" | "invalid_configuration" | "invalid_payload") { super(message); this.name = "WhatsAppProviderError"; }
}
