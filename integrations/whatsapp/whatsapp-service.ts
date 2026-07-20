import "server-only";
import { z } from "zod";
import type { NormalizedWhatsAppMessage, NormalizedWhatsAppStatus, WhatsAppConnectionCheck, WhatsAppProviderName, WhatsAppSendMessageResult, WhatsAppWebhookVerificationInput, WhatsAppWebhookVerificationResult } from "./whatsapp-types";
import { createWhatsAppProviderRegistry, whatsappProviderRegistry, readWhatsAppProviderName } from "./whatsapp-registry";
import type { WhatsAppProvider } from "./whatsapp-provider";

const sendInput = z.object({ phoneNumber: z.string().min(3), message: z.string().trim().min(1).max(4096) });
const templateInput = z.object({
  phoneNumber: z.string().min(3), templateName: z.string().trim().min(1).max(512), languageCode: z.string().trim().min(2).max(16),
  components: z.array(z.object({ type: z.enum(["header", "body", "button"]), parameters: z.array(z.object({ type: z.literal("text"), text: z.string() })), subType: z.string().optional(), index: z.string().optional() })).optional(),
});

/** Transport-only service: no CRM, Ava, conversation, or database responsibilities. */
export class WhatsAppService {
  constructor(private readonly provider: WhatsAppProvider = whatsappProviderRegistry.get(readWhatsAppProviderName())) {}
  get providerId(): WhatsAppProviderName { return this.provider.id; }
  get supportsTemplates(): boolean { return typeof this.provider.sendTemplateMessage === "function"; }
  async sendMessage(input: unknown): Promise<WhatsAppSendMessageResult> { return this.provider.sendMessage(sendInput.parse(input)); }
  async sendTemplateMessage(input: unknown): Promise<WhatsAppSendMessageResult> {
    if (!this.provider.sendTemplateMessage) return { success: false, error: "The configured WhatsApp provider does not support templates.", errorCode: "invalid_request", retryable: false };
    return this.provider.sendTemplateMessage(templateInput.parse(input));
  }
  verifyWebhook(input: WhatsAppWebhookVerificationInput): WhatsAppWebhookVerificationResult { return this.provider.verifyWebhook(input); }
  parseIncomingEvent(payload: unknown): NormalizedWhatsAppMessage | null { return this.provider.parseIncomingMessage(payload); }
  parseStatusUpdates(payload: unknown): NormalizedWhatsAppStatus[] { return this.provider.parseStatusUpdate?.(payload) ?? []; }
  async validateConnection(): Promise<WhatsAppConnectionCheck> { return this.provider.validateConnection?.() ?? { connected: false, error: "The configured WhatsApp provider does not support connection checks." }; }
}

export const createConfiguredWhatsAppService = (env: Record<string, string | undefined> = process.env) => new WhatsAppService(createWhatsAppProviderRegistry(env).get(readWhatsAppProviderName(env.WHATSAPP_PROVIDER)));
