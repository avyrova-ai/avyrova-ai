import "server-only";
import { z } from "zod";
import { conflict, databaseFailure, forbidden, notFound, validationFailed } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import { AvailabilityService } from "@/src/scheduling/availability-service";
import type { AvaDatabaseContextFactory } from "./context";

const inputSchema = z.object({ organizationId: z.string().uuid(), customerId: z.string().uuid(), conversationId: z.string().uuid(), serviceName: z.string().trim().min(2).max(200), selectedSlot: z.string().datetime() });

export async function createAvaAppointment(raw: unknown, context: AvaDatabaseContextFactory = repositoryContext): Promise<{ success: true; appointmentId: string; startsAt: string; endsAt: string; label: string }> {
  const input = inputSchema.safeParse(raw); if (!input.success) throw validationFailed(input.error.issues[0].message);
  const { supabase, organizationId } = await context(); if (organizationId !== input.data.organizationId) throw forbidden();
  const { data: conversation, error: conversationError } = await supabase.from("conversations").select("id").eq("organization_id", organizationId).eq("id", input.data.conversationId).eq("customer_id", input.data.customerId).maybeSingle();
  if (conversationError) throw databaseFailure(conversationError); if (!conversation) throw notFound("Conversation");
  const slot = await new AvailabilityService(context).isSlotAvailable({ organizationId, serviceName: input.data.serviceName, startsAt: input.data.selectedSlot });
  if (!slot.available || !slot.service || !slot.endsAt || !slot.label) throw conflict("That appointment time is no longer available. Please choose another slot.");
  const { data, error } = await supabase.rpc("book_ava_appointment", { p_organization_id: organizationId, p_customer_id: input.data.customerId, p_service_id: slot.service.id, p_conversation_id: input.data.conversationId, p_starts_at: new Date(input.data.selectedSlot).toISOString() });
  if (error) throw databaseFailure(error);
  const booked = data?.[0]; if (!booked) throw databaseFailure(new Error("Booking did not return an appointment."));
  return { success: true, appointmentId: booked.appointment_id, startsAt: new Date(input.data.selectedSlot).toISOString(), endsAt: booked.ends_at, label: slot.label };
}
