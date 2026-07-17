import "server-only";
import { databaseFailure } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import type { TenantDatabaseContextFactory } from "@/src/conversations/database-context";
import type { AnalyticsRange, BusinessAnalytics, ConversationQuality } from "./analytics-types";

/** Earliest instant for "all time" queries — predates every workspace. */
const ALL_TIME_START = "2020-01-01T00:00:00.000Z";
const RANGE_DAYS: Record<Exclude<AnalyticsRange, "all" | "today">, number> = { "7d": 7, "30d": 30, "90d": 90 };

export function resolveRange(range: AnalyticsRange, now = new Date()): { start: string; end: string } {
  const end = now.toISOString();
  if (range === "all") return { start: ALL_TIME_START, end };
  if (range === "today") {
    const start = new Date(now);
    start.setUTCHours(0, 0, 0, 0);
    return { start: start.toISOString(), end };
  }
  return { start: new Date(now.getTime() - RANGE_DAYS[range] * 86_400_000).toISOString(), end };
}

/**
 * Server-side, tenant-scoped analytics: one aggregation RPC per request, RLS-backed
 * membership check inside the function, aggregates only — raw rows never leave the
 * database, and nothing is duplicated into analytics tables.
 */
export class AnalyticsService {
  constructor(private readonly context: TenantDatabaseContextFactory = repositoryContext) {}

  async getBusinessAnalytics(range: AnalyticsRange): Promise<BusinessAnalytics> {
    const { supabase, organizationId } = await this.context();
    const window = resolveRange(range);
    const { data, error } = await supabase.rpc("get_revenue_analytics", { p_organization_id: organizationId, p_start: window.start, p_end: window.end });
    if (error) throw databaseFailure(error);
    const raw = (data && typeof data === "object" && !Array.isArray(data) ? data : {}) as Record<string, unknown>;
    return {
      range,
      start: window.start,
      end: window.end,
      conversations: {
        total: pick(raw, "conversations", "total"),
        aiHandled: pick(raw, "conversations", "ai_handled"),
        humanTakeover: pick(raw, "conversations", "human_takeover"),
        needsAttention: pick(raw, "conversations", "needs_attention"),
      },
      messages: { total: pick(raw, "messages", "total"), aiMessages: pick(raw, "messages", "ai_messages"), humanMessages: pick(raw, "messages", "human_messages") },
      averageResponseSeconds: toNumber(raw.average_response_seconds),
      leads: {
        total: pick(raw, "leads", "total"),
        qualified: pick(raw, "leads", "qualified"),
        booked: pick(raw, "leads", "booked"),
        converted: pick(raw, "leads", "converted"),
        bySource: toNumberMap(section(raw, "leads").by_source),
      },
      appointments: {
        total: pick(raw, "appointments", "total"),
        byAva: pick(raw, "appointments", "by_ava"),
        completed: pick(raw, "appointments", "completed"),
        cancelled: pick(raw, "appointments", "cancelled"),
        upcoming: pick(raw, "appointments", "upcoming"),
      },
      revenue: {
        estimatedTotal: pick(raw, "revenue", "estimated_total"),
        byAva: pick(raw, "revenue", "by_ava"),
        completedTotal: pick(raw, "revenue", "completed_total"),
        unpricedAppointments: pick(raw, "revenue", "unpriced_appointments"),
        byService: toNumberMap(section(raw, "revenue").by_service),
        bySource: toNumberMap(section(raw, "revenue").by_source),
      },
      widget: { visitors: pick(raw, "widget", "visitors"), chatsStarted: pick(raw, "widget", "chats_started") },
      events: toNumberMap(raw.events),
    };
  }

  /** Conversation quality metrics (Part 5): resolution, takeover, length, booking conversion. */
  async getConversationQuality(range: AnalyticsRange): Promise<ConversationQuality> {
    const { supabase, organizationId } = await this.context();
    const window = resolveRange(range);
    const { data, error } = await supabase.rpc("get_conversation_quality", { p_organization_id: organizationId, p_start: window.start, p_end: window.end });
    if (error) throw databaseFailure(error);
    const raw = (data && typeof data === "object" && !Array.isArray(data) ? data : {}) as Record<string, unknown>;
    return {
      range,
      totalConversations: toNumber(raw.total_conversations),
      aiResolutionRate: toNullableNumber(raw.ai_resolution_rate),
      humanTakeoverRate: toNullableNumber(raw.human_takeover_rate),
      averageMessagesPerConversation: toNumber(raw.average_messages_per_conversation),
      bookingConversionRate: toNullableNumber(raw.booking_conversion_rate),
    };
  }
}

const toNullableNumber = (value: unknown): number | null => { if (value === null || value === undefined) return null; const parsed = Number(value); return Number.isFinite(parsed) ? parsed : null; };

const section = (raw: Record<string, unknown>, key: string): Record<string, unknown> => {
  const value = raw[key];
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
};
const pick = (raw: Record<string, unknown>, key: string, field: string): number => toNumber(section(raw, key)[field]);
const toNumber = (value: unknown): number => { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; };
const toNumberMap = (value: unknown): Record<string, number> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, entry]) => [key, toNumber(entry)]).filter(([, total]) => Number(total) > 0));
};
