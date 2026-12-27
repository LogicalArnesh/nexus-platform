import { redirect } from "next/navigation";

export default function LegacyWorkspaceRedirect() {
  redirect("/workspace/admin/events/new");
}
