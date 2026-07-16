import { z } from "zod";
import type { WhatsAppProvider } from "./whatsapp-provider";
import type { NormalizedWhatsAppMessage, WhatsAppSendMessageInput, WhatsAppSendMessageResult, WhatsAppWebhookVerificationInput, WhatsAppWebhookVerificationResult } from "./whatsapp-types";

const incomingPayload = z.object({ messageId: z.string().min(1), phoneNumber: z.string().min(3), text: z.string().min(1), timestamp: z.string().datetime().optional(), recipientId: z.string().min(1).optional() });

export class MockWhatsAppProvider implements WhatsAppProvider {
  readonly id = "mock";
  constructor(private readonly verifyToken?: string) {}

  async sendMessage(input: WhatsAppSendMessageInput): Promise<WhatsAppSendMessageResult> { return input.phoneNumber.trim() && input.message.trim() ? { success: true, messageId: `mock_${crypto.randomUUID()}` } : { success: false, error: "A phone number and message are required." }; }
  verifyWebhook(input: WhatsAppWebhookVerificationInput): WhatsAppWebhookVerificationResult { return this.verifyToken && input.mode === "subscribe" && input.token === this.verifyToken ? { verified: true, challenge: input.challenge } : { verified: false }; }
  parseIncomingMessage(payload: unknown): NormalizedWhatsAppMessage | null { const parsed = incomingPayload.safeParse(payload); return parsed.success ? { messageId: parsed.data.messageId, phoneNumber: parsed.data.phoneNumber, text: parsed.data.text, timestamp: parsed.data.timestamp ?? new Date().toISOString(), recipientId: parsed.data.recipientId } : null; }
}
