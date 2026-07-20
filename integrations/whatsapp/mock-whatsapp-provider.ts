import { z } from "zod";
import type { WhatsAppProvider } from "./whatsapp-provider";
import type { NormalizedWhatsAppMessage, NormalizedWhatsAppStatus, WhatsAppConnectionCheck, WhatsAppSendMessageInput, WhatsAppSendMessageResult, WhatsAppSendTemplateInput, WhatsAppWebhookVerificationInput, WhatsAppWebhookVerificationResult } from "./whatsapp-types";

const incomingPayload = z.object({ messageId: z.string().min(1), phoneNumber: z.string().min(3), text: z.string().min(1), timestamp: z.string().datetime().optional(), recipientId: z.string().min(1).optional(), contactName: z.string().optional() });
const statusPayload = z.object({ statuses: z.array(z.object({ messageId: z.string().min(1), status: z.enum(["queued", "sent", "delivered", "read", "failed"]), timestamp: z.string().datetime().optional() })) });

export class MockWhatsAppProvider implements WhatsAppProvider {
  readonly id = "mock";
  constructor(private readonly verifyToken?: string) {}

  async sendMessage(input: WhatsAppSendMessageInput): Promise<WhatsAppSendMessageResult> { return input.phoneNumber.trim() && input.message.trim() ? { success: true, messageId: `mock_${crypto.randomUUID()}` } : { success: false, error: "A phone number and message are required.", errorCode: "invalid_request", retryable: false }; }
  async sendTemplateMessage(input: WhatsAppSendTemplateInput): Promise<WhatsAppSendMessageResult> { return input.phoneNumber.trim() && input.templateName.trim() ? { success: true, messageId: `mock_template_${crypto.randomUUID()}` } : { success: false, error: "A phone number and template name are required.", errorCode: "invalid_request", retryable: false }; }
  verifyWebhook(input: WhatsAppWebhookVerificationInput): WhatsAppWebhookVerificationResult { return this.verifyToken && input.mode === "subscribe" && input.token === this.verifyToken ? { verified: true, challenge: input.challenge } : { verified: false }; }
  parseIncomingMessage(payload: unknown): NormalizedWhatsAppMessage | null { const parsed = incomingPayload.safeParse(payload); return parsed.success ? { messageId: parsed.data.messageId, phoneNumber: parsed.data.phoneNumber, text: parsed.data.text, timestamp: parsed.data.timestamp ?? new Date().toISOString(), recipientId: parsed.data.recipientId, messageType: "text", contactName: parsed.data.contactName } : null; }
  parseStatusUpdate(payload: unknown): NormalizedWhatsAppStatus[] { const parsed = statusPayload.safeParse(payload); return parsed.success ? parsed.data.statuses.map(entry => ({ messageId: entry.messageId, status: entry.status, timestamp: entry.timestamp ?? new Date().toISOString() })) : []; }
  async validateConnection(): Promise<WhatsAppConnectionCheck> { return { connected: true, displayPhoneNumber: "+1 555 0100" }; }
}
