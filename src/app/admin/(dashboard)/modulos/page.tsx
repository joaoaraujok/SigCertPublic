import React from "react";
import { ModulesClient } from "@/components/admin/ModulesClient";
import { listModulesSummary } from "@/lib/modules-data";

export const dynamic = "force-dynamic";

export default async function AdminModulesPage() {
  const { modules } = await listModulesSummary();
  return <ModulesClient initialModules={modules} />;
}
