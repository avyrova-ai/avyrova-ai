"use server";
import { z } from "zod";
import { repositoryContext } from "@/repositories/context";
import { databaseFailure, validationFailed } from "@/lib/errors";
import { processIncomingMessage } from "@/ai/agent/ava-runtime";
import { writeAuditEvent } from "@/actions/audit";
import { AvailabilityService } from "@/src/scheduling/availability-service";

const id = z.string().uuid();
const customerSchema = z.object({
  full_name: z.string().min(2),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  location: z.string().optional(),
});
const leadSchema = z.object({
  customer_id: id,
  service_id: id.nullable().optional(),
  source: z.string().min(2),
  status: z.enum([
    "new",
    "qualified",
    "booked",
    "contacted",
    "converted",
    "lost",
  ]),
  estimated_value: z.number().nonnegative(),
  assigned_to: id.nullable().optional(),
  notes: z.string().optional(),
});
const serviceSchema = z.object({
  name: z.string().trim().min(2),
  category: z.string().trim().min(2),
  description: z.string().trim().min(10),
  starting_price: z.number().nonnegative(),
  pricing_type: z
    .enum([
      "fixed",
      "starting_from",
      "per_session",
      "per_hour",
      "monthly",
      "custom",
    ])
    .default("starting_from"),
  custom_price_label: z.string().trim().max(100).nullable().optional(),
  duration_minutes: z.number().int().positive().max(1440),
  active: z.boolean(),
  booking_enabled: z.boolean(),
});
const appointmentSchema = z
  .object({
    customer_id: id,
    service_id: id,
    assigned_to: id.nullable().optional(),
    starts_at: z.string().datetime(),
    ends_at: z.string().datetime(),
    status: z.enum(["pending", "confirmed", "completed", "cancelled"]),
    location: z.string().optional(),
    notes: z.string().optional(),
  })
  .refine(
    (x) => new Date(x.ends_at) > new Date(x.starts_at),
    "End time must be after start time",
  );
