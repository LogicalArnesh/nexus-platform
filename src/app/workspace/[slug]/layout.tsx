import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  await requireAuthenticatedUser();
  return (
    <div className="flex min-h-screen bg-[#070b14]">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar />
        <main className="flex-1 p-4 lg:p-6 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
