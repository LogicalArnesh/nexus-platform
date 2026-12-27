/**
 * Platform-wide administrator identity.
 * The configured administrator email is the only source of global privileges.
 * Client-supplied role values and Enterprise plan fields are never sufficient.
 */
export const PLATFORM_ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || "meet.arnesh@gmail.com").trim().toLowerCase();
export const PLATFORM_ADMIN_NAME = "Arnesh Barik";

export function isPlatformAdmin(value: { email?: string | null } | null | undefined): boolean {
  return String(value?.email || "").trim().toLowerCase() === PLATFORM_ADMIN_EMAIL;
}
