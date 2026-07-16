import { GroqProvider } from "./groq-provider";
import { MockAIProvider } from "./mock-provider";
import { OpenAIProvider } from "./openai-provider";
import { ProviderUnavailable } from "./provider-errors";
import type { AIProvider } from "./ai-provider";

export type AIProviderName = "mock" | "openai" | "groq";

export interface AIProviderConfiguration {
  provider: AIProviderName;
  fallbackProvider?: AIProviderName;
  openaiApiKey?: string;
  groqApiKey?: string;
}

export function readAIProviderConfiguration(env: Record<string, string | undefined> = process.env): AIProviderConfiguration {
  const configured = (env.AI_PROVIDER ?? "mock").toLowerCase();
  if (configured !== "mock" && configured !== "openai" && configured !== "groq") throw new ProviderUnavailable(configured, "AI_PROVIDER must be mock, openai, or groq.");
  if (env.NODE_ENV === "production" && configured === "mock") throw new ProviderUnavailable("configuration", "A real AI provider must be configured in production.");
  const fallback = env.AI_FALLBACK_PROVIDER?.trim().toLowerCase();
  if (fallback && fallback !== "mock" && fallback !== "openai" && fallback !== "groq") throw new ProviderUnavailable(fallback, "AI_FALLBACK_PROVIDER must be mock, openai, or groq.");
  const fallbackProvider: AIProviderName | undefined = fallback === "mock" || fallback === "openai" || fallback === "groq" ? fallback : undefined;
  if (env.NODE_ENV === "production" && fallbackProvider === "mock") throw new ProviderUnavailable("configuration", "The mock provider cannot be used as a production fallback.");
  return { provider: configured, fallbackProvider: fallbackProvider !== configured ? fallbackProvider : undefined, openaiApiKey: env.OPENAI_API_KEY, groqApiKey: env.GROQ_API_KEY };
}

export function getAIProvider(configuration = readAIProviderConfiguration(), provider = configuration.provider): AIProvider {
  if (provider === "mock") return new MockAIProvider();
  if (provider === "openai") {
    if (!configuration.openaiApiKey) throw new ProviderUnavailable("openai", "OPENAI_API_KEY is not configured.");
    return new OpenAIProvider(configuration.openaiApiKey);
  }
  if (!configuration.groqApiKey) throw new ProviderUnavailable("groq", "GROQ_API_KEY is not configured.");
  return new GroqProvider(configuration.groqApiKey);
}

export const getAIFallbackProvider = (configuration = readAIProviderConfiguration()): AIProvider | undefined => configuration.fallbackProvider ? getAIProvider(configuration, configuration.fallbackProvider) : undefined;
