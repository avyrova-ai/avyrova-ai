import { z } from "zod";
import { describeKnownIdentity } from "@/src/crm/customer-identity";
import { AvaToolPlanner } from "../tools/tool-planner";
import type { ToolRegistry } from "../tools/tool-registry";
import type { AIProvider } from "../providers/ai-provider";
import type { AIUsage, AvaContext } from "../types";

/**
 * Model-driven decision layer: one structured-output call classifies the customer's
 * intent and selects a tool before the conversational response is generated.
 *
 * Reliability contract:
 * - Works through the provider abstraction only (no vendor-specific APIs).
 * - Every model output is validated with Zod; lenient `.catch` fallbacks keep a
 *   partially-valid decision usable instead of discarding it.
 * - Any parse/provider failure degrades to the conservative heuristic planner,
 *   and a heuristic failure degrades to "no action" — Ava never crashes here.
 */

export const AVA_INTENTS = ["appointment_request", "question", "pricing_inquiry", "lead_interest", "complaint", "emergency", "human_request", "confirmation", "smalltalk", "other"] as const;
export type AvaIntent = (typeof AVA_INTENTS)[number];

export interface AvaDecision {
  intent: AvaIntent;
  confidence: number;
  reasoning: string;
  action: string | null;
  parameters: Record<string, unknown>;
  customerConfirmed: boolean;
  remember: { kind: "preference" | "issue" | "fact" | "context"; content: string } | null;
  source: "model" | "heuristic" | "none";
  usage?: AIUsage;
}

const decisionSchema = z.object({
  intent: z.enum(AVA_INTENTS).catch("other"),
  confidence: z.number().min(0).max(1).catch(0.5),
  reasoning: z.string().max(600).catch(""),
  action: z.string().min(1).nullable().catch(null),
  parameters: z.record(z.string(), z.unknown()).catch({}),
  customer_confirmed: z.boolean().catch(false),
  remember: z.object({ kind: z.enum(["preference", "issue", "fact", "context"]), content: z.string().min(2).max(500) }).nullable().catch(null),
});

export class AvaDecisionEngine {
  constructor(private readonly provider: AIProvider, private readonly fallbackPlanner: AvaToolPlanner = new AvaToolPlanner()) {}

  async decide(context: AvaContext, registry: ToolRegistry): Promise<AvaDecision> {
    const question = [...context.messages].reverse().find(message => message.role === "user")?.content ?? "";
    if (!question.trim()) return noDecision();
    try {
      const completion = await this.provider.sendMessage({
        messages: [{ role: "system", content: buildDecisionPrompt(context, registry) }, ...context.messages.slice(-12)],
        temperature: 0,
        metadata: { purpose: "ava_decision", conversationId: context.conversationId, organizationId: context.business.organizationId, customerId: context.customer.id, responseFormat: "json" },
      });
      const decision = this.parse(completion.message.content, registry);
      if (decision) return { ...decision, usage: completion.usage };
      return { ...this.heuristic(question, context), usage: completion.usage };
    } catch {
      return this.heuristic(question, context);
    }
  }

  /** Extracts and validates the structured decision; returns undefined when unusable. */
  private parse(raw: string, registry: ToolRegistry): AvaDecision | undefined {
    const json = extractJsonObject(raw);
    if (!json) return undefined;
    let candidate: unknown;
    try { candidate = JSON.parse(json); } catch { return undefined; }
    const parsed = decisionSchema.safeParse(candidate);
    if (!parsed.success) return undefined;
    const value = parsed.data;
    // A tool the registry does not know is treated as "no action", never executed blind.
    const action = value.action && registry.get(value.action) ? value.action : null;
    return { intent: value.intent, confidence: value.confidence, reasoning: value.reasoning, action, parameters: value.parameters, customerConfirmed: value.customer_confirmed, remember: value.remember, source: "model" };
  }

  /** Conservative keyword fallback used when the model output is unusable. */
  private heuristic(question: string, context: AvaContext): AvaDecision {
    try {
      const planned = this.fallbackPlanner.decide(question, context);
      if (!planned) return noDecision();
      return { intent: heuristicIntent(planned.call.name), confidence: 0.4, reasoning: planned.reason, action: planned.call.name, parameters: planned.call.input as Record<string, unknown>, customerConfirmed: planned.customerConfirmed ?? false, remember: null, source: "heuristic" };
    } catch {
      return noDecision();
    }
  }
}

const noDecision = (): AvaDecision => ({ intent: "other", confidence: 0, reasoning: "", action: null, parameters: {}, customerConfirmed: false, remember: null, source: "none" });

const heuristicIntent = (toolName: string): AvaIntent =>
  toolName === "request_human_handoff" ? "human_request" : toolName === "create_appointment" || toolName === "check_availability" ? "appointment_request" : toolName === "create_lead" ? "lead_interest" : "other";

