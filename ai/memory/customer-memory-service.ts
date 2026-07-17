import "server-only";
import { z } from "zod";
import { databaseFailure, forbidden, validationFailed } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import type { TenantDatabaseContextFactory } from "@/src/conversations/database-context";
import type { AvaMemoryContext } from "../types";

const MAX_MEMORIES_PER_CUSTOMER = 40;
const saveSchema = z.object({
  organizationId: z.string().uuid(),
  customerId: z.string().uuid(),
  conversationId: z.string().uuid().optional(),
  kind: z.enum(["preference", "issue", "fact", "context"]),
  content: z.string().trim().min(2).max(500),
  source: z.enum(["ava", "human"]).default("ava"),
});

/**
 * Persistent, tenant-scoped customer memory: durable facts Ava recalls across
 * conversations ("gate code 4412", "AC issue last month", "prefers mornings").
 * Complements the transient MemoryManager transcript interface; this is the
 * database-backed store the interface anticipated.
 */
export class CustomerMemoryService {
  constructor(private readonly context: TenantDatabaseContextFactory = repositoryContext) {}

  async list(organizationId: string, customerId: string, limit = 20): Promise<AvaMemoryContext[]> {
    const { supabase, organizationId: activeOrganizationId } = await this.context();
    if (activeOrganizationId !== organizationId) throw forbidden();
    const { data, error } = await supabase.from("customer_memories").select("kind,content").eq("organization_id", organizationId).eq("customer_id", customerId).order("created_at", { ascending: false }).limit(limit);
    if (error) throw databaseFailure(error);
    return (data ?? []).map(row => ({ kind: row.kind as AvaMemoryContext["kind"], content: row.content })).reverse();
  }

  /** Saves a memory unless an identical one already exists; enforces a per-customer cap. */
  async save(raw: unknown): Promise<{ saved: boolean }> {
    const input = saveSchema.safeParse(raw);
    if (!input.success) throw validationFailed(input.error.issues[0].message);
    const { supabase, organizationId } = await this.context();
    if (organizationId !== input.data.organizationId) throw forbidden();
    const { data: existing, error: existingError } = await supabase.from("customer_memories").select("id", { count: "exact" }).eq("organization_id", organizationId).eq("customer_id", input.data.customerId);
    if (existingError) throw databaseFailure(existingError);
    if ((existing?.length ?? 0) >= MAX_MEMORIES_PER_CUSTOMER) return { saved: false };
    const { data: duplicate, error: duplicateError } = await supabase.from("customer_memories").select("id").eq("organization_id", organizationId).eq("customer_id", input.data.customerId).eq("content", input.data.content).limit(1).maybeSingle();
    if (duplicateError) throw databaseFailure(duplicateError);
    if (duplicate) return { saved: false };
    const { error } = await supabase.from("customer_memories").insert({ organization_id: organizationId, customer_id: input.data.customerId, conversation_id: input.data.conversationId ?? null, kind: input.data.kind, content: input.data.content, source: input.data.source });
    if (error) throw databaseFailure(error);
    return { saved: true };
  }
}
