"use server";
import { databaseFailure } from "@/lib/errors";
import type { SystemHealth } from "@/src/observability/health-service";
import type { UsageSummary } from "@/src/usage/usage-limit-service";
import { repositoryContext } from "@/repositories/context";
import type { ConversationQuality } from "@/src/analytics/analytics-types";

export interface WhatsAppHealth {
  status: string; transport: string; webhookVerified: boolean; phoneNumberIdConfigured: boolean;
  receivedToday: number; sentToday: number; deliveryFailuresToday: number;
  lastInboundAt: string | null; lastOutboundAt: string | null; lastSyncedAt: string | null;
  errorCategories: Record<string, number>;
}
export interface SystemHealthView { health: SystemHealth; usage: UsageSummary; quality: ConversationQuality; whatsapp: WhatsAppHealth; }

/** One bounded database round-trip; no raw operational rows enter the Worker. */
export async function getSystemHealthAction(): Promise<SystemHealthView> {
  const { supabase, organizationId } = await repositoryContext();
  const now = new Date();
  const usageStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const usageEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const qualityStart = new Date(now.getTime() - 30 * 86_400_000);
  // Two bounded aggregate RPCs in parallel; neither returns raw operational rows.
  const [dashboard, whatsapp] = await Promise.all([
    supabase.rpc("get_system_health_dashboard", {
      p_organization_id: organizationId,
      p_usage_start: usageStart.toISOString(),
      p_usage_end: usageEnd.toISOString(),
      p_quality_start: qualityStart.toISOString(),
      p_quality_end: now.toISOString(),
    }).abortSignal(AbortSignal.timeout(8_000)),
    supabase.rpc("get_whatsapp_health", { p_organization_id: organizationId })
      .abortSignal(AbortSignal.timeout(8_000)),
  ]);
  if (dashboard.error) throw databaseFailure(dashboard.error);
  // WhatsApp health is supplementary: a failure here must not blank the dashboard.
  return { ...parseDashboard(dashboard.data), whatsapp: parseWhatsAppHealth(whatsapp.error ? null : whatsapp.data) };
}

function parseWhatsAppHealth(data: unknown): WhatsAppHealth {
  const root = object(data);
  return {
    status: text(root.status, "not_connected"),
    transport: text(root.transport, "none"),
    webhookVerified: root.webhook_verified === true,
    phoneNumberIdConfigured: root.phone_number_id_configured === true,
    receivedToday: number(root.received_today),
    sentToday: number(root.sent_today),
    deliveryFailuresToday: number(root.delivery_failures_today),
    lastInboundAt: nullableText(root.last_inbound_at),
    lastOutboundAt: nullableText(root.last_outbound_at),
    lastSyncedAt: nullableText(root.last_synced_at),
    errorCategories: numberMap(root.error_categories),
  };
}

function parseDashboard(data: unknown): Omit<SystemHealthView, "whatsapp"> {
  const root = object(data), health = object(root.health), ai = object(health.ai), tools = object(health.tools);
  const usage = object(root.usage), quality = object(root.quality), channels = object(health.channels);
  const last = objectOrNull(health.last_successful_event);
  return {
    health: {
      ai: { requestsToday: number(ai.requests_today), failuresToday: number(ai.failures_today), fallbacksToday: number(ai.fallbacks_today), averageLatencyMs: number(ai.average_latency_ms), successRate: nullableNumber(ai.success_rate) },
      tools: { successfulCalls: number(tools.successful_calls), failedCalls: number(tools.failed_calls), byTool: numberMap(tools.by_tool) },
      errorsToday: numberMap(health.errors_today),
      channels: { widget: text(channels.widget, "unknown"), whatsapp: text(channels.whatsapp, "not_connected") },
      lastSuccessfulEvent: last ? { action: text(last.action, ""), at: text(last.at, "") } : null,
    },
    usage: { periodStart: text(usage.period_start, ""), periodEnd: text(usage.period_end, ""), aiMessages: number(usage.ai_messages), conversations: number(usage.conversations), appointments: number(usage.appointments), widgetVisitors: number(usage.widget_visitors) },
    quality: { range: "30d", totalConversations: number(quality.total_conversations), aiResolutionRate: nullableNumber(quality.ai_resolution_rate), humanTakeoverRate: nullableNumber(quality.human_takeover_rate), averageMessagesPerConversation: number(quality.average_messages_per_conversation), bookingConversionRate: nullableNumber(quality.booking_conversion_rate) },
  };
}

const object = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const objectOrNull = (value: unknown): Record<string, unknown> | null => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
const number = (value: unknown): number => { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; };
const nullableNumber = (value: unknown): number | null => value === null || value === undefined ? null : number(value);
const text = (value: unknown, fallback: string): string => typeof value === "string" ? value : fallback;
const nullableText = (value: unknown): string | null => typeof value === "string" && value ? value : null;
const numberMap = (value: unknown): Record<string, number> => Object.fromEntries(Object.entries(object(value)).slice(0, 20).map(([key, total]) => [key, number(total)]));
