"use server";
import { z } from "zod";
import { validationFailed } from "@/lib/errors";
import { AnalyticsService } from "@/src/analytics/analytics-service";
import type { BusinessAnalytics } from "@/src/analytics/analytics-types";

const rangeSchema = z.enum(["today", "7d", "30d", "90d", "all"]);

/** Tenant-scoped analytics for the Analytics page time filters. Aggregation happens server-side. */
export async function getAnalyticsAction(range: unknown): Promise<BusinessAnalytics> {
  const parsed = rangeSchema.safeParse(range);
  if (!parsed.success) throw validationFailed("Unknown analytics range.");
  return new AnalyticsService().getBusinessAnalytics(parsed.data);
}
