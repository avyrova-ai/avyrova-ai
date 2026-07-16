import "server-only";
import { z } from "zod";
import { databaseFailure, forbidden, notFound, validationFailed } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import type { AvaDatabaseContextFactory } from "./context";

const inputSchema = z.object({ organizationId: z.string().uuid(), customerId: z.string().uuid(), title: z.string().min(2), startTime: z.string().datetime(), endTime: z.string().datetime(), status: z.enum(["pending", "confirmed"]).default("pending"), location: z.string().max(300).optional() }).refine(input => new Date(input.endTime) > new Date(input.startTime), "End time must be after start time.");

export async function createAvaAppointment(raw: unknown, context: AvaDatabaseContextFactory = repositoryContext): Promise<{ success: true; appointmentId: string }> {
  const input = inputSchema.safeParse(raw); if (!input.success) throw validationFailed(input.error.issues[0].message);
  const { supabase, organizationId } = await context(); if (organizationId !== input.data.organizationId) throw forbidden();
  const [{ data: customer, error: customerError }, { data: service, error: serviceError }] = await Promise.all([supabase.from("customers").select("id").eq("organization_id", organizationId).eq("id", input.data.customerId).maybeSingle(), supabase.from("services").select("id").eq("organization_id", organizationId).eq("active", true).ilike("name", input.data.title).maybeSingle()]);
  if (customerError || serviceError) throw databaseFailure(customerError ?? serviceError); if (!customer) throw notFound("Customer"); if (!service) throw notFound("Active service");
  const { data, error } = await supabase.from("appointments").insert({ organization_id: organizationId, customer_id: input.data.customerId, service_id: service.id, starts_at: input.data.startTime, ends_at: input.data.endTime, status: input.data.status, location: input.data.location ?? "" }).select("id").single();
  if (error) throw databaseFailure(error); return { success: true, appointmentId: data.id };
}
