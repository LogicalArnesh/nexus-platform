import { requirePlatformAdmin } from "@/lib/auth/require-user";

export default async function AdminControlRoomLayout({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin();
  return children;
}
