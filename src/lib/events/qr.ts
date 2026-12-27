import { createHmac, timingSafeEqual } from "crypto";

function secret() {
  const value = process.env.PASS_QR_SECRET || process.env.SECRETS_ENCRYPTION_KEY || process.env.TURSO_AUTH_TOKEN;
  if (!value || value.length < 24) throw new Error("Configure PASS_QR_SECRET (at least 24 characters) or a stable server encryption secret.");
  return value;
}

function signature(token: string, action: "entry" | "exit", slot: number) {
  return createHmac("sha256", secret()).update(`${token}.${action}.${slot}`).digest("base64url");
}

/** Short-lived QR credential bound to a single gate action. */
export function createLivePassQr(token: string, action: "entry" | "exit", nowMs = Date.now()) {
  const slot = Math.floor(nowMs / 30_000);
  return `NEXUS1|${token}|${action}|${slot}|${signature(token, action, slot)}`;
}

export function readLivePassQr(payload: string, nowMs = Date.now()): { token: string; action: "entry" | "exit" } | null {
  const parts = payload.trim().split("|");
  if (parts.length !== 5 || parts[0] !== "NEXUS1") return null;
  const [, token, action, slotText, suppliedSignature] = parts;
  if (!/^[A-Za-z0-9_-]{32,80}$/.test(token) || (action !== "entry" && action !== "exit") ||
      !/^\d{1,12}$/.test(slotText) || !/^[A-Za-z0-9_-]{40,50}$/.test(suppliedSignature)) return null;
  const slot = Number(slotText);
  const nowSlot = Math.floor(nowMs / 30_000);
  // Allow a small clock/network tolerance, but never accept future QR slots.
  if (!Number.isSafeInteger(slot) || slot > nowSlot || nowMs - slot * 30_000 > 45_000) return null;
  const expected = Buffer.from(signature(token, action, slot));
  const supplied = Buffer.from(suppliedSignature);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
  return { token, action };
}
