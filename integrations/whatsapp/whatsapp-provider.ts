import type { NormalizedWhatsAppMessage, NormalizedWhatsAppStatus, WhatsAppConnectionCheck, WhatsAppProviderName, WhatsAppSendMessageInput, WhatsAppSendMessageResult, WhatsAppSendTemplateInput, WhatsAppWebhookVerificationInput, WhatsAppWebhookVerificationResult } from "./whatsapp-types";

/** Provider boundary for Meta today and future Twilio and 360dialog adapters. */
export interface WhatsAppProvider {
  readonly id: WhatsAppProviderName;
  sendMessage(input: WhatsAppSendMessageInput): Promise<WhatsAppSendMessageResult>;
  verifyWebhook(input: WhatsAppWebhookVerificationInput): WhatsAppWebhookVerificationResult;
  parseIncomingMessage(payload: unknown): NormalizedWhatsAppMessage | null;
  /** Optional so transports without template support remain valid providers. */
  sendTemplateMessage?(input: WhatsAppSendTemplateInput): Promise<WhatsAppSendMessageResult>;
  parseStatusUpdate?(payload: unknown): NormalizedWhatsAppStatus[] ;
  validateConnection?(): Promise<WhatsAppConnectionCheck>;
}
