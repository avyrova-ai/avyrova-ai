import "server-only";
import { databaseFailure, forbidden } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import type { ToolAuditEntry } from "@/ai/tools/tool-types";
import type { Json } from "@/types/database";
import type { AvaDatabaseContextFactory } from "./context";

export async function persistAvaToolAudit(entry: ToolAuditEntry, context: AvaDatabaseContextFactory = repositoryContext): Promise<void> {
  const { supabase, organizationId } = await context(); if (organizationId !== entry.organizationId) throw forbidden();
  const { error } = await supabase.from("audit_logs").insert({ organization_id: organizationId, action: `ava.tool.${entry.toolName}`, entity_type: "tool", entity_id: entry.result.recordId ?? null, metadata: { conversation_id: entry.conversationId, status: entry.status, input: entry.input, result: entry.result, timestamp: entry.createdAt } as Json });
  if (error) throw databaseFailure(error);
}
