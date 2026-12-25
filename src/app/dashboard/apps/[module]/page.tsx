import { notFound } from "next/navigation";
import { ModuleWorkbench } from "@/components/nexus/module-workbench";
import { getNexusModule } from "@/lib/nexus/modules";

type ModulePageProps = { params: Promise<{ module: string }> };

export default async function ModulePage({ params }: ModulePageProps) {
  const { module } = await params;
  if (!getNexusModule(module)) notFound();
  return <ModuleWorkbench moduleId={module} />;
}
