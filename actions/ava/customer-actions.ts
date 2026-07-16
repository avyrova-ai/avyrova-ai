import "server-only";
import { z } from "zod";
import { databaseFailure, forbidden, notFound, validationFailed } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import { resolveAvaAuthor, type AvaDatabaseContextFactory } from "./context";

const inputSchema = z.object({ organizationId: z.string().uuid(), customerId: z.string().uuid(), name: z.string().min(1).optional(), email: z.string().email().optional(), phone: z.string().min(3).optional(), company: z.string().min(1).max(120).optional(), notes: z.string().min(1).max(2000).optional() }).refine(input => Object.keys(input).some(key => !["organizationId", "customerId"].includes(key)), "Provide at least one allowed customer field.");

export async function updateAvaCustomer(raw: unknown, context: AvaDatabaseContextFactory = repositoryContext): Promise<{ success: true; customerId: string }> {
  const input = inputSchema.safeParse(raw); if (!input.success) throw validationFailed(input.error.issues[0].message);
  const database = await context(); const { supabase, organizationId } = database; if (organizationId !== input.data.organizationId) throw forbidden();
  const { data: customer, error: readError } = await supabase.from("customers").select("id,tags").eq("organization_id", organizationId).eq("id", input.data.customerId).maybeSingle();
  if (readError) throw databaseFailure(readError); if (!customer) throw notFound("Customer");
  const tags = input.data.company ? [...new Set([...(customer.tags ?? []).filter(tag => !tag.startsWith("Company: ")), `Company: ${input.data.company}`])] : undefined;
  const { error } = await supabase.from("customers").update({ ...(input.data.name ? { full_name: input.data.name } : {}), ...(input.data.email ? { email: input.data.email } : {}), ...(input.data.phone ? { phone: input.data.phone } : {}), ...(tags ? { tags } : {}) }).eq("organization_id", organizationId).eq("id", input.data.customerId);
  if (error) throw databaseFailure(error);
  if (input.data.notes) { const authorId=await resolveAvaAuthor(database);const { error: noteError } = await supabase.from("internal_notes").insert({ organization_id: organizationId, customer_id: input.data.customerId, author_id: authorId, body: input.data.notes }); if (noteError) throw databaseFailure(noteError); }
  return { success: true, customerId: input.data.customerId };
}
