import { requireAuthenticatedUser } from "@/lib/auth/require-user";

export default async function ScanLayout({ children }: { children: React.ReactNode }) {
  await requireAuthenticatedUser();
  return children;
}
