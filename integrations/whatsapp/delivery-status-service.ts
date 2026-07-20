import "server-only";
import { databaseFailure } from "@/lib/errors";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { NormalizedWhatsAppStatus, WhatsAppDeliveryStatus } from "./whatsapp-types";

type AdminClient = ReturnType<typeof createAdminClient>;

/** Status webhooks arrive out of order, so a status never moves backwards. */
const RANK: Record<WhatsAppDeliveryStatus, number> = { queued: 0, sent: 1, delivered: 2, read: 3, failed: 4 };
const isAdvance = (current: string | null, next: WhatsAppDeliveryStatus) => {
  if (next === "failed") return current !== "failed";
  const currentRank = current && current in RANK ? RANK[current as WhatsAppDeliveryStatus] : -1;
  return RANK[next] > currentRank && currentRank !== RANK.failed;
};

export class WhatsAppDeliveryStatusService {
  constructor(private readonly admin: AdminClient) {}

  /**
   * Resolves the organization from the outbound message row itself, so a status
   * event can never be used to reach across tenants.
   */
  async apply(statuses: NormalizedWhatsAppStatus[]): Promise<number> {
    let applied = 0;
    for (const status of statuses) {
      const { data, error } = await this.admin.from("messages").select("id,organization_id,delivery_status").eq("external_message_id", status.messageId).limit(2);
      if (error) throw databaseFailure(error);
      if (!data || data.length !== 1) continue;
      const [message] = data;
      if (!isAdvance(message.delivery_status, status.status)) continue;
      const { error: updateError } = await this.admin.from("messages").update({ delivery_status: status.status }).eq("id", message.id).eq("organization_id", message.organization_id);
      if (updateError) throw databaseFailure(updateError);
      applied += 1;
    }
    return applied;
  }
}
