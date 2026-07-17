import "server-only";
import { databaseFailure } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import type { TenantDatabaseContextFactory } from "@/src/conversations/database-context";

export interface SystemHealth {
  ai: { requestsToday: number; failuresToday: number; fallbacksToday: number; averageLatencyMs: number; successRate: number | null };
  tools: { successfulCalls: number; failedCalls: number; byTool: Record<string, number> };
  errorsToday: Record<string, number>;
  channels: { widget: string; whatsapp: string };
  lastSuccessfulEvent: { action: string; at: string } | null;
}

/**
 * Read-only system health for the admin dashboard. One security-definer RPC
 * aggregates today's AI throughput, tool outcomes, channel status, and the last
 * event — all from existing tables (ai_usage, audit_logs, widget_settings,
 * integrations). No raw rows leave the database.
 */
export class HealthService {
  constructor(private readonly context: TenantDatabaseContextFactory = repositoryContext) {}

  async getSystemHealth(): Promise<SystemHealth> {
    const { supabase, organizationId } = await this.context();
    const { data, error } = await supabase.rpc("get_system_health", { p_organization_id: organizationId });
    if (error) throw databaseFailure(error);
    const raw = (data && typeof data === "object" && !Array.isArray(data) ? data : {}) as Record<string, unknown>;
    const ai = section(raw, "ai"), tools = section(raw, "tools"), channels = section(raw, "channels");
    const last = raw.last_successful_event;
    return {
      ai: { requestsToday: toNumber(ai.requests_today), failuresToday: toNumber(ai.failures_today), fallbacksToday: toNumber(ai.fallbacks_today), averageLatencyMs: toNumber(ai.average_latency_ms), successRate: toNullableNumber(ai.success_rate) },
      tools: { successfulCalls: toNumber(tools.successful_calls), failedCalls: toNumber(tools.failed_calls), byTool: toNumberMap(tools.by_tool) },
      errorsToday: toNumberMap(raw.errors_today),
      channels: { widget: toStringOr(channels.widget, "unknown"), whatsapp: toStringOr(channels.whatsapp, "not_connected") },
      lastSuccessfulEvent: last && typeof last === "object" && !Array.isArray(last) ? { action: String((last as Record<string, unknown>).action ?? ""), at: String((last as Record<string, unknown>).at ?? "") } : null,
    };
  }
}

const section = (raw: Record<string, unknown>, key: string): Record<string, unknown> => { const value = raw[key]; return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}; };
const toNumber = (value: unknown): number => { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; };
const toNullableNumber = (value: unknown): number | null => { if (value === null || value === undefined) return null; const parsed = Number(value); return Number.isFinite(parsed) ? parsed : null; };
const toStringOr = (value: unknown, fallback: string): string => typeof value === "string" && value ? value : fallback;
const toNumberMap = (value: unknown): Record<string, number> => { if (!value || typeof value !== "object" || Array.isArray(value)) return {}; return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, entry]) => [key, toNumber(entry)])); };
