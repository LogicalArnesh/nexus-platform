import { requireAuthenticatedUser } from "@/lib/auth/require-user";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  await requireAuthenticatedUser();
  return children;
}
