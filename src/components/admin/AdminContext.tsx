"use client";

import React, { createContext, useContext } from "react";
import type { AdminRole } from "@/lib/session";

export interface AdminContextValue {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  isSuperAdmin: boolean;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminSessionProvider({
  value,
  children,
}: {
  value: AdminContextValue;
  children: React.ReactNode;
}) {
  return (
    <AdminContext.Provider value={value}>{children}</AdminContext.Provider>
  );
}

export function useAdminSession(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) {
    throw new Error(
      "useAdminSession deve ser usado dentro de AdminSessionProvider.",
    );
  }
  return ctx;
}
