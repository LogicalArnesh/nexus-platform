import { requirePlatformAdmin } from "@/lib/auth/require-user";

export default async function DemoAdminEventsLayout({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin();
  return children;
}
