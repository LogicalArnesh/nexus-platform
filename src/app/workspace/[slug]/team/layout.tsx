import { requirePlatformAdmin } from "@/lib/auth/require-user";

export default async function AdminTeamLayout({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin();
  return children;
}
