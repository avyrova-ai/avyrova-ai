import { z } from "zod";
import type { WhatsAppInboundType, WhatsAppInteractionPayload, WhatsAppMediaMetadata, WhatsAppProviderName } from "./whatsapp-types";

export const webhookVerificationSchema = z.object({ mode: z.literal("subscribe"), token: z.string().min(1), challenge: z.string().min(1) });
export const webhookEventSchema = z.record(z.string(), z.unknown());

export type WebhookVerificationRequest = z.infer<typeof webhookVerificationSchema>;
export type WebhookEvent = z.infer<typeof webhookEventSchema>;
export interface NormalizedIncomingMessage {
  messageId: string; phoneNumber: string; text: string; timestamp: string; provider: WhatsAppProviderName; recipientId?: string;
  messageType?: WhatsAppInboundType; interaction?: WhatsAppInteractionPayload; contactName?: string; unsupported?: boolean; media?: WhatsAppMediaMetadata;
}
