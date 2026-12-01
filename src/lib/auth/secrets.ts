import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

function keyMaterial(): Buffer {
  const secret =
    process.env.SECRETS_ENCRYPTION_KEY ||
    process.env.TURSO_AUTH_TOKEN ||
    "nexus-dev-only-change-me";
  return createHash("sha256").update(secret).digest();
}

/** Encrypt plaintext for storage. Format: iv:hex + ciphertext:hex */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyMaterial(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${enc.toString("hex")}`;
}

export function decryptSecret(stored: string): string {
  const [ivHex, tagHex, dataHex] = stored.split(":");
  if (!ivHex || !tagHex || !dataHex) throw new Error("Invalid secret format");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    keyMaterial(),
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}
