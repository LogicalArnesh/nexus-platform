import { requirePlatformAdmin } from "@/lib/auth/require-user";

export default async function DemoAdminTeamLayout({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin();
  return children;
}
