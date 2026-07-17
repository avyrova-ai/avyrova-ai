export type AIMessageRole = "system" | "user" | "assistant";

export interface AIMessage {
  role: AIMessageRole;
  content: string;
  name?: string;
  createdAt?: string;
}

export interface AIModelInfo {
  id: string;
  provider: string;
  displayName: string;
  supportsStreaming: boolean;
}

export interface AIUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface AICompletionRequest {
  messages: AIMessage[];
  model?: string;
  temperature?: number;
  metadata?: Record<string, unknown>;
  signal?: AbortSignal;
}

export interface AICompletionResponse {
  id: string;
  message: AIMessage;
  model: AIModelInfo;
  usage: AIUsage;
  finishReason: "stop" | "length" | "content_filter" | "error";
  metadata: Record<string, unknown>;
}

export type AIStreamEvent =
  | { type: "text_delta"; delta: string }
  | { type: "usage"; usage: AIUsage }
  | { type: "complete"; response: AICompletionResponse };

export type AvaPersonality = "friendly" | "professional" | "casual";
export type AvaResponseStyle = "short" | "balanced" | "detailed";

export interface AvaConfiguration {
  name: string;
  personality: AvaPersonality;
  responseStyle: AvaResponseStyle;
  greetingMessage: string;
  emergencyKeywords: string[];
  handoffRules: string[];
  informationToCollect: string[];
  aiEnabled: boolean;
}

export interface AvaCustomerContext {
  id: string;
  fullName: string;
  email?: string;
  phone?: string;
  location?: string;
  tags?: string[];
}

export interface AvaLeadContext {
  id: string;
  status: string;
  source?: string;
  serviceInterest?: string;
  estimatedValue?: number;
  assignedTo?: string;
}

export interface AvaAppointmentContext {
  id: string;
  service: string;
  startsAt: string;
  endsAt?: string;
  status: string;
  location?: string;
}

export interface AvaBusinessContext {
  organizationId: string;
  name: string;
  industry?: string;
  timezone?: string;
  businessHours?: Record<string, unknown>;
  knowledge?: Array<{ title: string; content: string }>;
}

export interface AvaMemoryContext {
  kind: "preference" | "issue" | "fact" | "context";
  content: string;
}

export interface AvaBookingSlotContext { startsAt: string; endsAt: string; label: string; }
export interface AvaPendingBookingContext { serviceName: string; timezone: string; slots: AvaBookingSlotContext[]; }

export interface AvaContext {
  conversationId: string;
  customer: AvaCustomerContext;
  messages: AIMessage[];
  business: AvaBusinessContext;
  lead?: AvaLeadContext;
  appointments: AvaAppointmentContext[];
  rules: AvaConfiguration;
  /** Durable customer facts loaded from persistent memory. */
  memories?: AvaMemoryContext[];
  /** Tool proposed in the previous Ava turn that awaits the customer's confirmation. */
  pendingToolName?: string;
  /** Structured availability from the latest successful check_availability turn. */
  pendingBooking?: AvaPendingBookingContext;
}

export interface AvaAgentResponse {
  text: string;
  completion: AICompletionResponse;
  context: Pick<AvaContext, "conversationId" | "customer" | "business">;
  systemPrompt: string;
  knowledge: KnowledgeRetrievalResult;
  tool?: import("./tools/tool-types").ToolExecutionResult;
  decision?: import("./agent/ava-decision").AvaDecision;
}
import type { KnowledgeRetrievalResult } from "./knowledge/knowledge-types";
