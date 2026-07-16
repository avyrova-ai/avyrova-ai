import type { AIUsageRecordInput } from "./usage-types";

export interface ModelPricing { inputPerMillionTokens: number; outputPerMillionTokens: number; }

/** Estimated USD rates are intentionally isolated here so provider pricing can be updated without touching Ava. */
const pricing: Record<string, ModelPricing> = {
  "openai:gpt-4o-mini": { inputPerMillionTokens: 0.15, outputPerMillionTokens: 0.6 },
  "groq:llama-3.3-70b-versatile": { inputPerMillionTokens: 0.59, outputPerMillionTokens: 0.79 },
};

export const getModelPricing = (provider: string, model: string): ModelPricing => pricing[`${provider}:${model}`] ?? { inputPerMillionTokens: 0, outputPerMillionTokens: 0 };
export const calculateEstimatedCost = (usage: Pick<AIUsageRecordInput, "provider" | "model" | "inputTokens" | "outputTokens">): number => { const rate = getModelPricing(usage.provider, usage.model); return Number((((usage.inputTokens ?? 0) / 1_000_000) * rate.inputPerMillionTokens + ((usage.outputTokens ?? 0) / 1_000_000) * rate.outputPerMillionTokens).toFixed(6)); };
