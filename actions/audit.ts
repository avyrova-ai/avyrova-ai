import "server-only";

import type { Json } from "@/types/database";
import type { repositoryContext } from "@/repositories/context";

type SupabaseClient = Awaited<ReturnType<typeof repositoryContext>>["supabase"];

/** Best-effort, tenant-scoped audit event. Metadata must remain PII-free. */
export async function writeAuditEvent(
  supabase: SupabaseClient,
  organizationId: string,
  action: string,
  entityType: string,
  entityId?: string | null,
  metadata?: Record<string, string | number | boolean | null>,
) {
  await supabase
    .rpc("write_audit_log", {
      p_organization_id: organizationId,
      p_action: action,
      p_entity_type: entityType,
      p_entity_id: entityId ?? undefined,
      p_metadata: (metadata ?? {}) as Json,
    })
    .then(
      () => undefined,
      () => undefined,
    );
}