export function buildDecisionPrompt(context: AvaContext, registry: ToolRegistry): string {
  const tools = registry.list().map(tool => `- ${tool.name}: ${tool.description}\n  parameters: ${describeSchema(tool.inputSchema)}`).join("\n");
  const memories = (context.memories ?? []).map(memory => `- (${memory.kind}) ${memory.content}`).join("\n") || "- none";
  return `You are the decision module for ${context.rules.name}, the AI receptionist for ${context.business.name}.
Analyze the customer's most recent message and output ONLY a JSON object — no prose, no markdown fences.

JSON shape:
{
  "intent": one of ${JSON.stringify(AVA_INTENTS)},
  "confidence": number between 0 and 1,
  "reasoning": short private explanation (max 2 sentences),
  "action": name of ONE tool to run now, or null,
  "parameters": object with that tool's parameters (omit customerId; it is added automatically),
  "customer_confirmed": true ONLY if the customer is explicitly confirming a previously proposed action,
  "remember": {"kind":"preference"|"issue"|"fact"|"context","content":"..."} for a durable fact worth saving about this customer, or null
}

Available tools:
${tools}

Decision rules:
- Choose an action only when the customer's message clearly calls for it; otherwise use null.
- Emergencies and explicit requests for a person → action "request_human_handoff", intent "emergency" or "human_request".
- ${context.rules.emergencyKeywords.length ? `Emergency keywords: ${context.rules.emergencyKeywords.join(", ")}.` : "No emergency keywords configured."}
- ${context.pendingToolName ? `A "${context.pendingToolName}" action is awaiting the customer's confirmation. If this message confirms it, set intent "confirmation", action "${context.pendingToolName}", and customer_confirmed true. If it declines or changes the subject, customer_confirmed stays false.` : "No action is currently awaiting confirmation."}
- For a booking request, run check_availability first with the requested service and date preference.
- If the customer explicitly selects one of the previously offered slots below, run create_appointment with that exact startsAt value and set customer_confirmed true.
- Never create_appointment with a time that is not present in the offered slots below.
- Never invent appointment times, prices, or contact details in parameters; only use details the customer stated.
- When the customer shares their name, phone, email, location, service need, or preferred time, run capture_customer_identity with EXACTLY the values they stated — never fields they did not state, and never fields already listed as known below.
- Simple questions and FAQs are answered directly; never make identity capture a precondition for an answer.
- If the customer declines to share contact details, do NOT select capture_customer_identity and set remember to {"kind":"context","content":"Declined to share contact details"}.
- If the known customer memory says the customer declined to share contact details, never ask again in this conversation.
- Prefer null over a low-confidence action.

Customer: ${context.customer.fullName}${context.customer.email ? ` · ${context.customer.email}` : ""}${context.customer.phone ? ` · ${context.customer.phone}` : ""}
Known identity fields (never re-request these): ${describeIdentity(context).known}.
Missing identity fields (ask for at most one, only when needed for booking or follow-up): ${describeIdentity(context).missing}.
Lead status: ${context.lead?.status ?? "none"}. Service interest: ${context.lead?.serviceInterest ?? "unknown"}.
Previously offered booking slots: ${context.pendingBooking ? JSON.stringify(context.pendingBooking) : "none"}.
Known customer memory:
${memories}`;
}

/** Identity fields on record vs. still missing, phrased for the decision prompt. */
function describeIdentity(context: AvaContext): { known: string; missing: string } {
  const identity = describeKnownIdentity({ full_name: context.customer.fullName, email: context.customer.email ?? null, phone: context.customer.phone ?? null, location: context.customer.location ?? null });
  return { known: identity.known.join(", ") || "none — the visitor is anonymous", missing: identity.missing.join(", ") || "none" };
}

/** Renders a Zod schema as a compact JSON-schema hint; falls back to a generic note. */
function describeSchema(schema: z.ZodType): string {
  try {
    const jsonSchema = z.toJSONSchema(schema, { io: "input" }) as { properties?: Record<string, unknown>; required?: string[] };
    if (!jsonSchema.properties) return "object";
    const required = new Set(jsonSchema.required ?? []);
    return Object.entries(jsonSchema.properties)
      .filter(([key]) => key !== "customerId")
      .map(([key, value]) => {
        const property = value as { type?: string; enum?: unknown[]; format?: string };
        const type = property.enum ? property.enum.map(item => JSON.stringify(item)).join("|") : property.format ?? property.type ?? "any";
        return `${key}${required.has(key) ? "" : "?"}: ${type}`;
      }).join(", ") || "object";
  } catch {
    return "object (see tool description)";
  }
}

/** Finds the first balanced JSON object in model output, tolerating fences and prose. */
export function extractJsonObject(raw: string): string | undefined {
  const text = raw.replace(/```(?:json)?/gi, "");
  const start = text.indexOf("{");
  if (start === -1) return undefined;
  let depth = 0, inString = false, escaped = false;
  for (let index = start; index < text.length; index++) {
    const character = text[index];
    if (escaped) { escaped = false; continue; }
    if (character === "\\") { if (inString) escaped = true; continue; }
    if (character === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (character === "{") depth++;
    if (character === "}") { depth--; if (depth === 0) return text.slice(start, index + 1); }
  }
  return undefined;
}
