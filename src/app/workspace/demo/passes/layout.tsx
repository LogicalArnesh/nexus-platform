import { requirePlatformAdmin } from "@/lib/auth/require-user";

export default async function DemoAdminPassesLayout({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin();
  return children;
}
