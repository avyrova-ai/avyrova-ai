import "server-only";
import { z } from "zod";
import { createAvaConfiguration, buildAvaContext } from "./conversation-context";
import { createConfiguredAvaAgent } from "../server";
import { ConversationService } from "@/src/conversations/conversation-service";
import { MessageService } from "@/src/conversations/message-service";
import type { AvaConversationState, MessageRow } from "@/src/conversations/conversation-types";
import { AIUsageService } from "../usage/usage-service";
import { AIRateLimitService, RateLimitExceeded } from "../usage/rate-limit-service";
import { AIProviderError } from "../providers/provider-errors";
import type { AvaAgent } from "./ava-agent";

const incomingMessage = z.object({ organizationId: z.string().uuid(), conversationId: z.string().uuid(), customerId: z.string().uuid(), message: z.string().trim().min(1).max(10000), channel: z.string().optional(), provider: z.string().optional(), externalMessageId: z.string().optional() });
const SAFE_HANDOFF_RESPONSE = "I am having trouble processing this. Let me connect you with our team.";
const MAX_CONTEXT_MESSAGES = 60, MAX_CONTEXT_CHARACTERS = 48_000, MAX_AI_TURNS_PER_DAY = 30, MAX_REPEATED_CUSTOMER_MESSAGES = 3;

export type IncomingMessageInput = z.infer<typeof incomingMessage>;
export interface AvaRuntimeDependencies { conversations?: ConversationService; messages?: MessageService; agent?: AvaAgent; usage?: Pick<AIUsageService,"record">; rateLimiter?: AIRateLimitService; }
export interface AvaRuntimeResult { response: string; confidence: "high" | "medium" | "low"; toolDecision?: string; requiresApproval: boolean; state: AvaConversationState; metadata: { model: string; inputTokens: number; outputTokens: number; totalTokens: number; messageId: string; fallback?: boolean; }; }

/** Server-side bridge from persisted customer messages to Ava with bounded, fail-safe execution. */
export async function processIncomingMessage(rawInput: IncomingMessageInput, dependencies: AvaRuntimeDependencies = {}): Promise<AvaRuntimeResult> {
  const input = incomingMessage.parse(rawInput);
  const conversations = dependencies.conversations ?? new ConversationService();
  const messages = dependencies.messages ?? new MessageService();
  const usage = dependencies.usage ?? { record: (record: Parameters<AIUsageService["record"]>[0]) => new AIUsageService().record(record) };
  const rateLimiter = dependencies.rateLimiter ?? new AIRateLimitService();
  await messages.saveCustomerMessage({ ...input, body: input.message, externalMessageId: input.externalMessageId, metadata: { source: "ava_runtime", channel: input.channel ?? "internal", provider: input.provider ?? null, externalMessageId: input.externalMessageId ?? null } });

  try {
    await Promise.all([
      rateLimiter.consume({ organizationId: input.organizationId, scope: "ava_conversation", key: input.conversationId, limit: 15, windowSeconds: 60 }),
      rateLimiter.consume({ organizationId: input.organizationId, scope: "ava_organization", key: input.organizationId, limit: 500, windowSeconds: 3600 }),
    ]);
  } catch (error) {
    const code = error instanceof RateLimitExceeded ? `rate_limited:${error.scope}` : "rate_limit_unavailable";
    return safeHandoff(input, conversations, messages, usage, code, 0);
  }

  const loaded = await conversations.loadContext(input);
  if (!loaded.conversation.ai_handling_enabled || !loaded.settings.ai_enabled) return { response: "", confidence: "low", requiresApproval: false, state: "idle", metadata: { model: "disabled", inputTokens: 0, outputTokens: 0, totalTokens: 0, messageId: "" } };
  const safetyLimit = evaluateConversationSafety(loaded.messages);
  if (safetyLimit) return safeHandoff(input, conversations, messages, usage, safetyLimit, 0);

  await conversations.updateAvaState(input, "thinking");
  const context = buildAvaContext({
    conversationId: input.conversationId,
    customer: { id: loaded.customer.id, fullName: loaded.customer.full_name, email: loaded.customer.email ?? undefined, phone: loaded.customer.phone ?? undefined, location: loaded.customer.location ?? undefined, tags: loaded.customer.tags ?? [] },
    messages: loaded.messages.map(message => ({ role: message.sender_type === "customer" ? "user" : message.sender_type === "system" ? "system" : "assistant", content: message.body, createdAt: message.created_at })),
    business: { organizationId: input.organizationId, name: loaded.settings.ai_name || "Ava", timezone: "UTC", businessHours: loaded.settings.business_hours as Record<string, unknown>, knowledge: loaded.knowledge },
    lead: loaded.lead ? { id: loaded.lead.id, status: loaded.lead.status, source: loaded.lead.source, estimatedValue: Number(loaded.lead.estimated_value), assignedTo: loaded.lead.assigned_to ?? undefined } : undefined,
    appointments: loaded.appointments.map(appointment => ({ id: appointment.id, service: "Scheduled service", startsAt: appointment.starts_at, endsAt: appointment.ends_at, status: appointment.status, location: appointment.location ?? undefined })),
    rules: createAvaConfiguration({ name: loaded.settings.ai_name, personality: toPersonality(loaded.settings.tone), responseStyle: toResponseStyle(loaded.settings.response_length), greetingMessage: loaded.settings.greeting_message, emergencyKeywords: loaded.settings.emergency_keywords, handoffRules: [loaded.settings.human_handoff_rules], aiEnabled: loaded.settings.ai_enabled }),
  });
  await conversations.updateAvaState(input, "typing");
  const startedAt = Date.now();
  try {
    const result = await (dependencies.agent ?? createConfiguredAvaAgent()).streamRespond(context);
    const state: AvaConversationState = result.tool?.toolName === "request_human_handoff" ? "handoff" : result.tool?.status === "pending_confirmation" ? "waiting_confirmation" : "idle";
    await conversations.updateAvaState(input, state);
    const reliability = readReliability(result.completion.metadata);
    const saved = await messages.saveAvaMessage({ ...input, body: result.text, metadata: { channel: input.channel ?? "internal", transport_provider: input.provider ?? null, provider: result.completion.model.provider, model: result.completion.model.id, confidence: result.knowledge.confidence, tool: result.tool?.toolName ?? null, tool_status: result.tool?.status ?? null, latency_ms: reliability.latencyMs || Date.now() - startedAt, fallback_provider_used: reliability.fallbackUsed, recovered_provider_error: reliability.errorCode ?? null } });
    try { await usage.record({ organizationId: input.organizationId, conversationId: input.conversationId, messageId: saved.id, provider: result.completion.model.provider, model: result.completion.model.id, inputTokens: result.completion.usage?.inputTokens ?? 0, outputTokens: result.completion.usage?.outputTokens ?? 0, totalTokens: result.completion.usage?.totalTokens ?? 0, status: "completed", latencyMs: reliability.latencyMs || Date.now() - startedAt, errorCode: reliability.errorCode, attemptCount: reliability.attempts, fallbackUsed: reliability.fallbackUsed }); } catch { /* Usage analytics must never interrupt a delivered Ava response. */ }
    return { response: result.text, confidence: result.knowledge.confidence, toolDecision: result.tool?.toolName, requiresApproval: result.tool?.status === "pending_confirmation", state, metadata: { model: result.completion.model.id, inputTokens: result.completion.usage.inputTokens, outputTokens: result.completion.usage.outputTokens, totalTokens: result.completion.usage.totalTokens, messageId: saved.id } };
  } catch (error) {
    const providerError = error instanceof AIProviderError ? error : undefined;
    return safeHandoff(input, conversations, messages, usage, providerError?.code ?? "provider_failure", Date.now() - startedAt, providerError?.provider ?? "unknown", providerError?.attempts ?? 1);
  }
}

