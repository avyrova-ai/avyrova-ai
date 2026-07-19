import "server-only";
import { repositoryContext } from "@/repositories/context";
import type { TenantDatabaseContextFactory } from "@/src/conversations/database-context";
import type { Json } from "@/types/database";

/**
 * Analytics event foundation. Events are audit_logs rows with dot-namespaced
 * actions — the same stream the booking engine already writes
 * (appointment.booked_by_ava, revenue.attributed) — so there is no second
 * event store to keep consistent.
 *
 * Emission is best-effort by design: an analytics failure must never break the
 * customer-facing flow that produced the event.
 */
export const ANALYTICS_EVENTS = {
  conversationStarted: "conversation.started",
  leadCreated: "lead.created",
  appointmentBooked: "appointment.booked_by_ava",
  revenueAttributed: "revenue.attributed",
  handoffRequested: "handoff.requested",
  avaError: "ava.error",
  avaResponseCompleted: "ava.response.completed",
  widgetIdentityCaptured: "widget.identity_captured",
  leadQualified: "lead.qualified",
  widgetContactableLeadCreated: "widget.contactable_lead_created",
} as const;

export type AnalyticsEventName =
  (typeof ANALYTICS_EVENTS)[keyof typeof ANALYTICS_EVENTS];

export class AnalyticsEventService {
  constructor(
    private readonly context: TenantDatabaseContextFactory = repositoryContext,
  ) {}

  /** Records an internal Ava error event for the System Health dashboard. Best-effort. */
  async emitError(input: {
    organizationId: string;
    conversationId?: string;
    errorType: string;
    errorCode: string;
    provider?: string;
  }): Promise<boolean> {
    return this.emit({
      organizationId: input.organizationId,
      action: ANALYTICS_EVENTS.avaError,
      entityType: "conversation",
      entityId: input.conversationId,
      metadata: {
        error_type: input.errorType,
        error_code: input.errorCode,
        provider: input.provider ?? "system",
      },
    });
  }

  /** Records an event; swallows failures and reports whether the write landed. */
  async emit(event: {
    organizationId: string;
    action: AnalyticsEventName;
    entityType: string;
    entityId?: string;
    metadata?: Record<string, unknown>;
  }): Promise<boolean> {
    try {
      const { supabase, organizationId } = await this.context();
      if (organizationId !== event.organizationId) return false;
      const { error } = await supabase
        .from("audit_logs")
        .insert({
          organization_id: organizationId,
          action: event.action,
          entity_type: event.entityType,
          entity_id: event.entityId ?? null,
          metadata: (event.metadata ?? {}) as Json,
        });
      return !error;
    } catch {
      return false;
    }
  }
}
