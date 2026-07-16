import "server-only";
import { z } from "zod";
import type { NormalizedWhatsAppMessage, WhatsAppProviderName, WhatsAppSendMessageResult, WhatsAppWebhookVerificationInput, WhatsAppWebhookVerificationResult } from "./whatsapp-types";
import { createWhatsAppProviderRegistry, whatsappProviderRegistry, readWhatsAppProviderName } from "./whatsapp-registry";
import type { WhatsAppProvider } from "./whatsapp-provider";

const sendInput = z.object({ phoneNumber: z.string().min(3), message: z.string().trim().min(1).max(4096) });

/** Transport-only service: no CRM, Ava, conversation, or database responsibilities. */
export class WhatsAppService {
  constructor(private readonly provider: WhatsAppProvider = whatsappProviderRegistry.get(readWhatsAppProviderName())) {}
  get providerId(): WhatsAppProviderName { return this.provider.id; }
  async sendMessage(input: unknown): Promise<WhatsAppSendMessageResult> { return this.provider.sendMessage(sendInput.parse(input)); }
  verifyWebhook(input: WhatsAppWebhookVerificationInput): WhatsAppWebhookVerificationResult { return this.provider.verifyWebhook(input); }
  parseIncomingEvent(payload: unknown): NormalizedWhatsAppMessage | null { return this.provider.parseIncomingMessage(payload); }
}

export const createConfiguredWhatsAppService = (env: Record<string, string | undefined> = process.env) => { const registry = createWhatsAppProviderRegistry(env.META_VERIFY_TOKEN); return new WhatsAppService(registry.get(readWhatsAppProviderName(env.WHATSAPP_PROVIDER))); };
