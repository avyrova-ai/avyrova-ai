"use server";
import { z } from "zod";
import { databaseFailure, validationFailed } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";

const filterSchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  action: z.string().max(120).optional(),
  actorUserId: z.string().uuid().optional(),
  page: z.number().int().positive().max(10000).optional().default(1),
  limit: z.number().int().positive().max(50).optional().default(25),
});

export interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  actorName: string;
  createdAt: string;
  summary: string;
}
export interface AuditLogResult {
  entries: AuditLogEntry[];
  actors: Array<{ id: string; name: string }>;
  page: number;
  pages: number;
  total: number;
}

/**
 * Reads the tenant's audit trail for Settings → Audit Logs. RLS restricts this
 * to owner/admin/manager (audit_manager_read); the query is org-scoped through
 * repositoryContext. Filters: date range, event type, and acting user.
 */
export async function getAuditLogsAction(
  rawFilter: unknown,
): Promise<AuditLogResult> {
  const filter = filterSchema.safeParse(rawFilter ?? {});
  if (!filter.success) throw validationFailed(filter.error.issues[0].message);
  const { supabase, organizationId } = await repositoryContext();

  const offset = (filter.data.page - 1) * filter.data.limit;
  let query = supabase
    .from("audit_logs")
    .select("id,action,entity_type,actor_user_id,metadata,created_at", {
      count: "exact",
    })
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .range(offset, offset + filter.data.limit - 1);
  query = query.gte(
    "created_at",
    filter.data.from ?? new Date(Date.now() - 180 * 86_400_000).toISOString(),
  );
  if (filter.data.to) query = query.lte("created_at", filter.data.to);
  if (filter.data.action) query = query.eq("action", filter.data.action);
  if (filter.data.actorUserId)
    query = query.eq("actor_user_id", filter.data.actorUserId);

  const { data, error, count } = await query;
  if (error) throw databaseFailure(error);
  const rows = data ?? [];

  // Resolve actor names (best-effort; system events have no actor).
  const actorIds = [
    ...new Set(
      rows
        .map((row) => row.actor_user_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const profiles = new Map<string, string>();
  if (actorIds.length) {
    const { data: profileRows } = await supabase
      .from("profiles")
      .select("id,full_name")
      .in("id", actorIds);
    for (const profile of profileRows ?? [])
      profiles.set(profile.id, profile.full_name ?? "Team member");
  }

  const entries: AuditLogEntry[] = rows.map((row) => ({
    id: row.id,
    action: row.action,
    entityType: row.entity_type,
    actorName: row.actor_user_id
      ? (profiles.get(row.actor_user_id) ?? "Team member")
      : "Ava / system",
    createdAt: row.created_at,
    summary: summarize(row.action, row.metadata),
  }));
  const actors = [...profiles].map(([id, name]) => ({ id, name }));
  const total = count ?? entries.length;
  return {
    entries,
    actors,
    page: filter.data.page,
    pages: Math.max(1, Math.ceil(total / filter.data.limit)),
    total,
  };
}

function summarize(action: string, metadata: unknown): string {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata))
    return "";
  const record = metadata as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof record.error_type === "string")
    parts.push(`error: ${record.error_type}`);
  if (typeof record.status === "string") parts.push(String(record.status));
  if (typeof record.service === "string") parts.push(String(record.service));
  if (typeof record.source === "string") parts.push(`source: ${record.source}`);
  return parts.join(" · ");
}
