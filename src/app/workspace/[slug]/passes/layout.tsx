import { requirePlatformAdmin } from "@/lib/auth/require-user";

export default async function AdminPassesLayout({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin();
  return children;
}
