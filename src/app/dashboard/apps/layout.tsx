import { requireAuthenticatedUser } from "@/lib/auth/require-user";

export default async function AppsLayout({ children }: { children: React.ReactNode }) {
  await requireAuthenticatedUser();
  return children;
}
