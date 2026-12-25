import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

function keyMaterial(): Buffer {
  // Preserve existing key derivation: if SECRETS_ENCRYPTION_KEY is not set,
  // existing installations continue to derive from TURSO_AUTH_TOKEN.
  const secret = process.env.SECRETS_ENCRYPTION_KEY || process.env.TURSO_AUTH_TOKEN ||
    (process.env.NODE_ENV === "production" ? "" : "nexus-dev-only-change-me");
  if (!secret) {
    throw new Error("Configure SECRETS_ENCRYPTION_KEY or TURSO_AUTH_TOKEN before saving provider credentials in production.");
  }
  return createHash("sha256").update(secret).digest();
}

/** AES-256-GCM encrypted value. Format: ivHex:tagHex:ciphertextHex. */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyMaterial(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptSecret(stored: string): string {
  const [ivHex, tagHex, dataHex] = stored.split(":");
  if (!ivHex || !tagHex || !dataHex) throw new Error("Invalid secret format");
  const decipher = createDecipheriv("aes-256-gcm", keyMaterial(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}