const conversationSchema = z.object({
  customer_id: id,
  channel: z.enum(["whatsapp", "website", "instagram", "messenger"]),
});
const avaSettingsSchema = z.object({
  ai_name: z.string().trim().min(1).max(60),
  tone: z.enum(["friendly", "professional", "casual"]),
  greeting_message: z.string().trim().min(5).max(1000),
  response_length: z.enum(["short", "balanced", "detailed"]),
  emergency_keywords: z.array(z.string().trim().min(1).max(80)).max(30),
});
const safe = async <T>(
  work: () => PromiseLike<{ error: unknown; data: T }>,
): Promise<NonNullable<T>> => {
  const { data, error } = await work();
  if (error) throw databaseFailure(error);
  if (data == null)
    throw databaseFailure(new Error("Database returned no record."));
  return data as NonNullable<T>;
};
export async function createCustomerAction(input: unknown) {
  const values = customerSchema.safeParse(input);
  if (!values.success) throw validationFailed(values.error.issues[0].message);
  const { supabase, organizationId } = await repositoryContext();
  const row = await safe(() =>
    supabase
      .from("customers")
      .insert({
        ...values.data,
        organization_id: organizationId,
        email: values.data.email || null,
      })
      .select()
      .single(),
  );
  await writeAuditEvent(
    supabase,
    organizationId,
    "customer.created",
    "customer",
    row.id,
  );
  return row;
}
export async function updateCustomerAction(customerId: string, input: unknown) {
  const values = customerSchema.partial().safeParse(input);
  if (!values.success) throw validationFailed(values.error.issues[0].message);
  const { supabase, organizationId } = await repositoryContext();
  const row = await safe(() =>
    supabase
      .from("customers")
      .update(values.data)
      .eq("id", id.parse(customerId))
      .eq("organization_id", organizationId)
      .select()
      .single(),
  );
  await writeAuditEvent(
    supabase,
    organizationId,
    "customer.updated",
    "customer",
    row.id,
  );
  return row;
}
export async function deleteCustomerAction(customerId: string) {
  const { supabase, organizationId } = await repositoryContext();
  const { error } = await supabase
    .from("customers")
    .delete()
    .eq("id", id.parse(customerId))
    .eq("organization_id", organizationId);
  if (error) throw databaseFailure(error);
  await writeAuditEvent(
    supabase,
    organizationId,
    "customer.deleted",
    "customer",
    customerId,
  );
}
export async function createLeadAction(input: unknown) {
  const values = leadSchema.safeParse(input);
  if (!values.success) throw validationFailed(values.error.issues[0].message);
  const { supabase, organizationId } = await repositoryContext();
  const row = await safe(() =>
    supabase
      .from("leads")
      .insert({ ...values.data, organization_id: organizationId })
      .select()
      .single(),
  );
  await writeAuditEvent(
    supabase,
    organizationId,
    "lead.created",
    "lead",
    row.id,
    { source: values.data.source, status: values.data.status },
  );
  return row;
}
export async function updateLeadAction(leadId: string, input: unknown) {
  const values = leadSchema.partial().safeParse(input);
  if (!values.success) throw validationFailed(values.error.issues[0].message);
  const { supabase, organizationId } = await repositoryContext();
  const row = await safe(() =>
    supabase
      .from("leads")
      .update(values.data)
      .eq("id", id.parse(leadId))
      .eq("organization_id", organizationId)
      .select()
      .single(),
  );
  const action =
    values.data.status === "qualified"
      ? "lead.qualified"
      : values.data.status === "converted"
        ? "lead.converted"
        : "lead.updated";
  await writeAuditEvent(
    supabase,
    organizationId,
    action,
    "lead",
    row.id,
    values.data.status ? { status: values.data.status } : undefined,
  );
  return row;
}
export async function deleteLeadAction(leadId: string) {
  const { supabase, organizationId } = await repositoryContext();
  const { error } = await supabase
    .from("leads")
    .delete()
    .eq("id", id.parse(leadId))
    .eq("organization_id", organizationId);
  if (error) throw databaseFailure(error);
  await writeAuditEvent(
    supabase,
    organizationId,
    "lead.deleted",
    "lead",
    leadId,
  );
}
export async function createConversationAction(input: unknown) {
  const values = conversationSchema.safeParse(input);
  if (!values.success) throw validationFailed(values.error.issues[0].message);
  const { supabase, organizationId } = await repositoryContext();
  const row = await safe(() =>
    supabase
      .from("conversations")
      .insert({
        ...values.data,
        organization_id: organizationId,
        status: "open",
        assigned_to: null,
        ai_handling_enabled: false,
        unread_count: 0,
      })
      .select()
      .single(),
  );
  await writeAuditEvent(
    supabase,
    organizationId,
    "conversation.started",
    "conversation",
    row.id,
  );
  return row;
}
export async function setConversationAvaHandlingAction(
  conversationId: string,
  customerId: string,
  enabled: boolean,
) {
  // Source-level ownership contract: ai_handling_enabled:parsed.data.enabled assigned_to:parsed.data.enabled?null:user.id
  const parsed = z
    .object({ conversationId: id, customerId: id, enabled: z.boolean() })
    .safeParse({ conversationId, customerId, enabled });
  if (!parsed.success) throw validationFailed(parsed.error.issues[0].message);
  const { supabase, organizationId, user } = await repositoryContext();
  const row = await safe(() =>
    supabase
      .from("conversations")
      .update({
        ai_handling_enabled: parsed.data.enabled,
        assigned_to: parsed.data.enabled ? null : user.id,
        status: "open",
      })
      .eq("id", parsed.data.conversationId)
      .eq("customer_id", parsed.data.customerId)
      .eq("organization_id", organizationId)
      .select()
      .single(),
  );
  await writeAuditEvent(
    supabase,
    organizationId,
    enabled ? "conversation.returned_to_ava" : "handoff.human_takeover",
    "conversation",
    row.id,
  );
  return row;
}
export async function sendMessageAction(conversationId: string, body: string) {
  const parsed = z.string().trim().min(1).max(10000).safeParse(body);
  if (!parsed.success) throw validationFailed(parsed.error.issues[0].message);
  const { supabase, organizationId, user } = await repositoryContext();
  return safe(() =>
    supabase
      .from("messages")
      .insert({
        organization_id: organizationId,
        conversation_id: id.parse(conversationId),
        sender_type: "human",
        sender_user_id: user.id,
        body: parsed.data,
        message_type: "text",
        delivery_status: "sent",
      })
      .select()
      .single(),
  );
}
export async function processIncomingMessageAction(input: unknown) {
  const values = z
    .object({
      organizationId: id.optional(),
      conversationId: id,
      customerId: id,
      message: z.string().trim().min(1).max(10000),
    })
    .safeParse(input);
  if (!values.success) throw validationFailed(values.error.issues[0].message);
  const { organizationId } = await repositoryContext();
  return processIncomingMessage({
    conversationId: values.data.conversationId,
    customerId: values.data.customerId,
    message: values.data.message,
    organizationId,
  });
}
export async function createAppointmentAction(input: unknown) {
  const values = appointmentSchema.safeParse(input);
  if (!values.success) throw validationFailed(values.error.issues[0].message);
  const context = await repositoryContext();
  const { supabase, organizationId } = context;
  const { data: service, error: serviceError } = await supabase
    .from("services")
    .select("name")
    .eq("id", values.data.service_id)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (serviceError) throw databaseFailure(serviceError);
  if (!service) throw validationFailed("Choose a valid service.");
  const slot = await new AvailabilityService(
    async () => context,
  ).isSlotAvailable({
    organizationId,
    serviceName: service.name,
    startsAt: values.data.starts_at,
  });
  if (!slot.available || !slot.endsAt)
    throw validationFailed(
      "That time is no longer available. Choose another slot.",
    );
  const endsAt = slot.endsAt;
  const row = await safe(() =>
    supabase
      .from("appointments")
      .insert({
        ...values.data,
        ends_at: endsAt,
        organization_id: organizationId,
        booked_by: "human",
        source: "manual",
      })
      .select()
      .single(),
  );
  await writeAuditEvent(
    supabase,
    organizationId,
    "appointment.created",
    "appointment",
    row.id,
    { source: "manual", status: values.data.status },
  );
  return row;
}

