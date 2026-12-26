import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { ensureSchema, getDb } from "@/lib/db";

export const MAX_TRANSFER_BYTES = 2 * 1024 * 1024 * 1024;
export const MAX_TRANSFER_FILES = 20;
export class TransferError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
const pepper = () => {
  const key = process.env.DROPBOX_SERVER_SECRET || process.env.SECRETS_ENCRYPTION_KEY || process.env.TURSO_AUTH_TOKEN;
  if (!key) throw new Error("Missing DROPBOX_SERVER_SECRET or SECRETS_ENCRYPTION_KEY.");
  return key;
};
export const hashSecret = (purpose: string, value: string, salt = "") =>
  createHmac("sha256", pepper()).update(purpose + ":" + salt + ":" + value).digest("hex");
export function checkSecret(expected: string, purpose: string, value: string, salt = "") {
  if (!expected || !value) return false;
  const a = Buffer.from(hashSecret(purpose, value, salt), "hex"), b = Buffer.from(expected, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
export const randomSecret = (n = 32) => randomBytes(n).toString("base64url");
export const randomCode = () => String(randomInt(0, 100_000_000)).padStart(8, "0");
export const safeFileName = (n: string) => String(n || "file").replace(/[\\/\u0000-\u001f\u007f]/g, "_").replace(/\s+/g, " ").trim().slice(0, 220) || "file";
const id = (p: string) => p + "_" + randomSecret(12);

export async function ensureTransferSchema() {
  await ensureSchema();
  await getDb().batch([
    "CREATE TABLE IF NOT EXISTS dropbox_transfers (id TEXT PRIMARY KEY, status TEXT NOT NULL, upload_hash TEXT NOT NULL, manage_hash TEXT NOT NULL, otp_hash TEXT, otp_salt TEXT, otp_required INTEGER NOT NULL, otp_single_use INTEGER NOT NULL DEFAULT 0, otp_consumed_at TEXT, otp_attempts INTEGER NOT NULL DEFAULT 0, expires_at TEXT NOT NULL, allow_download INTEGER NOT NULL, max_downloads INTEGER, download_count INTEGER NOT NULL DEFAULT 0, total_bytes INTEGER NOT NULL, file_count INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), revoked_at TEXT)",
    "CREATE TABLE IF NOT EXISTS dropbox_files (id TEXT PRIMARY KEY, transfer_id TEXT NOT NULL, pathname TEXT NOT NULL, file_name TEXT NOT NULL, content_type TEXT NOT NULL, size_bytes INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', uploaded_at TEXT)",
    "CREATE TABLE IF NOT EXISTS dropbox_sessions (id TEXT PRIMARY KEY, transfer_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL, revoked_at TEXT)",
    "CREATE TABLE IF NOT EXISTS dropbox_events (id TEXT PRIMARY KEY, transfer_id TEXT NOT NULL, action TEXT NOT NULL, file_id TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))",
    "CREATE TABLE IF NOT EXISTS dropbox_rate_limits (id TEXT PRIMARY KEY, window_started_at TEXT NOT NULL, count INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS idx_dropbox_files_transfer ON dropbox_files(transfer_id)",
    "CREATE INDEX IF NOT EXISTS idx_dropbox_sessions_transfer ON dropbox_sessions(transfer_id)",
  ]);
}
export async function event(transferId: string, action: string, fileId?: string) {
  await getDb().execute({ sql: "INSERT INTO dropbox_events (id,transfer_id,action,file_id) VALUES (?,?,?,?)", args: [id("evt"), transferId, action, fileId || null] });
}

export async function createTransfer(request: Request, input: {
  files: { name: string; size: number; type?: string }[];
  expiryDays?: number; requireCode?: boolean; oneTimeCode?: boolean;
  allowDownload?: boolean; maxDownloads?: number | null;
}) {
  await ensureTransferSchema();
  if (!Array.isArray(input.files) || !input.files.length || input.files.length > MAX_TRANSFER_FILES) throw new TransferError("Choose between 1 and 20 files.");
  const files = input.files.map(f => {
    const size = Number(f.size);
    if (!Number.isSafeInteger(size) || size <= 0) throw new TransferError("Each file must have a valid, non-zero size.");
    return { id: id("file"), name: safeFileName(f.name), size, type: typeof f.type === "string" && f.type.length < 180 ? f.type : "application/octet-stream" };
  });
  const bytes = files.reduce((s, f) => s + f.size, 0);
  if (input.allowDownload === false && files.some(f => !/^(image\/|video\/|audio\/)/i.test(f.type))) throw new TransferError("View-only mode only supports image, audio and video previews.");
  if (bytes > MAX_TRANSFER_BYTES) throw new TransferError("The total transfer limit is 2 GB.");
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  const rateId = hashSecret("dropbox-rate", ip);
  const windowStart = new Date(Math.floor(Date.now() / 3600000) * 3600000).toISOString();
  const db = getDb();
  await db.execute({ sql: "INSERT INTO dropbox_rate_limits (id,window_started_at,count) VALUES (?,?,1) ON CONFLICT(id) DO UPDATE SET count=CASE WHEN window_started_at=excluded.window_started_at THEN count+1 ELSE 1 END,window_started_at=excluded.window_started_at", args: [rateId, windowStart] });
  const rate = await db.execute({ sql: "SELECT count FROM dropbox_rate_limits WHERE id=?", args: [rateId] });
  if (Number(rate.rows[0]?.count || 0) > 8) throw new TransferError("Transfer creation is temporarily rate limited.", 429);
  const transferId = id("share"), uploadSecret = randomSecret(), manageSecret = randomSecret();
  const requireCode = input.requireCode !== false, code = requireCode ? randomCode() : null, salt = requireCode ? randomSecret(12) : null;
  const days = [1, 3, 7].includes(Number(input.expiryDays)) ? Number(input.expiryDays) : 3;
  const expiresAt = new Date(Date.now() + days * 86400000).toISOString();
  const maxDownloads = Number.isInteger(input.maxDownloads) && Number(input.maxDownloads) > 0 ? Math.min(Number(input.maxDownloads), 100) : null;
  await db.execute({ sql: "INSERT INTO dropbox_transfers (id,status,upload_hash,manage_hash,otp_hash,otp_salt,otp_required,otp_single_use,expires_at,allow_download,max_downloads,total_bytes,file_count) VALUES (?,'uploading',?,?,?,?,?,?,?,?,?,?,?)",
    args: [transferId, hashSecret("upload", uploadSecret, transferId), hashSecret("manage", manageSecret, transferId), code && salt ? hashSecret("otp", code, transferId + salt) : null, salt, requireCode ? 1 : 0, input.oneTimeCode ? 1 : 0, expiresAt, input.allowDownload === false ? 0 : 1, maxDownloads, bytes, files.length] });
  await db.batch(files.map(f => ({ sql: "INSERT INTO dropbox_files (id,transfer_id,pathname,file_name,content_type,size_bytes) VALUES (?,?,?,?,?,?)", args: [f.id, transferId, "dropbox/" + transferId + "/" + f.id, f.name, f.type, f.size] })));
  await event(transferId, "transfer_created");
  return { transferId, uploadSecret, manageSecret, code, expiresAt, files: files.map(f => ({ ...f, pathname: "dropbox/" + transferId + "/" + f.id })) };
}
export async function validateUpload(transferId: string, fileId: string, uploadSecret: string, pathname: string) {
  await ensureTransferSchema();
  const db = getDb();
  const t = await db.execute({ sql: "SELECT * FROM dropbox_transfers WHERE id=?", args: [transferId] });
  const transfer = t.rows[0];
  if (!transfer || transfer.status !== "uploading" || transfer.revoked_at || String(transfer.expires_at) <= new Date().toISOString()) throw new TransferError("Transfer is not accepting uploads.", 410);
  if (!checkSecret(String(transfer.upload_hash), "upload", uploadSecret, transferId)) throw new TransferError("Upload authorization failed.", 401);
  const f = await db.execute({ sql: "SELECT * FROM dropbox_files WHERE id=? AND transfer_id=?", args: [fileId, transferId] });
  const file = f.rows[0];
  if (!file || file.status !== "pending" || file.pathname !== pathname) throw new TransferError("File is not part of this transfer.", 403);
  return { transfer, file };
}
export async function finishUpload(transferId: string, fileId: string, pathname: string, size: number, type: string) {
  const db = getDb();
  const f = await db.execute({ sql: "SELECT * FROM dropbox_files WHERE id=? AND transfer_id=?", args: [fileId, transferId] });
  const file = f.rows[0];
  if (!file || file.status !== "pending" || file.pathname !== pathname || Number(file.size_bytes) !== size) throw new TransferError("Uploaded file does not match its reserved file record.", 400);
  const accepted = await db.execute({
    sql: "UPDATE dropbox_files SET status='ready',content_type=?,uploaded_at=datetime('now') WHERE id=? AND transfer_id=? AND status='pending' AND EXISTS (SELECT 1 FROM dropbox_transfers WHERE id=? AND status='uploading' AND revoked_at IS NULL AND expires_at>?)",
    args: [type || file.content_type, fileId, transferId, transferId, new Date().toISOString()],
  });
  if (accepted.rowsAffected !== 1) return false;
  const counts = await db.execute({ sql: "SELECT COUNT(*) AS total,SUM(CASE WHEN status='ready' THEN 1 ELSE 0 END) AS ready FROM dropbox_files WHERE transfer_id=?", args: [transferId] });
  const total = Number(counts.rows[0]?.total || 0), ready = Number(counts.rows[0]?.ready || 0);
  if (total > 0 && total === ready) {
    await db.execute({ sql: "UPDATE dropbox_transfers SET status='ready' WHERE id=? AND status='uploading'", args: [transferId] });
    await event(transferId, "upload_completed");
  }
  return { total, ready };
}

export async function publicTransfer(transferId: string): Promise<(Record<string, unknown> & { files: unknown[] }) | null> {
  await ensureTransferSchema();
  const db = getDb();
  const t = await db.execute({ sql: "SELECT id,status,expires_at,otp_required,allow_download,file_count,total_bytes FROM dropbox_transfers WHERE id=?", args: [transferId] });
  const row = t.rows[0];
  if (!row || row.status !== "ready" || String(row.expires_at) <= new Date().toISOString()) return null;
  const files = await db.execute({ sql: "SELECT id,file_name,content_type,size_bytes FROM dropbox_files WHERE transfer_id=? AND status='ready' ORDER BY file_name", args: [transferId] });
  return { ...(row as unknown as Record<string, unknown>), files: files.rows as unknown[] };
}
export async function verifyTransfer(transferId: string, code?: string) {
  await ensureTransferSchema();
  const db = getDb();
  const t = await db.execute({ sql: "SELECT * FROM dropbox_transfers WHERE id=?", args: [transferId] });
  const row = t.rows[0];
  if (!row || row.status !== "ready" || row.revoked_at) throw new TransferError("This transfer is unavailable.", 404);
  if (String(row.expires_at) <= new Date().toISOString()) throw new TransferError("This transfer has expired.", 410);
  if (Number(row.otp_required) === 1) {
    if (Number(row.otp_attempts) >= 8) throw new TransferError("This transfer is locked after too many attempts.", 429);
    if (Number(row.otp_single_use) === 1 && row.otp_consumed_at) throw new TransferError("This one-time code has already been used.", 410);
    const ok = /^\d{8}$/.test(String(code || "")) && checkSecret(String(row.otp_hash || ""), "otp", String(code), transferId + String(row.otp_salt || ""));
    if (!ok) {
      await db.execute({ sql: "UPDATE dropbox_transfers SET otp_attempts=otp_attempts+1 WHERE id=?", args: [transferId] });
      await event(transferId, "verification_failed");
      throw new TransferError("The access code is incorrect.", 401);
    }
    if (Number(row.otp_single_use) === 1) {
      const used = await db.execute({ sql: "UPDATE dropbox_transfers SET otp_consumed_at=datetime('now') WHERE id=? AND otp_consumed_at IS NULL", args: [transferId] });
      if (used.rowsAffected !== 1) throw new TransferError("The one-time code has already been used.", 410);
    }
  }
  const token = randomSecret();
  const expiresAt = new Date(Math.min(new Date(String(row.expires_at)).getTime(), Date.now() + 86400000)).toISOString();
  await db.execute({ sql: "INSERT INTO dropbox_sessions (id,transfer_id,token_hash,expires_at) VALUES (?,?,?,?)", args: [id("session"), transferId, hashSecret("session", token, transferId), expiresAt] });
  await event(transferId, "verification_succeeded");
  return { token, expiresAt };
}
export async function authorizedTransfer(transferId: string, token?: string) {
  if (!token) return null;
  await ensureTransferSchema();
  const db = getDb();
  const t = await db.execute({ sql: "SELECT * FROM dropbox_transfers WHERE id=?", args: [transferId] });
  const row = t.rows[0];
  if (!row || row.status !== "ready" || row.revoked_at || String(row.expires_at) <= new Date().toISOString()) return null;
  const s = await db.execute({ sql: "SELECT id FROM dropbox_sessions WHERE transfer_id=? AND token_hash=? AND revoked_at IS NULL AND expires_at>? LIMIT 1", args: [transferId, hashSecret("session", token, transferId), new Date().toISOString()] });
  return s.rows.length ? row : null;
}
export async function transferFiles(transferId: string) {
  const r = await getDb().execute({ sql: "SELECT id,file_name,content_type,size_bytes FROM dropbox_files WHERE transfer_id=? AND status='ready' ORDER BY file_name", args: [transferId] });
  return r.rows;
}
export async function findTransferFile(transferId: string, fileId: string) {
  const r = await getDb().execute({ sql: "SELECT * FROM dropbox_files WHERE transfer_id=? AND id=? AND status='ready' LIMIT 1", args: [transferId, fileId] });
  return r.rows[0] || null;
}
export function previewable(type: string) {
  return /^(image\/|audio\/|video\/)/i.test(type) || type === "application/pdf";
}
export async function takeDownload(transferId: string) {
  const r = await getDb().execute({ sql: "UPDATE dropbox_transfers SET download_count=download_count+1 WHERE id=? AND status='ready' AND allow_download=1 AND (max_downloads IS NULL OR download_count<max_downloads)", args: [transferId] });
  return r.rowsAffected === 1;
}
export async function revokeTransfer(transferId: string, manageSecret: string) {
  await ensureTransferSchema();
  const db = getDb();
  const r = await db.execute({ sql: "SELECT manager_hash FROM dropbox_transfers WHERE id=?", args: [transferId] });
  const row = r.rows[0];
  if (!row || !checkSecret(String(row.manager_hash), "manage", manageSecret, transferId)) throw new TransferError("Management code is not correct.", 401);
  await db.execute({ sql: "UPDATE dropbox_transfers SET status='revoked',revoked_at=datetime('now') WHERE id=?", args: [transferId] });
  await db.execute({ sql: "UPDATE dropbox_sessions SET revoked_at=datetime('now') WHERE transfer_id=? AND revoked_at IS NULL", args: [transferId] });
  await event(transferId, "transfer_revoked");
  const files = await db.execute({ sql: "SELECT pathname FROM dropbox_files WHERE transfer_id=?", args: [transferId] });
  return files.rows.map(f => String(f.pathname));
}
export async function recordViewerEvent(transferId: string, action: string, fileId?: string) {
  if (!["viewer_focus_lost", "viewer_page_hidden"].includes(action)) throw new TransferError("Unsupported event.");
  await event(transferId, action, fileId);
}
export async function transferEvents(transferId: string, manageSecret: string) {
  const db = getDb();
  const r = await db.execute({ sql: "SELECT manager_hash FROM dropbox_transfers WHERE id=?", args: [transferId] });
  const row = r.rows[0];
  if (!row || !checkSecret(String(row.manager_hash), "manage", manageSecret, transferId)) throw new TransferError("Management code is not correct.", 401);
  const result = await db.execute({ sql: "SELECT action,file_id,created_at FROM dropbox_events WHERE transfer_id=? ORDER BY created_at DESC LIMIT 60", args: [transferId] });
  return result.rows;
}
export const transferCookie = (id: string) => "nexus_dropbox_" + id;
