import { MockWhatsAppProvider } from "./mock-whatsapp-provider";
import type { WhatsAppProvider } from "./whatsapp-provider";
import { WhatsAppProviderError, type WhatsAppProviderName } from "./whatsapp-types";

export class WhatsAppProviderRegistry {
  private readonly providers = new Map<WhatsAppProviderName, WhatsAppProvider>();
  register(name: WhatsAppProviderName, provider: WhatsAppProvider): this { this.providers.set(name, provider); return this; }
  get(name: WhatsAppProviderName): WhatsAppProvider { const provider = this.providers.get(name); if (!provider) throw new WhatsAppProviderError(`WhatsApp provider ${name} is not configured.`, "unknown_provider"); return provider; }
}

export const whatsappProviderRegistry = new WhatsAppProviderRegistry().register("mock", new MockWhatsAppProvider());
export const createWhatsAppProviderRegistry = (verifyToken?: string) => new WhatsAppProviderRegistry().register("mock", new MockWhatsAppProvider(verifyToken));
export const readWhatsAppProviderName = (value = process.env.WHATSAPP_PROVIDER ?? "mock", nodeEnv = process.env.NODE_ENV): WhatsAppProviderName => { if(nodeEnv === "production"&&value === "mock")throw new WhatsAppProviderError("A production WhatsApp provider must be configured.","invalid_configuration");if (value === "mock" || value === "meta" || value === "twilio" || value === "360dialog") return value; throw new WhatsAppProviderError("WHATSAPP_PROVIDER must name a supported provider.", "invalid_configuration"); };
