import { AIProviderError } from "../providers/provider-errors";
import { RateLimitExceeded } from "../usage/rate-limit-service";

/**
 * Centralized Ava failure handling. One place classifies every failure mode into
 * a stable `error_type` (used by ai_usage + the System Health dashboard) and
 * guarantees a customer-safe fallback message. Ava never leaves a customer
 * without a reply — the runtime always delivers AVA_FALLBACK_MESSAGE on failure.
 */
export const AVA_FALLBACK_MESSAGE = "Thanks for your message. Let me connect you with our team.";

export type AvaErrorType =
  | "provider_timeout"
  | "provider_unavailable"
  | "provider_auth"
  | "provider_rate_limited"
  | "rate_limited"
  | "invalid_model_response"
  | "tool_failure"
  | "knowledge_failure"
  | "booking_failure"
  | "context_limit"
  | "unknown";

export interface ClassifiedAvaError {
  type: AvaErrorType;
  retryable: boolean;
  provider: string;
  detail: string;
}

/** Maps any thrown value or short error code into a stable classification. */
export function classifyAvaError(error: unknown): ClassifiedAvaError {
  if (error instanceof AIProviderError) {
    const type: AvaErrorType = error.code === "timeout" ? "provider_timeout" : error.code === "authentication_failed" ? "provider_auth" : error.code === "rate_limited" ? "provider_rate_limited" : "provider_unavailable";
    return { type, retryable: error.retryable, provider: error.provider, detail: error.message };
  }
  if (error instanceof RateLimitExceeded) return { type: "rate_limited", retryable: true, provider: "system", detail: error.message };
  return classifyErrorCode(typeof error === "string" ? error : error instanceof Error ? error.message : "unknown", error);
}

/** Classifies the short `error_code` strings the runtime already produces (e.g. "rate_limited:ava_conversation"). */
export function classifyErrorCode(code: string, cause: unknown = undefined): ClassifiedAvaError {
  const normalized = code.toLowerCase();
  const type: AvaErrorType =
    normalized.includes("timeout") ? "provider_timeout" :
    normalized.startsWith("rate_limit") || normalized.includes("rate_limited") ? "rate_limited" :
    normalized.includes("context_") ? "context_limit" :
    normalized.includes("tool") ? "tool_failure" :
    normalized.includes("knowledge") ? "knowledge_failure" :
    normalized.includes("book") || normalized.includes("appointment") || normalized.includes("slot") ? "booking_failure" :
    normalized.includes("invalid") || normalized.includes("parse") ? "invalid_model_response" :
    normalized.includes("provider") || normalized.includes("auth") ? "provider_unavailable" :
    "unknown";
  return { type, retryable: type === "provider_timeout" || type === "rate_limited" || type === "provider_unavailable", provider: cause instanceof AIProviderError ? cause.provider : "system", detail: code };
}
