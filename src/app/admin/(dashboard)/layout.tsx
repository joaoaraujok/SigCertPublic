import React from "react";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { getCurrentAdminFromDb } from "@/lib/auth";

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await getCurrentAdminFromDb();
  if (!admin) {
    redirect("/admin/login");
  }

  return (
    <AdminShell
      adminId={admin.id}
      adminName={admin.name}
      adminEmail={admin.email}
      adminRole={admin.role}
    >
      {children}
    </AdminShell>
  );
}
