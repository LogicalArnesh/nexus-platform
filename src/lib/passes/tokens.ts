import { createHash, randomBytes } from "crypto";

const TOKEN_BYTES = 32;

export function generatePassToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

export function hashPassToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function buildPassVerifyUrl(token: string, baseUrl?: string): string {
  const base = baseUrl || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return `${base.replace(/\/$/, "")}/v/${token}`;
}

export function generatePublicId(): string {
  return `nx_${randomBytes(8).toString("hex")}`;
}
