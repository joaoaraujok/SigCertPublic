"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  BookOpen,
  ExternalLink,
  FileBadge2,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { AdminSessionProvider } from "@/components/admin/AdminContext";
import type { AdminRole } from "@/lib/session";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  superAdminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/admin/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
  },
  {
    href: "/admin/modulos",
    label: "Módulos",
    icon: BookOpen,
  },
  {
    href: "/admin/pessoas",
    label: "Pessoas",
    icon: Users,
  },
  {
    href: "/admin/certificados",
    label: "Certificados",
    icon: FileBadge2,
  },
  {
    href: "/admin/relatorio",
    label: "Relatório",
    icon: FileSpreadsheet,
    superAdminOnly: true,
  },
  {
    href: "/admin/administradores",
    label: "Administradores",
    icon: UserCog,
    superAdminOnly: true,
  },
];

export function AdminShell({
  adminId,
  adminName,
  adminEmail,
  adminRole,
  children,
}: {
  adminId: string;
  adminName: string;
  adminEmail: string;
  adminRole: AdminRole;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isSuperAdmin = adminRole === "SUPERADMIN";
  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.superAdminOnly || isSuperAdmin,
  );

  const currentSectionTitle = (() => {
    if (pathname.endsWith("/certificado")) return "Editor de Certificado";
    if (pathname.endsWith("/gerar")) return "Geração em Lote";
    if (pathname.startsWith("/admin/modulos/")) return "Detalhes do Módulo";
    const matched = visibleItems.find(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
    );
    return matched?.label ?? "SigCert Admin";
  })();

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  async function handleLogout() {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  const navContent = (
    <div className="flex min-h-full flex-col justify-between bg-brand-900 text-slate-100">
      <div>
        <div className="flex items-center justify-between px-4 sm:px-5 h-16 border-b border-white/10">
          <Link href="/admin/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500 text-white">
              <Award className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-white">
              SigCert
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden h-10 w-10 inline-flex items-center justify-center rounded-md text-slate-300 hover:bg-white/10"
            aria-label="Fechar menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="p-3 space-y-1" aria-label="Navegação administrativa">
          {visibleItems.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-3 lg:py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-brand-500 text-white"
                    : "text-slate-200 hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="px-3 pt-4 mt-4 border-t border-white/10">
          <Link
            href="/"
            target="_blank"
            className="flex items-center justify-between rounded-lg px-3 py-2.5 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            <span>Abrir Portal Público</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      <div className="border-t border-white/10 p-4 space-y-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-medium text-white">
              {adminName}
            </p>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0",
                isSuperAdmin
                  ? "bg-amber-400/20 text-amber-200 border border-amber-400/40"
                  : "bg-white/15 text-slate-200",
              )}
            >
              {isSuperAdmin && <ShieldCheck className="h-2.5 w-2.5" />}
              {isSuperAdmin ? "Superadmin" : "Admin"}
            </span>
          </div>
          <p className="truncate text-xs text-slate-300">{adminEmail}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2 rounded-lg bg-white/10 px-3 py-2.5 text-xs font-medium text-white hover:bg-white/20 transition-colors"
        >
          <LogOut className="h-4 w-4" />
          Sair do sistema
        </button>
      </div>
    </div>
  );

  return (
    <AdminSessionProvider
      value={{
        id: adminId,
        name: adminName,
        email: adminEmail,
        role: adminRole,
        isSuperAdmin,
      }}
    >
      <div className="min-h-screen flex bg-slate-50">
        <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200">
          <div className="sticky top-0 h-screen overflow-y-auto">{navContent}</div>
        </aside>

        {mobileOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden flex"
            role="dialog"
            aria-modal="true"
            aria-label="Menu administrativo"
          >
            <div className="w-[min(82vw,18rem)] h-full overflow-y-auto shadow-xl">
              {navContent}
            </div>
            <div
              className="flex-1 bg-slate-900/50"
              onClick={() => setMobileOpen(false)}
            />
          </div>
        )}

        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-30 lg:hidden flex items-center justify-between gap-2 min-h-14 px-3 bg-white/95 backdrop-blur border-b border-slate-200">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="h-11 w-11 inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 shrink-0"
              aria-label="Abrir menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="font-semibold text-sm text-slate-900 truncate">
              {currentSectionTitle}
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0",
                isSuperAdmin
                  ? "bg-amber-100 text-amber-800 border border-amber-200"
                  : "bg-slate-100 text-slate-700",
              )}
            >
              {isSuperAdmin ? "Super" : "Admin"}
            </span>
          </header>

          <main className="flex-1 p-3.5 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto min-w-0">
            {children}
          </main>
        </div>
      </div>
    </AdminSessionProvider>
  );
}
