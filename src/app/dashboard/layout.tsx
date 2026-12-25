import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-[#06100f]">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="flex-1 overflow-auto bg-[radial-gradient(ellipse_70%_35%_at_80%_0%,rgba(34,211,238,.045),transparent),radial-gradient(ellipse_55%_35%_at_10%_0%,rgba(52,211,153,.055),transparent)] p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
