import { requireAuthenticatedUser } from "@/lib/auth/require-user";

export default async function UsageLayout({ children }: { children: React.ReactNode }) {
  await requireAuthenticatedUser();
  return children;
}
