import "server-only";
import { z } from "zod";
import { conflict, databaseFailure, forbidden, notFound, validationFailed } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import type { AvaDatabaseContextFactory } from "./context";

const inputSchema = z.object({ organizationId: z.string().uuid(), customerId: z.string().uuid(), name: z.string().min(1), email: z.string().email().optional(), phone: z.string().min(3).optional(), source: z.string().min(2), status: z.literal("new").default("new"), notes: z.string().max(1000).optional() });

export async function createAvaLead(raw: unknown, context: AvaDatabaseContextFactory = repositoryContext): Promise<{ success: true; leadId: string }> {
  const input = inputSchema.safeParse(raw); if (!input.success) throw validationFailed(input.error.issues[0].message);
  const { supabase, organizationId } = await context(); if (organizationId !== input.data.organizationId) throw forbidden();
  const { data: customer, error: customerError } = await supabase.from("customers").select("id").eq("organization_id", organizationId).eq("id", input.data.customerId).maybeSingle();
  if (customerError) throw databaseFailure(customerError); if (!customer) throw notFound("Customer");
  const { data: existing, error: existingError } = await supabase.from("leads").select("id").eq("organization_id", organizationId).eq("customer_id", input.data.customerId).in("status", ["new", "contacted", "qualified"]).maybeSingle();
  if (existingError) throw databaseFailure(existingError); if (existing) throw conflict("An active lead already exists for this customer.");
  const { data, error } = await supabase.from("leads").insert({ organization_id: organizationId, customer_id: input.data.customerId, source: input.data.source, status: input.data.status, estimated_value: 0, notes: input.data.notes ?? "Created by Ava" }).select("id").single();
  if (error) throw databaseFailure(error);
  // Analytics event stream (best-effort — never blocks lead creation).
  await supabase.from("audit_logs").insert({ organization_id: organizationId, action: "lead.created", entity_type: "lead", entity_id: data.id, metadata: { source: input.data.source, created_by: "ava" } }).then(() => undefined, () => undefined);
  return { success: true, leadId: data.id };
}

const statusSchema = z.object({ organizationId: z.string().uuid(), customerId: z.string().uuid(), status: z.enum(["contacted", "qualified", "converted", "lost"]), reason: z.string().max(500).optional() });

/** Advances the customer's most recent active lead through the pipeline. Ava may not resurrect closed leads. */
export async function updateAvaLeadStatus(raw: unknown, context: AvaDatabaseContextFactory = repositoryContext): Promise<{ success: true; leadId: string; status: string }> {
  const input = statusSchema.safeParse(raw); if (!input.success) throw validationFailed(input.error.issues[0].message);
  const { supabase, organizationId } = await context(); if (organizationId !== input.data.organizationId) throw forbidden();
  const { data: lead, error: leadError } = await supabase.from("leads").select("id,status,notes").eq("organization_id", organizationId).eq("customer_id", input.data.customerId).in("status", ["new", "contacted", "qualified"]).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  if (leadError) throw databaseFailure(leadError); if (!lead) throw notFound("Active lead");
  const note = input.data.reason ? `${lead.notes ? `${lead.notes}\n` : ""}Ava: ${input.data.reason}`.slice(0, 2000) : lead.notes;
  const { error } = await supabase.from("leads").update({ status: input.data.status, notes: note }).eq("organization_id", organizationId).eq("id", lead.id);
  if (error) throw databaseFailure(error); return { success: true, leadId: lead.id, status: input.data.status };
}
