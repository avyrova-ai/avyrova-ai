import "server-only";
import { z } from "zod";
import { databaseFailure, forbidden, notFound, validationFailed } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import { describeKnownIdentity, evaluateLeadQualification, isLeadStatusUpgrade, isPlaceholderName, normalizeEmail, normalizePhone, type IdentityField } from "@/src/crm/customer-identity";
import type { AvaDatabaseContextFactory } from "./context";
import type { Database, Json } from "@/types/database";

/**
 * Conversational identity capture: upgrades the SAME anonymous customer record
 * the visitor session already points at — never a second customer, lead, or
 * conversation — and recomputes the deterministic lead qualification.
 *
 * Duplicate-resolution rules (documented in docs/widget-identity-qualification.md):
 * 1. The visitor-session customer stays canonical and is updated in place.
 * 2. Same-tenant customers with the same normalized email (else phone) are
 *    looked up; exactly one match → the records are LINKED via a
 *    `possible_duplicate_of:<id>` tag and an audit event for human review.
 * 3. Zero or multiple matches → no linking. Automatic merges never happen,
 *    and lookups are always tenant-scoped, so records never merge across
 *    organizations.
 */
const inputSchema = z.object({
  organizationId: z.string().uuid(),
  customerId: z.string().uuid(),
  conversationId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(200).optional(),
  phone: z.string().trim().min(5).max(50).optional(),
  location: z.string().trim().min(2).max(250).optional(),
  requestedService: z.string().trim().min(2).max(200).optional(),
  preferredTime: z.string().trim().min(2).max(120).optional(),
}).refine(input => ["name", "email", "phone", "location", "requestedService", "preferredTime"].some(key => key in input && input[key as keyof typeof input]), "Provide at least one identity field.");

export interface CaptureIdentityResult {
  success: true;
  customerId: string;
  capturedFields: IdentityField[];
  knownFields: IdentityField[];
  missingFields: IdentityField[];
  qualification: { status: string; score: number; contactable: boolean; identityComplete: boolean };
  possibleDuplicateCustomerId?: string;
}

