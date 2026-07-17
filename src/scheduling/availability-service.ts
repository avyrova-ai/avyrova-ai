import "server-only";
import { databaseFailure, forbidden, notFound } from "@/lib/errors";
import { repositoryContext } from "@/repositories/context";
import { formatSlotLabel, utcInstant, zonedDatePlusDays, zonedParts } from "./timezone";
import { parseDatePreference } from "./date-preference";
import type { TenantDatabaseContextFactory } from "@/src/conversations/database-context";
import type { Database } from "@/types/database";

export interface AvailabilitySlot { startsAt: string; endsAt: string; label: string; }
export interface AvailabilityResult {
  service: { id: string; name: string; durationMinutes: number; price: number };
  timezone: string;
  slots: AvailabilitySlot[];
}
export interface SlotQuery { organizationId: string; serviceName: string; startOffsetDays?: number; days?: number; limit?: number; now?: Date; }
export interface DatePreferenceQuery { organizationId: string; serviceName: string; datePreference: string; limit?: number; now?: Date; }

type ServiceRow = Database["public"]["Tables"]["services"]["Row"];

const SLOT_GRID_MINUTES = 30;
const MINIMUM_LEAD_MINUTES = 60;
const MAX_WINDOW_DAYS = 14;
/**
 * The scheduling core. Every offered or booked slot flows through here, so the
 * four safety rules live in exactly one place:
 *  1. slots exist only inside business availability windows,
 *  2. slots respect the service duration,
 *  3. slots never overlap pending/confirmed appointments (no double booking),
 *  4. slots never overlap blocked times.
 */
export class AvailabilityService {
  constructor(private readonly context: TenantDatabaseContextFactory = repositoryContext) {}

  async getAvailableSlots(query: SlotQuery): Promise<AvailabilityResult> {
    const { organizationId } = await this.context();
    if (organizationId !== query.organizationId) throw forbidden();
    const now = query.now ?? new Date();
    const startOffset = Math.max(0, query.startOffsetDays ?? 0);
    const days = Math.min(Math.max(1, query.days ?? 7), MAX_WINDOW_DAYS);
    const limit = Math.min(Math.max(1, query.limit ?? 6), 20);

    const service = await this.resolveService(query.serviceName);
    const timezone = await this.timezone();
    const windows = await this.availabilityWindows();

    const rangeStart = utcInstant(zonedDatePlusDays(now, startOffset, timezone), "00:00", timezone);
    const rangeEnd = utcInstant(zonedDatePlusDays(now, startOffset + days, timezone), "00:00", timezone);
    const busy = await this.busyIntervals(rangeStart, rangeEnd);

    const minimumStart = now.getTime() + MINIMUM_LEAD_MINUTES * 60_000;
    const durationMs = service.duration_minutes * 60_000;
    const slots: AvailabilitySlot[] = [];
    for (let dayOffset = startOffset; dayOffset < startOffset + days && slots.length < limit; dayOffset++) {
      const date = zonedDatePlusDays(now, dayOffset, timezone);
      for (const window of windows.filter(candidate => candidate.day_of_week === date.weekday)) {
        const windowStart = utcInstant(date, window.start_time.slice(0, 5), timezone).getTime();
        const windowEnd = utcInstant(date, window.end_time.slice(0, 5), timezone).getTime();
        for (let start = windowStart; start + durationMs <= windowEnd && slots.length < limit; start += SLOT_GRID_MINUTES * 60_000) {
          if (start < minimumStart) continue;
          const end = start + durationMs;
          if (busy.some(interval => start < interval.end && end > interval.start)) continue;
          slots.push({ startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString(), label: formatSlotLabel(new Date(start), timezone) });
        }
      }
    }
    return { service: { id: service.id, name: service.name, durationMinutes: service.duration_minutes, price: Number(service.starting_price) }, timezone, slots };
  }

  async getAvailableSlotsForPreference(query: DatePreferenceQuery): Promise<AvailabilityResult> {
    const { organizationId } = await this.context();
    if (organizationId !== query.organizationId) throw forbidden();
    const timezone = await this.timezone();
    const range = parseDatePreference(query.datePreference, query.now ?? new Date(), timezone);
    return this.getAvailableSlots({ organizationId: query.organizationId, serviceName: query.serviceName, startOffsetDays: range.startOffsetDays, days: range.days, limit: query.limit, now: query.now });
  }

