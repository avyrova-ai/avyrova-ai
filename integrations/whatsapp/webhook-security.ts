import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export const MAX_WEBHOOK_BODY_BYTES = 1_000_000;

export function verifyWhatsAppWebhookSignature(body: string, signature: string | null, secret: string): boolean {
  if (!signature?.startsWith("sha256=") || !secret) return false;
  const supplied = signature.slice(7);
  if (!/^[a-f0-9]{64}$/i.test(supplied)) return false;
  const expected = createHmac("sha256", secret).update(body, "utf8").digest("hex");
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(supplied, "hex"));
}
