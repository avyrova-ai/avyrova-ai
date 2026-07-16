import type { AvaContext } from "../types";
import type { AvaToolDecision } from "./tool-types";

/** Conservative rule-based planning for the mock phase; a real model planner can replace this later. */
export class AvaToolPlanner {
  decide(message: string, context: AvaContext): AvaToolDecision | undefined {
    const normalized = message.toLowerCase();
    if (/\b(human|person|agent|representative|manager|emergency)\b/.test(normalized)) return { call: { name: "request_human_handoff", input: { customerId: context.customer.id, reason: "Customer requested human assistance or needs escalation." } }, reason: "Customer requested a human handoff." };
    if (/\b(book|schedule|appointment)\b/.test(normalized)) return { call: { name: "create_appointment", input: { customerId: context.customer.id, title: context.lead?.serviceInterest ?? "Requested service", startTime: new Date(Date.now() + 86400000).toISOString(), endTime: new Date(Date.now() + 90000000).toISOString(), status: "pending" } }, reason: "Customer is asking to arrange an appointment." };
    if (/\b(quote|estimate|interested|pricing|join)\b/.test(normalized)) return { call: { name: "create_lead", input: { customerId: context.customer.id, name: context.customer.fullName, email: context.customer.email, phone: context.customer.phone, source: "ava", notes: "Qualified from an Ava conversation." } }, reason: "Customer shows purchase intent." };
    return undefined;
  }
}
