/**
 * Platform-wide administrator identity.
 *
 * Global privileges are tied to this verified account email, not to a client-
 * supplied role, display name, invite role, or an arbitrary "enterprise" plan.
 */
export const PLATFORM_ADMIN_EMAIL = "meet.arnesh@gmail.com";
export const PLATFORM_ADMIN_NAME = "Arnesh Barik";

export function isPlatformAdmin(value: { email?: string | null } | null | undefined): boolean {
  return String(value?.email || "").trim().toLowerCase() === PLATFORM_ADMIN_EMAIL;
}
