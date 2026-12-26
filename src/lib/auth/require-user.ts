import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUserFromSessionToken, type PublicUser } from "@/lib/auth/service";

export async function requireAuthenticatedUser(): Promise<PublicUser> {
  const cookieStore = await cookies();
  const token = cookieStore.get("nexus_session")?.value;
  const user = await getUserFromSessionToken(token);
  if (!user) redirect("/auth/login");
  return user;
}
