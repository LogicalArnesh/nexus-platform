import { requirePlatformAdmin } from "@/lib/auth/require-user";

export default async function DemoAdminCommunicationsLayout({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin();
  return children;
}