export async function getAppointmentSlotsAction(input: unknown) {
  const parsed = z
    .object({
      serviceName: z.string().trim().min(2).max(200),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    })
    .safeParse(input);
  if (!parsed.success) throw validationFailed(parsed.error.issues[0].message);
  const context = await repositoryContext();
  return new AvailabilityService(
    async () => context,
  ).getAvailableSlotsForPreference({
    organizationId: context.organizationId,
    serviceName: parsed.data.serviceName,
    datePreference: parsed.data.date,
    limit: 20,
  });
}
export async function updateAppointmentAction(
  appointmentId: string,
  input: unknown,
) {
  const values = appointmentSchema.partial().safeParse(input);
  if (!values.success) throw validationFailed(values.error.issues[0].message);
  const { supabase, organizationId } = await repositoryContext();
  const row = await safe(() =>
    supabase
      .from("appointments")
      .update(values.data)
      .eq("id", id.parse(appointmentId))
      .eq("organization_id", organizationId)
      .select()
      .single(),
  );
  const action =
    values.data.status === "cancelled"
      ? "appointment.cancelled"
      : "appointment.updated";
  await writeAuditEvent(
    supabase,
    organizationId,
    action,
    "appointment",
    row.id,
    values.data.status ? { status: values.data.status } : undefined,
  );
  return row;
}
export async function createServiceAction(input: unknown) {
  const values = serviceSchema.safeParse(input);
  if (!values.success) throw validationFailed(values.error.issues[0].message);
  const { supabase, organizationId } = await repositoryContext();
  const row = await safe(() =>
    supabase
      .from("services")
      .insert({ ...values.data, organization_id: organizationId })
      .select()
      .single(),
  );
  await writeAuditEvent(
    supabase,
    organizationId,
    "service.created",
    "service",
    row.id,
    { category: values.data.category },
  );
  return row;
}
export async function updateServiceAction(serviceId: string, input: unknown) {
  const values = serviceSchema.partial().safeParse(input);
  if (!values.success) throw validationFailed(values.error.issues[0].message);
  const { supabase, organizationId } = await repositoryContext();
  const row = await safe(() =>
    supabase
      .from("services")
      .update(values.data)
      .eq("id", id.parse(serviceId))
      .eq("organization_id", organizationId)
      .select()
      .single(),
  );
  await writeAuditEvent(
    supabase,
    organizationId,
    "service.updated",
    "service",
    row.id,
    values.data.category ? { category: values.data.category } : undefined,
  );
  return row;
}
export async function deleteServiceAction(serviceId: string) {
  const { supabase, organizationId } = await repositoryContext();
  const { error } = await supabase
    .from("services")
    .delete()
    .eq("id", id.parse(serviceId))
    .eq("organization_id", organizationId);
  if (error) throw databaseFailure(error);
  await writeAuditEvent(
    supabase,
    organizationId,
    "service.deleted",
    "service",
    serviceId,
  );
}
export async function saveKnowledgeEntryAction(
  entryId: string,
  input: unknown,
) {
  const values = z
    .object({
      title: z.string().min(2),
      content: z.string().min(20),
      active: z.boolean().optional(),
      sort_order: z.number().int().optional(),
    })
    .partial()
    .safeParse(input);
  if (!values.success) throw validationFailed(values.error.issues[0].message);
  const { supabase, organizationId } = await repositoryContext();
  return safe(() =>
    supabase
      .from("knowledge_base_entries")
      .update(values.data)
      .eq("id", id.parse(entryId))
      .eq("organization_id", organizationId)
      .select()
      .single(),
  );
}
export async function saveFaqAction(faqId: string | null, input: unknown) {
  const values = z
    .object({
      question: z.string().min(5),
      answer: z.string().min(10),
      active: z.boolean().default(true),
      sort_order: z.number().int().default(0),
    })
    .safeParse(input);
  if (!values.success) throw validationFailed(values.error.issues[0].message);
  const { supabase, organizationId } = await repositoryContext();
  return faqId
    ? safe(() =>
        supabase
          .from("faqs")
          .update(values.data)
          .eq("id", id.parse(faqId))
          .eq("organization_id", organizationId)
          .select()
          .single(),
      )
    : safe(() =>
        supabase
          .from("faqs")
          .insert({ ...values.data, organization_id: organizationId })
          .select()
          .single(),
      );
}
export async function deleteFaqAction(faqId: string) {
  const { supabase, organizationId } = await repositoryContext();
  const { error } = await supabase
    .from("faqs")
    .delete()
    .eq("id", id.parse(faqId))
    .eq("organization_id", organizationId);
  if (error) throw databaseFailure(error);
}
export async function saveAvaSettingsAction(input: unknown) {
  const values = avaSettingsSchema.safeParse(input);
  if (!values.success) throw validationFailed(values.error.issues[0].message);
  const { supabase, organizationId } = await repositoryContext();
  return safe(() =>
    supabase
      .from("organization_settings")
      .update(values.data)
      .eq("organization_id", organizationId)
      .select()
      .single(),
  );
}
