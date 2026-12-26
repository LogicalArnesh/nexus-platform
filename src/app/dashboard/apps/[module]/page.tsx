import { notFound } from "next/navigation";
import { ModuleWorkbench } from "@/components/nexus/module-workbench";
import { ForgeWorkbench } from "@/components/nexus/forge-workbench";
import { getNexusModule } from "@/lib/nexus/modules";

type ModulePageProps = { params: Promise<{ module: string }> };

export default async function ModulePage({ params }: ModulePageProps) {
  const { module } = await params;
  if (!getNexusModule(module)) notFound();
  return module === "forge" ? <ForgeWorkbench /> : <ModuleWorkbench moduleId={module} />;
}
