import "server-only";
import { z } from "zod";
import { databaseFailure, forbidden, notFound, validationFailed } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import { resolveAvaAuthor, type AvaDatabaseContextFactory } from "./context";

const inputSchema = z.object({ organizationId: z.string().uuid(), customerId: z.string().uuid(), conversationId: z.string().uuid(), content: z.string().min(2).max(2000) });
export async function addAvaInternalNote(raw: unknown, context: AvaDatabaseContextFactory = repositoryContext): Promise<{ success: true; noteId: string }> { const input = inputSchema.safeParse(raw); if (!input.success) throw validationFailed(input.error.issues[0].message); const database=await context();const { supabase, organizationId }=database;if (organizationId !== input.data.organizationId) throw forbidden(); const { data: conversation, error: readError } = await supabase.from("conversations").select("id").eq("organization_id", organizationId).eq("id", input.data.conversationId).eq("customer_id", input.data.customerId).maybeSingle(); if (readError) throw databaseFailure(readError); if (!conversation) throw notFound("Conversation");const authorId=await resolveAvaAuthor(database); const { data, error } = await supabase.from("internal_notes").insert({ organization_id: organizationId, customer_id: input.data.customerId, conversation_id: input.data.conversationId, author_id: authorId, body: input.data.content }).select("id").single(); if (error) throw databaseFailure(error); return { success: true, noteId: data.id }; }
