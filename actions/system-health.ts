"use server";
import { HealthService, type SystemHealth } from "@/src/observability/health-service";
import { UsageLimitService, type UsageSummary } from "@/src/usage/usage-limit-service";
import { AnalyticsService } from "@/src/analytics/analytics-service";
import { repositoryContext } from "@/repositories/context";
import type { ConversationQuality } from "@/src/analytics/analytics-types";

export interface SystemHealthView { health: SystemHealth; usage: UsageSummary; quality: ConversationQuality; }

/** Aggregates the admin System Health dashboard data. Tenant scoped via repositoryContext + RLS-guarded RPCs. */
export async function getSystemHealthAction(): Promise<SystemHealthView> {
  const { organizationId } = await repositoryContext();
  const [health, usage, quality] = await Promise.all([
    new HealthService().getSystemHealth(),
    new UsageLimitService().getUsage(organizationId),
    new AnalyticsService().getConversationQuality("30d"),
  ]);
  return { health, usage, quality };
}
