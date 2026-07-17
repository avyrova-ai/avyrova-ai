import "server-only";
import { z } from "zod";
import { databaseFailure, forbidden, validationFailed } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import type { TenantDatabaseContextFactory } from "@/src/conversations/database-context";
import type { Json } from "@/types/database";

export type NotificationType = "human_handoff" | "emergency" | "action_pending" | "system";

const emitSchema = z.object({
  organizationId: z.string().uuid(),
  type: z.enum(["human_handoff", "emergency", "action_pending", "system"]),
  title: z.string().trim().min(1).max(140),
  body: z.string().trim().min(1).max(1000),
  userId: z.string().uuid().optional(),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

export type NotificationEvent = z.infer<typeof emitSchema>;

/**
 * Internal notification event system. Rows land in the (realtime-published)
 * notifications table; `user_id` null targets the whole workspace, which the
 * existing RLS read policy already supports. External delivery (email/SMS/push)
 * plugs in later as consumers of the same events.
 */
export class NotificationService {
  constructor(private readonly context: TenantDatabaseContextFactory = repositoryContext) {}

  async emit(raw: NotificationEvent): Promise<{ notificationId: string }> {
    const input = emitSchema.safeParse(raw);
    if (!input.success) throw validationFailed(input.error.issues[0].message);
    const { supabase, organizationId } = await this.context();
    if (organizationId !== input.data.organizationId) throw forbidden();
    const { data, error } = await supabase.from("notifications").insert({ organization_id: organizationId, user_id: input.data.userId ?? null, type: input.data.type, title: input.data.title, body: input.data.body, metadata: input.data.metadata as Json }).select("id").single();
    if (error) throw databaseFailure(error);
    return { notificationId: data.id };
  }

  notifyHandoff(input: { organizationId: string; conversationId: string; customerId: string; customerName: string; reason: string }) {
    return this.emit({ organizationId: input.organizationId, type: "human_handoff", title: `${input.customerName} needs a human`, body: input.reason, userId: undefined, metadata: { conversationId: input.conversationId, customerId: input.customerId } });
  }

  notifyEmergency(input: { organizationId: string; conversationId: string; customerId: string; customerName: string; message: string }) {
    return this.emit({ organizationId: input.organizationId, type: "emergency", title: `Emergency: ${input.customerName}`, body: input.message.slice(0, 1000), userId: undefined, metadata: { conversationId: input.conversationId, customerId: input.customerId, urgent: true } });
  }
}
