import "server-only";
import { databaseFailure, forbidden } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import type { TenantDatabaseContextFactory } from "@/src/conversations/database-context";

export type UsageFeature = "ai_messages" | "conversations" | "appointments" | "widget_visitors";

export interface UsageSummary {
  periodStart: string;
  periodEnd: string;
  aiMessages: number;
  conversations: number;
  appointments: number;
  widgetVisitors: number;
}

export interface LimitCheck {
  feature: UsageFeature;
  used: number;
  limit: number | null; // null = unlimited / no plan limit configured
  remaining: number | null;
  withinLimit: boolean;
}

/**
 * SaaS usage foundation. Reports per-organization consumption and evaluates soft
 * limits, but DOES NOT enforce anything yet — every checkLimit call returns
 * `withinLimit: true` when no plan limit is configured. Plan-based enforcement
 * plugs in later by supplying real limits (e.g. from subscriptions).
 *
 * Reads aggregate through the get_usage_summary RPC (server-side, RLS-guarded).
 */
export class UsageLimitService {
  constructor(private readonly context: TenantDatabaseContextFactory = repositoryContext) {}

  async getUsage(organizationId: string, period?: { start: string; end: string }): Promise<UsageSummary> {
    const { supabase, organizationId: activeOrganizationId } = await this.context();
    if (activeOrganizationId !== organizationId) throw forbidden();
    const window = period ?? currentBillingWindow();
    const { data, error } = await supabase.rpc("get_usage_summary", { p_organization_id: organizationId, p_start: window.start, p_end: window.end });
    if (error) throw databaseFailure(error);
    const raw = (data && typeof data === "object" && !Array.isArray(data) ? data : {}) as Record<string, unknown>;
    return {
      periodStart: window.start,
      periodEnd: window.end,
      aiMessages: toNumber(raw.ai_messages),
      conversations: toNumber(raw.conversations),
      appointments: toNumber(raw.appointments),
      widgetVisitors: toNumber(raw.widget_visitors),
    };
  }

  /**
   * Evaluates a feature against its plan limit. `planLimits` is optional and
   * defaults to none, so this is non-enforcing until real plans are wired in.
   */
  async checkLimit(organizationId: string, feature: UsageFeature, planLimits: Partial<Record<UsageFeature, number>> = {}): Promise<LimitCheck> {
    const usage = await this.getUsage(organizationId);
    const used = feature === "ai_messages" ? usage.aiMessages : feature === "conversations" ? usage.conversations : feature === "appointments" ? usage.appointments : usage.widgetVisitors;
    const limit = planLimits[feature] ?? null;
    if (limit === null) return { feature, used, limit: null, remaining: null, withinLimit: true };
    return { feature, used, limit, remaining: Math.max(0, limit - used), withinLimit: used < limit };
  }
}

/** Calendar-month window in UTC — the default period until subscription cycles drive it. */
function currentBillingWindow(now = new Date()): { start: string; end: string } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
  return { start, end };
}

const toNumber = (value: unknown): number => { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; };