export async function captureAvaCustomerIdentity(raw: unknown, context: AvaDatabaseContextFactory = repositoryContext): Promise<CaptureIdentityResult> {
  const parsed = inputSchema.safeParse(raw);
  if (!parsed.success) throw validationFailed(parsed.error.issues[0].message);
  const input = parsed.data;
  const { supabase, organizationId } = await context();
  if (organizationId !== input.organizationId) throw forbidden();

  const { data: customer, error: readError } = await supabase.from("customers").select("id,full_name,email,phone,location,tags,identified_at").eq("organization_id", organizationId).eq("id", input.customerId).maybeSingle();
  if (readError) throw databaseFailure(readError);
  if (!customer) throw notFound("Customer");

  // Partial updates retain already-known values: a field is only written when
  // the customer just provided it, and a real name never regresses to a placeholder.
  const normalizedEmail = normalizeEmail(input.email);
  const normalizedPhone = normalizePhone(input.phone);
  const nextName = input.name && (isPlaceholderName(customer.full_name) || !isPlaceholderName(input.name)) ? input.name : undefined;
  const update: Database["public"]["Tables"]["customers"]["Update"] = {
    ...(nextName ? { full_name: nextName } : {}),
    ...(normalizedEmail ? { email: input.email!.trim(), normalized_email: normalizedEmail } : {}),
    ...(normalizedPhone ? { phone: input.phone!.trim(), normalized_phone: normalizedPhone } : {}),
    ...(input.location ? { location: input.location } : {}),
  };

  // Safe duplicate resolution: tenant-scoped, exact normalized match, link-only.
  let possibleDuplicateCustomerId: string | undefined;
  const lookupColumn = normalizedEmail ? "normalized_email" : normalizedPhone ? "normalized_phone" : undefined;
  const lookupValue = normalizedEmail ?? normalizedPhone;
  if (lookupColumn && lookupValue) {
    const { data: matches, error: matchError } = await supabase.from("customers").select("id").eq("organization_id", organizationId).eq(lookupColumn, lookupValue).neq("id", customer.id).limit(2);
    if (matchError) throw databaseFailure(matchError);
    if ((matches ?? []).length === 1) {
      possibleDuplicateCustomerId = matches![0].id;
      const linkTag = `possible_duplicate_of:${possibleDuplicateCustomerId}`;
      update.tags = [...new Set([...(customer.tags ?? []), linkTag])];
    }
  }

  const wasContactable = Boolean(normalizeEmail(customer.email) || normalizePhone(customer.phone));
  const merged = {
    full_name: (update.full_name as string | undefined) ?? customer.full_name,
    email: normalizedEmail ? input.email!.trim() : customer.email,
    phone: normalizedPhone ? input.phone!.trim() : customer.phone,
    location: input.location ?? customer.location,
  };
  const nowContactable = Boolean(normalizeEmail(merged.email) || normalizePhone(merged.phone));
  if (!customer.identified_at && !isPlaceholderName(merged.full_name)) update.identified_at = new Date().toISOString();

  if (Object.keys(update).length) {
    const { error: updateError } = await supabase.from("customers").update(update).eq("organization_id", organizationId).eq("id", customer.id);
    if (updateError) throw databaseFailure(updateError);
  }

  // Requested service: deterministic match against the tenant's own services.
  let serviceId: string | undefined;
  if (input.requestedService) {
    const { data: services } = await supabase.from("services").select("id,name").eq("organization_id", organizationId).eq("active", true);
    const wanted = input.requestedService.trim().toLowerCase();
    const service = (services ?? []).find(item => item.name.toLowerCase() === wanted) ?? (services ?? []).find(item => item.name.toLowerCase().includes(wanted) || wanted.includes(item.name.toLowerCase()));
    serviceId = service?.id;
  }

  // Confirmed/pending future appointment → booking-ready lead.
  const { data: appointment } = await supabase.from("appointments").select("id").eq("organization_id", organizationId).eq("customer_id", customer.id).in("status", ["pending", "confirmed"]).gte("starts_at", new Date().toISOString()).limit(1).maybeSingle();

  // Recompute the deterministic qualification on the customer's ACTIVE lead.
  const { data: lead, error: leadError } = await supabase.from("leads").select("id,status,service_id,qualification").eq("organization_id", organizationId).eq("customer_id", customer.id).in("status", ["new", "contacted", "qualified", "booked"]).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  if (leadError) throw databaseFailure(leadError);

  const previousQualification = (lead?.qualification ?? {}) as Record<string, unknown>;
  const qualification = evaluateLeadQualification({
    name: merged.full_name,
    email: merged.email,
    phone: merged.phone,
    location: merged.location,
    requestedService: input.requestedService ?? (typeof previousQualification.requested_service === "string" ? previousQualification.requested_service : null),
    preferredTime: input.preferredTime ?? (typeof previousQualification.preferred_time === "string" ? previousQualification.preferred_time : null),
    hasConfirmedAppointment: Boolean(appointment),
  });

  let becameQualified = false;
  if (lead) {
    const upgrade = isLeadStatusUpgrade(lead.status, qualification.status);
    becameQualified = upgrade && qualification.status === "qualified";
    const { error: leadUpdateError } = await supabase.from("leads").update({
      score: qualification.score,
      qualification: qualification.metadata,
      ...(upgrade ? { status: qualification.status as "qualified" | "booked" } : {}),
      ...(becameQualified || (upgrade && qualification.status === "booked") ? { qualified_at: new Date().toISOString() } : {}),
      ...(serviceId && !lead.service_id ? { service_id: serviceId } : {}),
    }).eq("organization_id", organizationId).eq("id", lead.id);
    if (leadUpdateError) throw databaseFailure(leadUpdateError);
  }

  // Durable conversational facts worth remembering (never raw contact details —
  // those live on the customer record itself).
  const memories: { kind: "preference" | "fact"; content: string }[] = [
    ...(input.requestedService ? [{ kind: "fact" as const, content: `Interested in service: ${input.requestedService.trim()}` }] : []),
    ...(input.preferredTime ? [{ kind: "preference" as const, content: `Preferred appointment time: ${input.preferredTime.trim()}` }] : []),
  ];
  for (const memory of memories) {
    await supabase.from("customer_memories").insert({ organization_id: organizationId, customer_id: customer.id, conversation_id: input.conversationId ?? null, kind: memory.kind, content: memory.content, source: "ava" }).then(() => undefined, () => undefined);
  }

  // Analytics + audit events. Metadata carries field NAMES only — never raw
  // emails, phone numbers, or message content.
  const capturedFields = (["name", "email", "phone", "location", "requestedService", "preferredTime"] as IdentityField[]).filter(field => Boolean(input[field]));
  const events: { action: string; entityType: string; entityId: string; metadata: Record<string, unknown> }[] = [
    { action: "widget.identity_captured", entityType: "customer", entityId: customer.id, metadata: { fields: capturedFields, contactable: nowContactable, ...(possibleDuplicateCustomerId ? { possible_duplicate_of: possibleDuplicateCustomerId } : {}) } },
    ...(!wasContactable && nowContactable ? [{ action: "widget.contactable_lead_created", entityType: "lead", entityId: lead?.id ?? customer.id, metadata: { customer_id: customer.id } }] : []),
    ...(becameQualified && lead ? [{ action: "lead.qualified", entityType: "lead", entityId: lead.id, metadata: { score: qualification.score, qualified_by: "ava" } }] : []),
  ];
  for (const event of events) {
    await supabase.from("audit_logs").insert({ organization_id: organizationId, action: event.action, entity_type: event.entityType, entity_id: event.entityId, metadata: event.metadata as Json }).then(() => undefined, () => undefined);
  }

  const identity = describeKnownIdentity(merged);
  return {
    success: true,
    customerId: customer.id,
    capturedFields,
    knownFields: identity.known,
    missingFields: identity.missing,
    qualification: { status: lead ? (isLeadStatusUpgrade(lead.status, qualification.status) ? qualification.status : lead.status) : qualification.status, score: qualification.score, contactable: qualification.contactable, identityComplete: qualification.identityComplete },
    possibleDuplicateCustomerId,
  };
}
