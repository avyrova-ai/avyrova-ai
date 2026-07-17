/**
 * Pure, deterministic identity + qualification helpers shared by the Ava
 * identity tool, the public widget service, and tests. No I/O and no
 * server-only imports so every channel (widget, WhatsApp, dashboard) can reuse
 * the exact same normalization and scoring rules.
 */

/** Trimmed lowercase; empty strings collapse to undefined. */
export function normalizeEmail(email: string | null | undefined): string | undefined {
  const value = email?.trim().toLowerCase();
  return value || undefined;
}

/** Digits only, preserving a single leading "+". Too-short values are discarded. */
export function normalizePhone(phone: string | null | undefined): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/[^0-9]/g, "");
  if (digits.length < 5) return undefined;
  return phone.trim().startsWith("+") ? `+${digits}` : digits;
}

/** Anonymous widget customers are named "Visitor #XXXX" until they identify themselves. */
export const isPlaceholderName = (name: string | null | undefined): boolean => !name || /^Visitor #[0-9A-Z]{1,6}$/i.test(name.trim());

export interface QualificationInput {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  location?: string | null;
  requestedService?: string | null;
  preferredTime?: string | null;
  hasConfirmedAppointment?: boolean;
}

export interface QualificationResult {
  score: number;
  status: "new" | "qualified" | "booked";
  identityComplete: boolean;
  contactable: boolean;
  metadata: {
    identity_complete: boolean;
    contactable: boolean;
    has_name: boolean;
    has_email: boolean;
    has_phone: boolean;
    has_location: boolean;
    requested_service: string | null;
    preferred_time: string | null;
    booking_ready: boolean;
  };
}

/**
 * Deterministic qualification model — no model output is ever trusted here.
 * new    → anonymous or low information
 * qualified → identified + contactable + a concrete service interest
 * booked → a confirmed appointment exists
 */
export function evaluateLeadQualification(input: QualificationInput): QualificationResult {
  const hasName = !isPlaceholderName(input.name);
  const hasEmail = Boolean(normalizeEmail(input.email));
  const hasPhone = Boolean(normalizePhone(input.phone));
  const contactable = hasEmail || hasPhone;
  const hasService = Boolean(input.requestedService?.trim());
  const hasLocation = Boolean(input.location?.trim());
  const hasTime = Boolean(input.preferredTime?.trim());
  const identityComplete = hasName && contactable;
  const score = Math.min(100,
    (hasName ? 20 : 0) + (hasPhone ? 20 : 0) + (hasEmail ? 15 : 0) + (hasService ? 25 : 0) + (hasLocation ? 10 : 0) + (hasTime ? 5 : 0) + (input.hasConfirmedAppointment ? 5 : 0));
  const status = input.hasConfirmedAppointment ? "booked" : identityComplete && hasService ? "qualified" : "new";
  return {
    score,
    status,
    identityComplete,
    contactable,
    metadata: {
      identity_complete: identityComplete,
      contactable,
      has_name: hasName,
      has_email: hasEmail,
      has_phone: hasPhone,
      has_location: hasLocation,
      requested_service: input.requestedService?.trim() || null,
      preferred_time: input.preferredTime?.trim() || null,
      booking_ready: Boolean(input.hasConfirmedAppointment),
    },
  };
}

/** Pipeline order used to guarantee identity capture never downgrades a lead. */
const LEAD_STAGE_ORDER = ["new", "contacted", "qualified", "booked", "converted"] as const;
export function isLeadStatusUpgrade(current: string, next: string): boolean {
  const currentIndex = LEAD_STAGE_ORDER.indexOf(current as (typeof LEAD_STAGE_ORDER)[number]);
  const nextIndex = LEAD_STAGE_ORDER.indexOf(next as (typeof LEAD_STAGE_ORDER)[number]);
  if (current === "lost" || currentIndex === -1 || nextIndex === -1) return false;
  return nextIndex > currentIndex;
}

export const IDENTITY_FIELDS = ["name", "email", "phone", "location", "requestedService", "preferredTime"] as const;
export type IdentityField = (typeof IDENTITY_FIELDS)[number];

/** Which identity fields are already on record — the prompt uses this to avoid re-asking. */
export function describeKnownIdentity(customer: { full_name?: string | null; email?: string | null; phone?: string | null; location?: string | null }): { known: IdentityField[]; missing: IdentityField[] } {
  const known: IdentityField[] = [];
  if (!isPlaceholderName(customer.full_name)) known.push("name");
  if (normalizeEmail(customer.email)) known.push("email");
  if (normalizePhone(customer.phone)) known.push("phone");
  if (customer.location?.trim()) known.push("location");
  const core: IdentityField[] = ["name", "email", "phone", "location"];
  return { known, missing: core.filter(field => !known.includes(field)) };
}
