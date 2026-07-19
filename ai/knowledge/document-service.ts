import "server-only";
import { z } from "zod";
import { chunkDocument } from "./chunker";
import {
  databaseFailure,
  forbidden,
  notFound,
  validationFailed,
} from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import type { TenantDatabaseContextFactory } from "@/src/conversations/database-context";
import type { Database, Json } from "@/types/database";

export type KnowledgeDocumentRow =
  Database["public"]["Tables"]["knowledge_documents"]["Row"];
export type KnowledgeChunkRow =
  Database["public"]["Tables"]["knowledge_chunks"]["Row"];

const categories = [
  "general",
  "services",
  "pricing",
  "policies",
  "faq",
  "emergency",
  "custom",
] as const;
const createSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(100000),
  category: z.enum(categories).default("general"),
});
const updateSchema = createSchema
  .partial()
  .extend({ active: z.boolean().optional() })
  .refine(
    (input) => Object.keys(input).length > 0,
    "Provide at least one field to update.",
  );

/**
 * Tenant-scoped CRUD + retrieval for long-form business knowledge.
 * Documents are re-chunked on every content write so chunks never drift from
 * their source. Search is term-based today; the pgvector upgrade replaces only
 * the `search` implementation.
 */
export class KnowledgeDocumentService {
  constructor(
    private readonly context: TenantDatabaseContextFactory = repositoryContext,
  ) {}

  async list(): Promise<KnowledgeDocumentRow[]> {
    const { supabase, organizationId } = await this.context();
    const { data, error } = await supabase
      .from("knowledge_documents")
      .select("*")
      .eq("organization_id", organizationId)
      .order("updated_at", { ascending: false });
    if (error) throw databaseFailure(error);
    return data ?? [];
  }

  async create(
    raw: unknown,
    createdBy?: string,
  ): Promise<KnowledgeDocumentRow> {
    const input = createSchema.safeParse(raw);
    if (!input.success) throw validationFailed(input.error.issues[0].message);
    const { supabase, organizationId } = await this.context();
    const { data, error } = await supabase
      .from("knowledge_documents")
      .insert({
        organization_id: organizationId,
        title: input.data.title,
        content: input.data.content,
        category: input.data.category,
        created_by: createdBy ?? null,
      })
      .select()
      .single();
    if (error) throw databaseFailure(error);
    await this.replaceChunks(
      organizationId,
      data.id,
      input.data.content,
      input.data.title,
    );
    await supabase.rpc("write_audit_log", {
      p_organization_id: organizationId,
      p_action: "knowledge.document.created",
      p_entity_type: "knowledge_document",
      p_entity_id: data.id,
      p_new_values: input.data as Json,
    });
    return data;
  }

  async update(
    documentId: string,
    raw: unknown,
  ): Promise<KnowledgeDocumentRow> {
    const input = updateSchema.safeParse(raw);
    if (!input.success) throw validationFailed(input.error.issues[0].message);
    const { supabase, organizationId } = await this.context();
    const { data, error } = await supabase
      .from("knowledge_documents")
      .update({
        ...(input.data.title !== undefined ? { title: input.data.title } : {}),
        ...(input.data.content !== undefined
          ? { content: input.data.content }
          : {}),
        ...(input.data.category !== undefined
          ? { category: input.data.category }
          : {}),
        ...(input.data.active !== undefined
          ? { active: input.data.active }
          : {}),
      })
      .eq("organization_id", organizationId)
      .eq("id", documentId)
      .select()
      .maybeSingle();
    if (error) throw databaseFailure(error);
    if (!data) throw notFound("Knowledge document");
    if (input.data.content !== undefined)
      await this.replaceChunks(
        organizationId,
        data.id,
        data.content,
        data.title,
      );
    await supabase.rpc("write_audit_log", {
      p_organization_id: organizationId,
      p_action: "knowledge.document.updated",
      p_entity_type: "knowledge_document",
      p_entity_id: data.id,
      p_new_values: input.data as Json,
    });
    return data;
  }

  async remove(documentId: string): Promise<void> {
    const { supabase, organizationId } = await this.context();
    const { error, count } = await supabase
      .from("knowledge_documents")
      .delete({ count: "exact" })
      .eq("organization_id", organizationId)
      .eq("id", documentId);
    if (error) throw databaseFailure(error);
    if (!count) throw notFound("Knowledge document");
    await supabase.rpc("write_audit_log", {
      p_organization_id: organizationId,
      p_action: "knowledge.document.deleted",
      p_entity_type: "knowledge_document",
      p_entity_id: documentId,
    });
  }

  /**
   * Term-based chunk search over active documents (RAG-ready call shape).
   * Guarded so retrieval problems degrade to "no extra knowledge", never a failed turn.
   */
  async search(
    organizationId: string,
    query: string,
    limit = 5,
  ): Promise<Array<{ documentTitle: string; content: string }>> {
    const terms = (query.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).slice(
      0,
      6,
    );
    if (!terms.length) return [];
    try {
      const { supabase, organizationId: activeOrganizationId } =
        await this.context();
      if (activeOrganizationId !== organizationId) throw forbidden();
      const { data, error } = await supabase
        .from("knowledge_chunks")
        .select("content, metadata, knowledge_documents!inner(title, active)")
        .eq("organization_id", organizationId)
        .eq("knowledge_documents.active", true)
        .or(terms.map((term) => `content.ilike.%${term}%`).join(","))
        .limit(limit * 4);
      if (error) throw databaseFailure(error);
      return (data ?? [])
        .map((row) => ({
          documentTitle: (
            row.knowledge_documents as unknown as { title: string }
          ).title,
          content: row.content,
          score: terms.filter((term) =>
            row.content.toLowerCase().includes(term),
          ).length,
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map(({ documentTitle, content }) => ({ documentTitle, content }));
    } catch {
      return [];
    }
  }

  private async replaceChunks(
    organizationId: string,
    documentId: string,
    content: string,
    title: string,
  ): Promise<void> {
    const { supabase } = await this.context();
    const { error: deleteError } = await supabase
      .from("knowledge_chunks")
      .delete()
      .eq("organization_id", organizationId)
      .eq("document_id", documentId);
    if (deleteError) throw databaseFailure(deleteError);
    const chunks = chunkDocument(content);
    if (!chunks.length) return;
    const { error } = await supabase
      .from("knowledge_chunks")
      .insert(
        chunks.map((chunk) => ({
          organization_id: organizationId,
          document_id: documentId,
          chunk_index: chunk.index,
          content: chunk.content,
          metadata: { title } as Json,
        })),
      );
    if (error) throw databaseFailure(error);
  }
}
