import { createHmac, timingSafeEqual } from "node:crypto";

export const SIGNATURE_HEADER = "x-orlis-signature";
export const TIMESTAMP_HEADER = "x-orlis-timestamp";
export const DELIVERY_HEADER = "x-orlis-delivery-id";

/**
 * Firma HMAC-SHA256 sobre `${timestamp}.${body}` (el timestamp va firmado para
 * que no se pueda reutilizar una firma con otra fecha). Formato: `sha256=<hex>`.
 */
export function signPayload(secret: string, timestamp: string, body: string): string {
  return `sha256=${createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex")}`;
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: "missing-headers" | "bad-timestamp" | "expired" | "bad-signature" };

export function verifySignature(params: {
  secret: string;
  body: string;
  signature: string | null;
  timestamp: string | null;
  toleranceSeconds: number;
  nowSeconds?: number;
}): VerifyResult {
  const { secret, body, signature, timestamp, toleranceSeconds } = params;
  if (!signature || !timestamp) return { ok: false, reason: "missing-headers" };
  if (!/^\d{1,12}$/.test(timestamp)) return { ok: false, reason: "bad-timestamp" };
  const now = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(timestamp)) > toleranceSeconds) return { ok: false, reason: "expired" };

  const expected = Buffer.from(signPayload(secret, timestamp, body));
  const received = Buffer.from(signature.trim());
  // timingSafeEqual exige mismo largo; comparar largos no filtra el secreto.
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return { ok: false, reason: "bad-signature" };
  }
  return { ok: true };
}
