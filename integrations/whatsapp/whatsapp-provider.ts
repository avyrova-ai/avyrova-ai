import type { NormalizedWhatsAppMessage, WhatsAppProviderName, WhatsAppSendMessageInput, WhatsAppSendMessageResult, WhatsAppWebhookVerificationInput, WhatsAppWebhookVerificationResult } from "./whatsapp-types";

/** Provider boundary for future Meta, Twilio, and 360dialog adapters. */
export interface WhatsAppProvider {
  readonly id: WhatsAppProviderName;
  sendMessage(input: WhatsAppSendMessageInput): Promise<WhatsAppSendMessageResult>;
  verifyWebhook(input: WhatsAppWebhookVerificationInput): WhatsAppWebhookVerificationResult;
  parseIncomingMessage(payload: unknown): NormalizedWhatsAppMessage | null;
}
