import "server-only";
import { databaseFailure, notFound } from "@/lib/errors";
import type { TenantDatabaseContextFactory } from "@/src/conversations/database-context";

export type AvaDatabaseContextFactory = TenantDatabaseContextFactory;

export async function resolveAvaAuthor(context: Awaited<ReturnType<AvaDatabaseContextFactory>>): Promise<string> {
  const candidate = context as typeof context & { user?: { id?: string } };
  if (candidate.user?.id) return candidate.user.id;
  const { data, error } = await context.supabase.from("organization_members").select("user_id").eq("organization_id",context.organizationId).eq("role","owner").eq("status","active").limit(1).maybeSingle();
  if (error) throw databaseFailure(error);
  if (!data) throw notFound("Workspace owner");
  return data.user_id;
}