  /**
   * Booking-time revalidation: the requested instant must be producible by the
   * same rules that offered it (fresh conflict check included).
   */
  async isSlotAvailable(input: { organizationId: string; serviceName: string; startsAt: string; now?: Date }): Promise<{ available: boolean; service?: AvailabilityResult["service"]; endsAt?: string; label?: string; timezone?: string }> {
    const requested = new Date(input.startsAt);
    if (Number.isNaN(requested.getTime())) return { available: false };
    const now = input.now ?? new Date();
    const timezone = await this.timezone();
    const requestedDate = zonedParts(requested, timezone);
    const offsetDays = Array.from({ length: 61 }, (_, offset) => offset).find(offset => {
      const date = zonedDatePlusDays(now, offset, timezone);
      return date.year === requestedDate.year && date.month === requestedDate.month && date.day === requestedDate.day;
    });
    if (offsetDays === undefined) return { available: false };
    const result = await this.getAvailableSlots({ organizationId: input.organizationId, serviceName: input.serviceName, startOffsetDays: offsetDays, days: 1, limit: 20, now });
    const match = result.slots.find(slot => slot.startsAt === requested.toISOString());
    if (!match) return { available: false, service: result.service, timezone: result.timezone };
    return { available: true, service: result.service, endsAt: match.endsAt, label: match.label, timezone: result.timezone };
  }

  private async resolveService(serviceName: string): Promise<ServiceRow> {
    const { supabase, organizationId } = await this.context();
    const { data: exact, error } = await supabase.from("services").select("*").eq("organization_id", organizationId).eq("active", true).eq("booking_enabled", true).ilike("name", serviceName.trim()).maybeSingle();
    if (error) throw databaseFailure(error);
    if (exact) return exact;
    const { data: partial, error: partialError } = await supabase.from("services").select("*").eq("organization_id", organizationId).eq("active", true).eq("booking_enabled", true).ilike("name", `%${serviceName.trim()}%`).order("name").limit(1).maybeSingle();
    if (partialError) throw databaseFailure(partialError);
    if (!partial) throw notFound("Bookable service");
    return partial;
  }

  private async timezone(): Promise<string> {
    const { supabase, organizationId } = await this.context();
    const { data, error } = await supabase.from("organizations").select("timezone").eq("id", organizationId).maybeSingle();
    if (error) throw databaseFailure(error);
    return data?.timezone || "UTC";
  }

  /** Configured weekly windows. No rows means closed; availability is never invented. */
  private async availabilityWindows(): Promise<Array<{ day_of_week: number; start_time: string; end_time: string }>> {
    const { supabase, organizationId } = await this.context();
    const { data, error } = await supabase.from("business_availability").select("day_of_week,start_time,end_time").eq("organization_id", organizationId).order("day_of_week").order("start_time");
    if (error) throw databaseFailure(error);
    return data ?? [];
  }

  /** Pending/confirmed appointments plus blocked times overlapping the range. */
  private async busyIntervals(rangeStart: Date, rangeEnd: Date): Promise<Array<{ start: number; end: number }>> {
    const { supabase, organizationId } = await this.context();
    const [appointments, blocked] = await Promise.all([
      supabase.from("appointments").select("starts_at,ends_at").eq("organization_id", organizationId).in("status", ["pending", "confirmed"]).lt("starts_at", rangeEnd.toISOString()).gt("ends_at", rangeStart.toISOString()),
      supabase.from("blocked_times").select("starts_at,ends_at").eq("organization_id", organizationId).lt("starts_at", rangeEnd.toISOString()).gt("ends_at", rangeStart.toISOString()),
    ]);
    const error = appointments.error ?? blocked.error;
    if (error) throw databaseFailure(error);
    return [...(appointments.data ?? []), ...(blocked.data ?? [])].map(interval => ({ start: new Date(interval.starts_at).getTime(), end: new Date(interval.ends_at).getTime() }));
  }
}
