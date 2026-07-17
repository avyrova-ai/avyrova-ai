import type { AvaBookingSlotContext, AvaContext } from "../types";
import type { AvaToolDecision } from "./tool-types";

/** Conservative rule-based planning for the mock phase; a real model planner can replace this later. */
export class AvaToolPlanner {
  decide(message: string, context: AvaContext): AvaToolDecision | undefined {
    const normalized = message.toLowerCase();
    if (/\b(human|person|agent|representative|manager|emergency)\b/.test(normalized)) return { call: { name: "request_human_handoff", input: { customerId: context.customer.id, reason: "Customer requested human assistance or needs escalation." } }, reason: "Customer requested a human handoff." };
    const selected = matchOfferedSlot(message, context);
    if (selected && context.pendingBooking) return { call: { name: "create_appointment", input: { customerId: context.customer.id, serviceName: context.pendingBooking.serviceName, selectedSlot: selected.startsAt } }, reason: "Customer explicitly selected a previously offered appointment slot.", customerConfirmed: true };
    const datePreference = readDatePreference(message);
    if (/\b(book|schedule|appointment|availability|available)\b/.test(normalized) || (/\bneed\b/.test(normalized) && datePreference)) {
      const serviceName = context.lead?.serviceInterest ?? inferServiceName(message, datePreference);
      if (serviceName) return { call: { name: "check_availability", input: { customerId: context.customer.id, serviceName, datePreference: datePreference ?? "next available" } }, reason: "Customer is asking for real appointment availability." };
    }
    if (/\b(quote|estimate|interested|pricing|join)\b/.test(normalized)) return { call: { name: "create_lead", input: { customerId: context.customer.id, name: context.customer.fullName, email: context.customer.email, phone: context.customer.phone, source: "ava", notes: "Qualified from an Ava conversation." } }, reason: "Customer shows purchase intent." };
    return undefined;
  }
}

function readDatePreference(message: string): string | undefined {
  return message.match(/\b(today|tomorrow|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d{2}-\d{2})\b/i)?.[0];
}

function inferServiceName(message: string, datePreference?: string): string | undefined {
  const withoutDate = datePreference ? message.replace(new RegExp(datePreference.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), "") : message;
  const value = withoutDate.replace(/\b(i|we|need|want|would like|to|book|schedule|an?|appointment|availability|available|for|please)\b/gi, " ").replace(/\s+/g, " ").trim();
  return value.length >= 2 ? value : undefined;
}

function matchOfferedSlot(message: string, context: AvaContext): AvaBookingSlotContext | undefined {
  const slots = context.pendingBooking?.slots ?? [];
  if (!slots.length) return undefined;
  const normalized = message.toLowerCase().replace(/[^a-z0-9: ]/g, " ").replace(/\s+/g, " ").trim();
  const ordinal = normalized.match(/\b(first|second|third|fourth|fifth|sixth)\b/)?.[1];
  if (ordinal) return slots[["first", "second", "third", "fourth", "fifth", "sixth"].indexOf(ordinal)];
  const matches = slots.filter(slot => {
    const time = slot.label.toLowerCase().match(/\bat (\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
    if (!time) return false;
    const hour = time[1], minute = time[2] ?? "00", period = time[3];
    return normalized.includes(`${hour}:${minute} ${period}`) || (minute === "00" && normalized.includes(`${hour} ${period}`));
  });
  return matches.length === 1 ? matches[0] : undefined;
}
