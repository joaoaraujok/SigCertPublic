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
  Search,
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
  const [quickSearch, setQuickSearch] = useState("");

  const isSuperAdmin = adminRole === "SUPERADMIN";
  const mainItems = NAV_ITEMS.filter((item) => !item.superAdminOnly);
  const adminOnlyItems = isSuperAdmin
    ? NAV_ITEMS.filter((item) => item.superAdminOnly)
    : [];
  const visibleItems = [...mainItems, ...adminOnlyItems];

  const initials =
    adminName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "AD";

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

  function handleQuickSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const term = quickSearch.trim();
    if (!term) {
      router.push("/admin/certificados");
      return;
    }
    router.push(`/admin/certificados?q=${encodeURIComponent(term)}`);
  }

  function renderNavItem(item: NavItem) {
    const active =
      pathname === item.href || pathname.startsWith(`${item.href}/`);
    const Icon = item.icon;
    return (
      <div key={item.href} className="relative">
        {active && (
          <span
            aria-hidden="true"
            className="absolute left-0 inset-y-0.5 w-1 rounded-r-[4px] bg-[#4880FF]"
          />
        )}
        <Link
          href={item.href}
          onClick={() => setMobileOpen(false)}
          className={cn(
            "mx-4 flex items-center gap-3 rounded-[6px] px-4 py-3 lg:py-2.5 text-sm font-semibold tracking-[0.01em] transition-colors",
            active
              ? "bg-[#4880FF] text-white shadow-[0_4px_12px_rgba(72,128,255,0.28)]"
              : "text-[#202224] hover:bg-[#F5F6FA]",
          )}
        >
          <Icon
            className={cn(
              "h-[18px] w-[18px] shrink-0",
              active ? "text-white" : "text-[#202224]/75",
            )}
          />
          <span>{item.label}</span>
        </Link>
      </div>
    );
  }

  const navContent = (
    <div className="flex min-h-full flex-col justify-between bg-white text-[#202224]">
      <div>
        <div className="flex items-center justify-between px-6 h-[70px] border-b border-[#E8E8E8]">
          <Link
            href="/admin/dashboard"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#4880FF]/12 text-[#4880FF]">
              <Award className="h-[18px] w-[18px]" />
            </div>
            <span className="text-[22px] font-extrabold tracking-tight leading-none">
              <span className="text-[#4880FF]">Sig</span>
              <span className="text-[#202224]">Cert</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden h-10 w-10 inline-flex items-center justify-center rounded-md text-[#606060] hover:bg-[#F5F6FA]"
            aria-label="Fechar menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="py-4 space-y-1" aria-label="Navegação administrativa">
          {mainItems.map(renderNavItem)}

          {adminOnlyItems.length > 0 && (
            <>
              <div className="my-3.5 border-t border-[#E8E8E8]" />
              <p className="px-6 pb-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#202224]/50">
                Administração
              </p>
              <div className="space-y-1">{adminOnlyItems.map(renderNavItem)}</div>
            </>
          )}
        </nav>
      </div>

      <div className="border-t border-[#E8E8E8] py-3 space-y-1">
        <div className="px-6 py-2 lg:hidden">
          <p className="truncate text-sm font-bold text-[#202224]">
            {adminName}
          </p>
          <p className="truncate text-xs text-[#606060]">{adminEmail}</p>
        </div>

        <Link
          href="/"
          target="_blank"
          onClick={() => setMobileOpen(false)}
          className="mx-4 flex items-center justify-between rounded-[6px] px-4 py-2.5 text-sm font-semibold text-[#202224] hover:bg-[#F5F6FA] transition-colors"
        >
          <span>Portal Público</span>
          <ExternalLink className="h-4 w-4 text-[#606060]" />
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          className="mx-4 flex w-[calc(100%-2rem)] items-center gap-3 rounded-[6px] px-4 py-2.5 text-sm font-semibold text-[#202224] hover:bg-[#EF3826]/10 hover:text-[#EF3826] transition-colors"
        >
          <LogOut className="h-[18px] w-[18px] shrink-0" />
          <span>Sair</span>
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
      <div className="min-h-screen flex bg-[#F5F6FA]">
        <aside className="hidden lg:block w-[240px] shrink-0 border-r border-[#E8E8E8] bg-white">
          <div className="sticky top-0 h-screen overflow-y-auto">
            {navContent}
          </div>
        </aside>

        {mobileOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden flex"
            role="dialog"
            aria-modal="true"
            aria-label="Menu administrativo"
          >
            <div className="w-[min(82vw,17rem)] h-full overflow-y-auto shadow-xl bg-white">
              {navContent}
            </div>
            <div
              className="flex-1 bg-slate-900/40"
              onClick={() => setMobileOpen(false)}
            />
          </div>
        )}

        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-3 h-[70px] px-3.5 sm:px-6 bg-white border-b border-[#E8E8E8]">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden h-11 w-11 inline-flex items-center justify-center rounded-lg text-[#202224] hover:bg-[#F5F6FA] shrink-0"
                aria-label="Abrir menu"
              >
                <Menu className="h-5 w-5" />
              </button>

              <span className="md:hidden font-bold text-sm text-[#202224] truncate">
                {currentSectionTitle}
              </span>

              <form
                onSubmit={handleQuickSearchSubmit}
                className="hidden md:flex items-center relative w-72 xl:w-96"
              >
                <Search className="h-4 w-4 text-[#202224]/45 absolute left-4 pointer-events-none" />
                <input
                  type="search"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder="Buscar certificado por nome, CPF ou código..."
                  aria-label="Busca rápida de certificados"
                  className="h-[38px] w-full rounded-full border border-[#D5D5D5] bg-[#F5F6FA] pl-10 pr-4 text-sm text-[#202224] placeholder:text-[#202224]/45 focus:bg-white focus:border-[#4880FF] focus:outline-none focus:ring-2 focus:ring-[#4880FF]/15"
                />
              </form>
            </div>

            <div className="flex items-center gap-3 sm:gap-5 shrink-0">
              <Link
                href="/"
                target="_blank"
                className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-[#606060] hover:text-[#4880FF] transition-colors"
              >
                <span>Portal Público</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>

              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-[#EEF4FF] border border-[#DCE8FF] text-xs font-extrabold text-[#4880FF] shrink-0">
                  {initials}
                </div>
                <div className="hidden sm:block text-left min-w-0">
                  <p className="text-sm font-bold text-[#404040] leading-tight truncate max-w-[140px]">
                    {adminName}
                  </p>
                  <p className="inline-flex items-center gap-1 text-xs font-semibold text-[#565656] leading-tight">
                    {isSuperAdmin && (
                      <ShieldCheck className="h-3 w-3 text-[#4880FF]" />
                    )}
                    {isSuperAdmin ? "Superadmin" : "Admin"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                title="Sair do sistema"
                aria-label="Sair do sistema"
                className="hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E8E8E8] text-[#606060] hover:bg-[#EF3826]/10 hover:text-[#EF3826] hover:border-[#EF3826]/30 transition-colors"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </header>

          <main className="flex-1 p-3.5 sm:p-6 lg:p-7 max-w-[1400px] w-full mx-auto min-w-0">
            {children}
          </main>
        </div>
      </div>
    </AdminSessionProvider>
  );
}
