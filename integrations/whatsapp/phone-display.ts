/**
 * Client-safe phone presentation helpers. Deliberately not `server-only`: the
 * integrations UI renders masked numbers, and a full number must never be
 * displayed or logged.
 */

/** Audit fingerprint: last two digits only, enough to correlate a report. */
export const phoneFingerprint = (value: string | undefined | null): string => {
  const digits = (value ?? "").replace(/\D/g, "");
  return digits.length >= 2 ? `••${digits.slice(-2)}` : "••";
};

/** Display mask: keeps the country prefix and last two digits. */
export const maskPhoneNumber = (value: string | undefined | null): string => {
  const raw = (value ?? "").trim();
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 4) return "Not configured";
  const prefix = raw.startsWith("+") ? `+${digits.slice(0, 2)}` : digits.slice(0, 2);
  return `${prefix} •••• ${digits.slice(-2)}`;
};
