import { createHash, randomBytes } from "crypto";

const TOKEN_BYTES = 32;

export function generatePassToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

export function hashPassToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function buildPassVerifyUrl(token: string, baseUrl?: string): string {
  const configured = baseUrl ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://nexusai-three-mauve.vercel.app";
  const base = configured.startsWith("http") ? configured : `https://${configured}`;
  return `${base.replace(/\/+$/, "")}/v/${token}`;
}

export function generatePublicId(): string {
  return `nx_${randomBytes(8).toString("hex")}`;
}
