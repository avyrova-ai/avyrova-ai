import type { AICompletionRequest, AICompletionResponse, AIStreamEvent, AIUsage } from "../types";
import type { AIProvider } from "./ai-provider";

const model = { id: "ava-mock-v1", provider: "mock", displayName: "Ava Mock", supportsStreaming: true } as const;

export class MockAIProvider implements AIProvider {
  readonly id = "mock";
  readonly model = model;
  private usage: AIUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

  async sendMessage(request: AICompletionRequest): Promise<AICompletionResponse> {
    const latestCustomerMessage = [...request.messages].reverse().find(message => message.role === "user")?.content.trim();
    const systemPrompt = request.messages.find(message => message.role === "system")?.content ?? "";
    const content = request.metadata?.purpose === "ava_decision"
      ? mockDecision(latestCustomerMessage ?? "", systemPrompt)
      : mockToolResponse(systemPrompt) ?? (latestCustomerMessage ? `Ava demo response: I received “${latestCustomerMessage}”.` : "Ava demo response: How can I help today?");
    const inputTokens = estimateTokens(request.messages.map(message => message.content).join(" "));
    const outputTokens = estimateTokens(content);
    const usage = { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens };
    this.usage = addUsage(this.usage, usage);
    return { id: crypto.randomUUID(), message: { role: "assistant", content }, model, usage, finishReason: "stop", metadata: { provider: this.id, mock: true } };
  }

  async *streamMessage(request: AICompletionRequest): AsyncIterable<AIStreamEvent> {
    const response = await this.sendMessage(request);
    for (const token of response.message.content.split(/(\s+)/).filter(Boolean)) yield { type: "text_delta", delta: token };
    yield { type: "usage", usage: response.usage };
    yield { type: "complete", response };
  }

  async getUsage(): Promise<AIUsage> { return { ...this.usage }; }
}

/** Structured decision JSON so development mode exercises the model decision path end to end. */
const mockDecision = (message: string, systemPrompt: string): string => {
  const normalized = message.toLowerCase();
  const pending = readPendingBooking(systemPrompt), selected = pending ? matchMockSlot(normalized, pending.slots) : undefined;
  const decision = /\b(human|person|agent|representative|manager|emergency)\b/.test(normalized)
    ? { intent: "human_request", confidence: 0.9, action: "request_human_handoff", parameters: { reason: "Customer asked for a person." } }
    : selected && pending
      ? { intent: "confirmation", confidence: 0.95, action: "create_appointment", parameters: { serviceName: pending.serviceName, selectedSlot: selected.startsAt }, customer_confirmed: true }
      : /\b(book|schedule|appointment|availability|available|tomorrow|today)\b/.test(normalized)
        ? { intent: "appointment_request", confidence: 0.85, action: "check_availability", parameters: { serviceName: readServiceInterest(systemPrompt) ?? inferMockService(message), datePreference: message.match(/\b(today|tomorrow|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d{2}-\d{2})\b/i)?.[0] ?? "next available" } }
      : /\b(quote|estimate|interested|pricing|price|join)\b/.test(normalized)
        ? { intent: "pricing_inquiry", confidence: 0.8, action: "create_lead", parameters: { source: "ava", notes: "Pricing interest from mock decision." } }
        : { intent: "question", confidence: 0.6, action: null, parameters: {} };
  return JSON.stringify({ reasoning: "Mock keyword decision for development.", customer_confirmed: /\b(yes|confirm|correct|sounds good)\b/.test(normalized), remember: null, ...decision });
};

const mockToolResponse = (prompt: string): string | undefined => prompt.match(/Tool action: (?:check_availability|create_appointment) [^\n]*?completed\. ([^\n]+)/)?.[1]?.replace(/\.+$/, "");
const readServiceInterest = (prompt: string): string | undefined => { const value = prompt.match(/Service interest: ([^\n.]+)/)?.[1]?.trim(); return value && value !== "unknown" ? value : undefined; };
const inferMockService = (message: string) => message.replace(/\b(i|need|want|to|book|schedule|an?|appointment|today|tomorrow|next week|please)\b/gi, " ").replace(/\s+/g, " ").trim() || "General service";
const readPendingBooking = (prompt: string): { serviceName: string; slots: Array<{ startsAt: string; label: string }> } | undefined => { const raw = prompt.match(/Previously offered booking slots: (\{[^\n]+\})\./)?.[1]; if (!raw) return undefined; try { const value = JSON.parse(raw) as { serviceName?: unknown; slots?: unknown }; if (typeof value.serviceName !== "string" || !Array.isArray(value.slots)) return undefined; const slots = value.slots.flatMap(slot => { if (!slot || typeof slot !== "object") return []; const record = slot as Record<string, unknown>; return typeof record.startsAt === "string" && typeof record.label === "string" ? [{ startsAt: record.startsAt, label: record.label }] : []; }); return { serviceName: value.serviceName, slots }; } catch { return undefined; } };
const matchMockSlot = (message: string, slots: Array<{ startsAt: string; label: string }>) => slots.find(slot => { const time = slot.label.toLowerCase().match(/at (\d{1,2})(?::(\d{2}))?\s*(am|pm)/); if (!time) return false; const minute = time[2] ?? "00"; return message.includes(`${time[1]}:${minute} ${time[3]}`) || (minute === "00" && message.includes(`${time[1]} ${time[3]}`)); });

const estimateTokens = (value: string) => Math.max(1, Math.ceil(value.length / 4));
const addUsage = (current: AIUsage, next: AIUsage): AIUsage => ({ inputTokens: current.inputTokens + next.inputTokens, outputTokens: current.outputTokens + next.outputTokens, totalTokens: current.totalTokens + next.totalTokens });
