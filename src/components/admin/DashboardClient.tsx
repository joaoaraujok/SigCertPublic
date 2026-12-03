"use client";

import React, { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  FileBadge2,
  FileSpreadsheet,
  Paintbrush,
  Play,
  TrendingUp,
  UserCog,
  Users,
} from "lucide-react";
import { useAdminSession } from "@/components/admin/AdminContext";
import { Alert, Badge, Button, Card } from "@/components/ui/primitives";
import type { DashboardDataPayload } from "@/lib/dashboard-data";
import { formatDateTimePtBr, formatNumberPtBr } from "@/lib/utils";

const DashboardModuleChart = dynamic(
  () => import("@/components/admin/DashboardModuleChart"),
  {
    ssr: false,
    loading: () => (
      <div className="h-56 sm:h-64 w-full rounded-lg bg-[#F5F6FA] animate-pulse" />
    ),
  },
);

function DashboardContent({
  initialData,
}: {
  initialData: DashboardDataPayload;
}) {
  const searchParams = useSearchParams();
  const forbidden = searchParams.get("forbidden") === "1";
  const { isSuperAdmin, name } = useAdminSession();
  const data = initialData;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[32px] font-bold tracking-tight text-[#202224]">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-[#606060]">
            Olá, <span className="font-semibold text-[#202224]">{name}</span>.
            Visão operacional dos módulos, matrículas e emissões do SigCert.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <Link href="/admin/modulos" className="w-full sm:w-auto">
            <Button variant="outline" size="sm" className="w-full sm:w-auto">
              <BookOpen className="h-4 w-4 shrink-0 text-[#4880FF]" />
              Módulos
            </Button>
          </Link>
          <Link href="/admin/pessoas" className="w-full sm:w-auto">
            <Button variant="outline" size="sm" className="w-full sm:w-auto">
              <Users className="h-4 w-4 shrink-0 text-[#4880FF]" />
              Pessoas
            </Button>
          </Link>
          <Link href="/admin/certificados" className="w-full sm:w-auto">
            <Button variant="outline" size="sm" className="w-full sm:w-auto">
              <FileBadge2 className="h-4 w-4 shrink-0 text-[#4880FF]" />
              Certificados
            </Button>
          </Link>
          {isSuperAdmin && (
            <>
              <Link href="/admin/relatorio" className="w-full sm:w-auto">
                <Button variant="secondary" size="sm" className="w-full sm:w-auto">
                  <FileSpreadsheet className="h-4 w-4 shrink-0" />
                  Relatório Completo
                </Button>
              </Link>
              <Link href="/admin/administradores" className="col-span-2 sm:col-span-1 w-full sm:w-auto">
                <Button size="sm" className="w-full sm:w-auto">
                  <UserCog className="h-4 w-4 shrink-0" />
                  Administradores
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>

      {forbidden && (
        <Alert variant="warning" title="Acesso restrito">
          A área solicitada é exclusiva do Superadministrador. Você foi
          direcionado ao Dashboard geral.
        </Alert>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
        <Card className="p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs sm:text-[15px] font-semibold text-[#202224]/70">
                Módulos Cadastrados
              </p>
              <p className="mt-2 sm:mt-3 text-2xl sm:text-[28px] font-bold text-[#202224] tabular-nums leading-none">
                {formatNumberPtBr(data.summary.modulesCount)}
              </p>
            </div>
            <div className="flex h-11 w-11 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-[16px] sm:rounded-[20px] bg-[#8280FF]/20 text-[#8280FF]">
              <BookOpen className="h-5 w-5 sm:h-7 sm:w-7" />
            </div>
          </div>
          <p className="text-xs sm:text-sm font-semibold text-[#606060] tabular-nums flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4 text-[#00B69B] shrink-0" />
            <span>
              <span className="text-[#00B69B]">
                {formatNumberPtBr(data.summary.totalEnrollments)}
              </span>{" "}
              matrículas
            </span>
          </p>
        </Card>

        <Card className="p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs sm:text-[15px] font-semibold text-[#202224]/70">
                Participantes Únicos
              </p>
              <p className="mt-2 sm:mt-3 text-2xl sm:text-[28px] font-bold text-[#202224] tabular-nums leading-none">
                {formatNumberPtBr(data.summary.uniqueParticipantsCount)}
              </p>
            </div>
            <div className="flex h-11 w-11 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-[16px] sm:rounded-[20px] bg-[#FEC53D]/25 text-[#E09B0A]">
              <Users className="h-5 w-5 sm:h-7 sm:w-7" />
            </div>
          </div>
          <p className="text-xs sm:text-sm font-semibold text-[#606060] flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-[#00B69B] shrink-0" />
            <span>Base deduplicada por CPF</span>
          </p>
        </Card>

        <Card className="p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs sm:text-[15px] font-semibold text-[#202224]/70">
                Certificados Emitidos
              </p>
              <p className="mt-2 sm:mt-3 text-2xl sm:text-[28px] font-bold text-[#202224] tabular-nums leading-none">
                {formatNumberPtBr(data.summary.issuedCertificatesCount)}
              </p>
            </div>
            <div className="flex h-11 w-11 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-[16px] sm:rounded-[20px] bg-[#4AD991]/20 text-[#00B69B]">
              <FileBadge2 className="h-5 w-5 sm:h-7 sm:w-7" />
            </div>
          </div>
          <p className="text-xs sm:text-sm font-semibold text-[#606060] tabular-nums flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-[#FFA756] shrink-0" />
            <span>
              <span className="text-[#D97706]">
                {formatNumberPtBr(data.summary.pendingCertificatesCount)}
              </span>{" "}
              pendentes
            </span>
          </p>
        </Card>

        <Card className="p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs sm:text-[15px] font-semibold text-[#202224]/70">
                Retiradas (30 dias)
              </p>
              <p className="mt-2 sm:mt-3 text-2xl sm:text-[28px] font-bold text-[#202224] tabular-nums leading-none">
                {formatNumberPtBr(data.summary.downloadsLast30Days)}
              </p>
            </div>
            <div className="flex h-11 w-11 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-[16px] sm:rounded-[20px] bg-[#FF9066]/20 text-[#FF7A45]">
              <Download className="h-5 w-5 sm:h-7 sm:w-7" />
            </div>
          </div>
          <p className="text-xs sm:text-sm font-semibold text-[#606060] flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4 text-[#00B69B] shrink-0" />
            <span>Downloads no portal público</span>
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="p-4 sm:p-6 lg:col-span-7">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg sm:text-[20px] font-bold text-[#202224]">
              Módulos Recentes
            </h2>
            <Link
              href="/admin/modulos"
              className="text-xs font-bold text-[#4880FF] hover:underline inline-flex items-center gap-1"
            >
              Ver todos <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {data.recentModules.length === 0 ? (
            <p className="text-sm text-[#606060] py-8 text-center">
              Nenhum módulo cadastrado ainda.
            </p>
          ) : (
            <div className="divide-y divide-[#EAEAEA]">
              {data.recentModules.map((mod) => (
                <div
                  key={mod.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="brand">{mod.code}</Badge>
                      <Badge
                        variant={mod.templateReady ? "success" : "warning"}
                      >
                        {mod.templateReady
                          ? "Template pronto"
                          : "Layout pendente"}
                      </Badge>
                    </div>
                    <p className="mt-1.5 font-bold text-[#202224] line-clamp-2 sm:truncate">
                      {mod.name}
                    </p>
                    <p className="text-xs text-[#606060] tabular-nums mt-0.5">
                      {mod.periodLabel} • {mod.issuedCount}/
                      {mod.enrollmentsCount} emitidos
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:flex items-center gap-2 sm:gap-1.5 w-full sm:w-auto shrink-0">
                    <Link href={`/admin/modulos/${mod.id}/certificado`} className="w-full sm:w-auto">
                      <Button variant="outline" size="sm" className="w-full sm:w-auto">
                        <Paintbrush className="h-3.5 w-3.5" />
                        Layout
                      </Button>
                    </Link>
                    <Link href={`/admin/modulos/${mod.id}/gerar`} className="w-full sm:w-auto">
                      <Button variant="primary" size="sm" className="w-full sm:w-auto">
                        <Play className="h-3.5 w-3.5" />
                        Gerar
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4 sm:p-6 lg:col-span-5">
          <h2 className="text-lg sm:text-[20px] font-bold text-[#202224] mb-4">
            Participantes vs. Emitidos
          </h2>
          {data.moduleChart.length === 0 ? (
            <p className="text-sm text-[#606060] py-12 text-center">
              Sem dados de módulos para exibir.
            </p>
          ) : (
            <DashboardModuleChart data={data.moduleChart} />
          )}
        </Card>
      </div>

      <Card className="p-4 sm:p-6">
        <h2 className="text-lg sm:text-[20px] font-bold text-[#202224] mb-4">
          Últimos Lotes de Geração
        </h2>
        {data.recentBatches.length === 0 ? (
          <p className="text-sm text-[#606060] py-4">
            Nenhuma geração em lote executada até o momento.
          </p>
        ) : (
          <>
            {/* Cards no mobile */}
            <div className="sm:hidden divide-y divide-[#EAEAEA]">
              {data.recentBatches.map((b) => (
                <div key={b.id} className="py-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#4880FF]">
                      {b.moduleCode}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-0.5 text-xs font-bold text-white ${
                        b.status === "COMPLETED"
                          ? "bg-[#00B69B]"
                          : b.status === "FAILED"
                            ? "bg-[#FD5454]"
                            : "bg-[#FCBE2D]"
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#202224] break-words">
                    {b.moduleName}
                  </p>
                  <div className="flex items-center justify-between text-xs text-[#606060] tabular-nums">
                    <span>
                      {b.processedCount}/{b.totalCount}
                      {b.failedCount > 0 ? ` (${b.failedCount} falhas)` : ""}
                    </span>
                    <span>{formatDateTimePtBr(b.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Tabela em sm+ */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F1F4F9] text-xs font-bold text-[#202224]">
                    <th className="py-3 pl-4 pr-4 rounded-l-[12px]">Módulo</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Progresso</th>
                    <th className="py-3 pl-4 pr-4 text-right rounded-r-[12px]">
                      Iniciado em
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEAEA] tabular-nums">
                  {data.recentBatches.map((b) => (
                    <tr key={b.id} className="hover:bg-[#F5F6FA]/60">
                      <td className="py-3.5 pl-4 pr-4">
                        <span className="font-mono text-xs font-bold text-[#4880FF] mr-2">
                          {b.moduleCode}
                        </span>
                        <span className="font-semibold text-[#202224]">
                          {b.moduleName}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold text-white ${
                            b.status === "COMPLETED"
                              ? "bg-[#00B69B]"
                              : b.status === "FAILED"
                                ? "bg-[#FD5454]"
                                : "bg-[#FCBE2D]"
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right text-xs font-semibold text-[#202224]">
                        {b.processedCount}/{b.totalCount}
                        {b.failedCount > 0 ? ` (${b.failedCount} falhas)` : ""}
                      </td>
                      <td className="py-3.5 pl-4 pr-4 text-right text-xs text-[#606060]">
                        {formatDateTimePtBr(b.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

export function DashboardClient({
  initialData,
}: {
  initialData: DashboardDataPayload;
}) {
  return (
    <Suspense
      fallback={
        <Card className="p-8 text-sm text-slate-600">
          Carregando dashboard...
        </Card>
      }
    >
      <DashboardContent initialData={initialData} />
    </Suspense>
  );
}
