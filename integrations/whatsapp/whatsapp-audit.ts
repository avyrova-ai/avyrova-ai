import "server-only";
import type { Json } from "@/types/database";
import type { createAdminClient } from "@/lib/supabase/admin";

/** Readable WhatsApp audit actions, written into the existing audit_logs stream. */
export const WHATSAPP_AUDIT = {
  validated: "whatsapp.integration_validated",
  enabled: "whatsapp.integration_enabled",
  disabled: "whatsapp.integration_disabled",
  received: "whatsapp.message_received",
  sent: "whatsapp.message_sent",
  failed: "whatsapp.message_failed",
  signatureRejected: "whatsapp.webhook_signature_rejected",
  unknownPhoneNumber: "whatsapp.unknown_phone_number",
  parseError: "whatsapp.parse_error",
  configurationError: "whatsapp.configuration_error",
  testMessageSent: "whatsapp.test_message_sent",
} as const;

export type WhatsAppAuditAction = (typeof WHATSAPP_AUDIT)[keyof typeof WHATSAPP_AUDIT];

// Audit metadata must stay free of PII: no message bodies, no full phone
// numbers. The masking helpers live in a client-safe module so the UI and the
// audit writer cannot drift apart.
export { phoneFingerprint, maskPhoneNumber } from "./phone-display";

type AuditMetadata = Record<string, string | number | boolean | null>;

/**
 * Best-effort audit write for server contexts that hold an admin client. Uses
 * the same write_audit_log RPC as the rest of the application so there is no
 * second audit path.
 */
export async function writeWhatsAppAudit(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  action: WhatsAppAuditAction,
  metadata: AuditMetadata = {},
  entityId?: string,
): Promise<void> {
  try {
    await admin.rpc("write_audit_log", {
      p_organization_id: organizationId,
      p_action: action,
      p_entity_type: "whatsapp",
      p_entity_id: entityId ?? undefined,
      p_metadata: metadata as Json,
    });
  } catch {
    // Observability must never break the customer-facing flow.
  }
}