async function safeHandoff(input: IncomingMessageInput, conversations: ConversationService, messages: MessageService, usage: Pick<AIUsageService,"record">, errorCode: string, latencyMs: number, provider = "system", attemptCount = 1): Promise<AvaRuntimeResult> {
  await conversations.updateAvaState(input, "handoff");
  const saved = await messages.saveAvaMessage({ ...input, body: SAFE_HANDOFF_RESPONSE, metadata: { channel: input.channel ?? "internal", transport_provider: input.provider ?? null, provider, model: "safe-handoff", fallback: true, error_code: errorCode, latency_ms: latencyMs } });
  try { await usage.record({ organizationId: input.organizationId, conversationId: input.conversationId, messageId: saved.id, provider, model: "safe-handoff", status: "failed", latencyMs, errorCode, attemptCount, inputTokens: 0, outputTokens: 0, totalTokens: 0 }); } catch { /* Monitoring must never interrupt the safe handoff. */ }
  return { response: SAFE_HANDOFF_RESPONSE, confidence: "low", requiresApproval: false, state: "handoff", metadata: { model: "safe-handoff", inputTokens: 0, outputTokens: 0, totalTokens: 0, messageId: saved.id, fallback: true } };
}

function evaluateConversationSafety(messages: MessageRow[]): string | undefined {
  if (messages.length > MAX_CONTEXT_MESSAGES) return "context_message_limit";
  if (messages.reduce((total, message) => total + message.body.length, 0) > MAX_CONTEXT_CHARACTERS) return "context_size_limit";
  const dayAgo = Date.now() - 86_400_000;
  if (messages.filter(message => message.sender_type === "ai" && new Date(message.created_at).getTime() >= dayAgo).length >= MAX_AI_TURNS_PER_DAY) return "ai_turn_limit";
  const recentCustomer = messages.filter(message => message.sender_type === "customer").slice(-MAX_REPEATED_CUSTOMER_MESSAGES).map(message => message.body.trim().toLowerCase());
  if (recentCustomer.length === MAX_REPEATED_CUSTOMER_MESSAGES && new Set(recentCustomer).size === 1) return "runaway_loop_prevention";
  return undefined;
}

function readReliability(metadata: Record<string, unknown>): { attempts: number; latencyMs: number; fallbackUsed: boolean; errorCode?: string } {
  const value = metadata.reliability;
  if (!value || typeof value !== "object" || Array.isArray(value)) return { attempts: 1, latencyMs: 0, fallbackUsed: false };
  const record = value as Record<string, unknown>;
  const providerErrors = Array.isArray(record.providerErrors) ? record.providerErrors : [];
  const firstError = providerErrors.find(error => error && typeof error === "object" && !Array.isArray(error)) as Record<string,unknown> | undefined;
  return { attempts: Math.max(1, Number(record.attempts) || 1), latencyMs: Math.max(0, Number(record.latencyMs) || 0), fallbackUsed: record.fallbackUsed === true, errorCode: typeof firstError?.code === "string" ? `recovered:${firstError.code}` : undefined };
}

const toPersonality = (tone: string) => tone.toLowerCase() === "professional" ? "professional" : tone.toLowerCase() === "casual" ? "casual" : "friendly";
const toResponseStyle = (value: string) => value.toLowerCase() === "short" ? "short" : value.toLowerCase() === "detailed" ? "detailed" : "balanced";
