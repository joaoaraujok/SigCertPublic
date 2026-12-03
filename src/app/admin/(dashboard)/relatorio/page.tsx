"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { BookOpen, Download, FileBadge2, Search, ShieldCheck } from "lucide-react";
import { useAdminSession } from "@/components/admin/AdminContext";
import {
  Alert,
  Badge,
  Button,
  Card,
  Select,
} from "@/components/ui/primitives";
import { formatDateTimePtBr, formatNumberPtBr } from "@/lib/utils";

const ReportCharts = dynamic(() => import("@/components/admin/ReportCharts"), {
  ssr: false,
  loading: () => (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card className="p-6 h-72 animate-pulse bg-white" />
      <Card className="p-6 h-72 animate-pulse bg-white" />
    </div>
  ),
});

interface DetailedReportResponse {
  period: "week" | "month" | "all";
  moduleId: string | null;
  overview: {
    modulesCount: number;
    totalUniqueParticipants: number;
    participantsWithEmail: number;
    emailCoveragePercent: number;
    totalEnrollments: number;
    generatedCount: number;
    revokedCount: number;
    pendingCount: number;
  };
  searches: {
    filteredTotal: number;
    byCpf: number;
    byEmail: number;
    week: number;
    month: number;
    all: number;
  };
  validations: {
    filteredTotal: number;
    validCount: number;
    invalidCount: number;
    week: number;
    month: number;
    all: number;
  };
  downloads: {
    filteredTotal: number;
    week: number;
    month: number;
    all: number;
  };
  moduleBreakdown: Array<{
    moduleId: string;
    code: string;
    name: string;
    periodLabel: string;
    workloadHours: number;
    participantsCount: number;
    generatedCount: number;
    revokedCount: number;
    pendingCount: number;
    downloadsCount: number;
    uniqueDownloadedCount: number;
    withdrawalRate: number;
  }>;
  dailyTrend: Array<{
    date: string;
    searches: number;
    downloads: number;
    validations: number;
  }>;
  recentEvents: Array<{
    id: string;
    eventType:
      | "PUBLIC_SEARCH"
      | "CERTIFICATE_DOWNLOAD"
      | "VALIDATION_SUCCESS"
      | "VALIDATION_FAILED";
    moduleCode: string | null;
    moduleName: string | null;
    validationCode: string | null;
    metadata: Record<string, unknown> | null;
    createdAt: string;
  }>;
  recentBatches: Array<{
    id: string;
    moduleCode: string;
    moduleName: string;
    status: string;
    totalCount: number;
    processedCount: number;
    failedCount: number;
    regenerateExisting: boolean;
    createdAt: string;
  }>;
}

const EVENT_LABELS: Record<
  DetailedReportResponse["recentEvents"][number]["eventType"],
  { label: string; variant: "brand" | "success" | "danger" | "neutral" }
> = {
  PUBLIC_SEARCH: { label: "Consulta Pública", variant: "neutral" },
  CERTIFICATE_DOWNLOAD: { label: "Download PDF", variant: "brand" },
  VALIDATION_SUCCESS: { label: "Validação Autêntica", variant: "success" },
  VALIDATION_FAILED: { label: "Validação Falha/Revogada", variant: "danger" },
};

export default function SuperAdminReportPage() {
  const { isSuperAdmin } = useAdminSession();
  const router = useRouter();

  const [period, setPeriod] = useState<"week" | "month" | "all">("all");
  const [moduleId, setModuleId] = useState("");
  const [report, setReport] = useState<DetailedReportResponse | null>(null);
  const [modules, setModules] = useState<
    Array<{ id: string; code: string; name: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSuperAdmin) {
      router.replace("/admin/dashboard?forbidden=1");
    }
  }, [isSuperAdmin, router]);

  useEffect(() => {
    void fetch("/api/admin/modules?compact=1")
      .then((r) => r.json())
      .then(
        (j: { modules?: Array<{ id: string; code: string; name: string }> }) =>
          setModules(j.modules ?? []),
      )
      .catch(() => {});
  }, []);

  const loadReport = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ period });
      if (moduleId) params.set("moduleId", moduleId);
      const res = await fetch(`/api/admin/stats?${params.toString()}`);
      const json = (await res.json()) as DetailedReportResponse & {
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || "Erro ao carregar relatório detalhado.");
        return;
      }
      setReport(json);
    } catch {
      setError("Falha de conexão ao carregar relatório.");
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, period, moduleId]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  if (!isSuperAdmin) return null;

  const exportParams = new URLSearchParams({ period });
  if (moduleId) exportParams.set("moduleId", moduleId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[24px] sm:text-[30px] font-bold tracking-tight text-[#202224]">
              Relatório Detalhado do Sistema
            </h1>
            <Badge variant="warning">
              <ShieldCheck className="h-3.5 w-3.5" />
              Exclusivo Superadmin
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[#606060]">
            Auditoria completa de emissões, revogações, consultas públicas,
            validações, lotes e taxa de retirada.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 w-full lg:w-auto">
          <div className="grid grid-cols-3 w-full sm:w-auto sm:inline-flex rounded-[8px] border border-[#E8E8E8] bg-white p-1">
            {(
              [
                { key: "week", label: "Semana" },
                { key: "month", label: "Este Mês" },
                { key: "all", label: "Total Geral" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setPeriod(opt.key)}
                className={`rounded-[6px] px-2 sm:px-3 py-2 sm:py-1.5 text-xs font-bold transition-colors text-center ${
                  period === opt.key
                    ? "bg-[#4880FF] text-white shadow-sm"
                    : "text-[#606060] hover:text-[#202224]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="w-full sm:w-56">
            <Select
              value={moduleId}
              onChange={(e) => setModuleId(e.target.value)}
              className="bg-white"
            >
              <option value="">Todos os módulos</option>
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} — {m.name}
                </option>
              ))}
            </Select>
          </div>

          <a
            href={`/api/admin/reports/export?${exportParams.toString()}`}
            className="w-full sm:w-auto"
          >
            <Button variant="primary" size="sm" className="w-full sm:w-auto">
              <Download className="h-4 w-4 shrink-0" />
              Exportar Relatório (.xlsx)
            </Button>
          </a>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      {loading || !report ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {[1, 2, 3, 4].map((n) => (
            <Card key={n} className="h-32 p-4 sm:p-5 animate-pulse bg-white" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            <Card className="p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-[#202224]/70">
                    Módulos & Cobertura
                  </p>
                  <p className="mt-2 text-2xl sm:text-[26px] font-bold text-[#202224] tabular-nums">
                    {formatNumberPtBr(report.overview.modulesCount)} módulos
                  </p>
                </div>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[16px] bg-[#8280FF]/20 text-[#8280FF]">
                  <BookOpen className="h-5 w-5" />
                </div>
              </div>
              <p className="text-xs text-[#606060] tabular-nums">
                {formatNumberPtBr(report.overview.totalUniqueParticipants)}{" "}
                participantes • {report.overview.emailCoveragePercent}% com
                e-mail
              </p>
            </Card>

            <Card className="p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-[#202224]/70">
                    Emissão & Revogações
                  </p>
                  <p className="mt-2 text-2xl sm:text-[26px] font-bold text-[#202224] tabular-nums">
                    {formatNumberPtBr(report.overview.generatedCount)} emitidos
                  </p>
                </div>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[16px] bg-[#FEC53D]/25 text-[#E09B0A]">
                  <FileBadge2 className="h-5 w-5" />
                </div>
              </div>
              <p className="text-xs text-[#606060] tabular-nums">
                {formatNumberPtBr(report.overview.pendingCount)} pendentes •{" "}
                <span className="text-[#EF3826] font-bold">
                  {formatNumberPtBr(report.overview.revokedCount)} revogados
                </span>
              </p>
            </Card>

            <Card className="p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-[#202224]/70">
                    Consultas Públicas
                  </p>
                  <p className="mt-2 text-2xl sm:text-[26px] font-bold text-[#202224] tabular-nums">
                    {formatNumberPtBr(report.searches.filteredTotal)}
                  </p>
                </div>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[16px] bg-[#4AD991]/20 text-[#00B69B]">
                  <Search className="h-5 w-5" />
                </div>
              </div>
              <p className="text-xs text-[#606060] tabular-nums">
                CPF: {formatNumberPtBr(report.searches.byCpf)} • E-mail:{" "}
                {formatNumberPtBr(report.searches.byEmail)} (Sem:{" "}
                {report.searches.week} / Mês: {report.searches.month})
              </p>
            </Card>

            <Card className="p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-[#202224]/70">
                    Downloads & Validações
                  </p>
                  <p className="mt-2 text-2xl sm:text-[26px] font-bold text-[#202224] tabular-nums">
                    {formatNumberPtBr(report.downloads.filteredTotal)} downloads
                  </p>
                </div>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[16px] bg-[#FF9066]/20 text-[#FF7A45]">
                  <Download className="h-5 w-5" />
                </div>
              </div>
              <p className="text-xs text-[#606060] tabular-nums">
                Validações: {report.validations.validCount} válidas /{" "}
                {report.validations.invalidCount} inválidas
              </p>
            </Card>
          </div>

          <ReportCharts
            moduleBreakdown={report.moduleBreakdown}
            dailyTrend={report.dailyTrend}
          />

          <Card className="p-4 sm:p-6">
            <h2 className="text-lg font-bold text-[#202224] mb-4">
              Detalhamento Completo por Módulo
            </h2>

            {/* Cards no mobile/tablet */}
            <div className="lg:hidden space-y-3">
              {report.moduleBreakdown.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#606060]">
                  Nenhum módulo encontrado.
                </p>
              ) : (
                report.moduleBreakdown.map((m) => (
                  <div
                    key={m.moduleId}
                    className="rounded-[12px] border border-[#E8E8E8] bg-[#F5F6FA]/60 p-3.5 space-y-2.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="brand">{m.code}</Badge>
                        <span className="text-xs font-bold text-[#202224] tabular-nums">
                          Retirada: {m.withdrawalRate}%
                        </span>
                      </div>
                      <p className="mt-1.5 font-bold text-[#202224] break-words">
                        {m.name}
                      </p>
                      <p className="text-xs text-[#606060]">{m.periodLabel}</p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs tabular-nums pt-2 border-t border-[#E8E8E8]">
                      <div>
                        <p className="text-[#606060]">Inscritos</p>
                        <p className="font-bold text-[#202224]">
                          {formatNumberPtBr(m.participantsCount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#606060]">Emitidos</p>
                        <p className="font-bold text-[#00B69B]">
                          {formatNumberPtBr(m.generatedCount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#606060]">Pendentes</p>
                        <p className="font-bold text-[#D97706]">
                          {formatNumberPtBr(m.pendingCount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#606060]">Revogados</p>
                        <p className="font-bold text-[#EF3826]">
                          {formatNumberPtBr(m.revokedCount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#606060]">Downloads</p>
                        <p className="font-bold text-[#202224]">
                          {formatNumberPtBr(m.downloadsCount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#606060]">Taxa</p>
                        <p className="font-bold text-[#4880FF]">
                          {m.withdrawalRate}%
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F1F4F9] text-xs font-bold text-[#202224]">
                    <th className="py-3 pl-4 pr-4 rounded-l-[12px]">Módulo</th>
                    <th className="py-3 px-4">Período</th>
                    <th className="py-3 px-4 text-right">Inscritos</th>
                    <th className="py-3 px-4 text-right">Emitidos</th>
                    <th className="py-3 px-4 text-right">Revogados</th>
                    <th className="py-3 px-4 text-right">Pendentes</th>
                    <th className="py-3 px-4 text-right">Downloads</th>
                    <th className="py-3 pl-4 pr-4 text-right rounded-r-[12px]">
                      Taxa Retirada
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEAEA] tabular-nums">
                  {report.moduleBreakdown.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-6 text-center text-[#606060]"
                      >
                        Nenhum módulo encontrado.
                      </td>
                    </tr>
                  ) : (
                    report.moduleBreakdown.map((m) => (
                      <tr key={m.moduleId} className="hover:bg-[#F5F6FA]/60">
                        <td className="py-3 pl-4 pr-4 font-bold text-[#202224]">
                          <span className="font-mono text-xs text-[#4880FF] mr-2">
                            {m.code}
                          </span>
                          {m.name}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#606060]">
                          {m.periodLabel}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold">
                          {formatNumberPtBr(m.participantsCount)}
                        </td>
                        <td className="py-3 px-4 text-right text-[#00B69B] font-bold">
                          {formatNumberPtBr(m.generatedCount)}
                        </td>
                        <td className="py-3 px-4 text-right text-[#EF3826] font-semibold">
                          {formatNumberPtBr(m.revokedCount)}
                        </td>
                        <td className="py-3 px-4 text-right text-[#D97706] font-semibold">
                          {formatNumberPtBr(m.pendingCount)}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold">
                          {formatNumberPtBr(m.downloadsCount)}
                        </td>
                        <td className="py-3 pl-4 pr-4 text-right font-bold text-[#4880FF]">
                          {m.withdrawalRate}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-4 sm:p-6">
              <h2 className="text-lg font-bold text-[#202224] mb-4">
                Histórico de Lotes de Geração
              </h2>

              <div className="sm:hidden max-h-96 overflow-y-auto divide-y divide-[#EAEAEA]">
                {report.recentBatches.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#606060]">
                    Nenhum lote registrado.
                  </p>
                ) : (
                  report.recentBatches.map((b) => (
                    <div key={b.id} className="py-2.5 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#4880FF]">
                          {b.moduleCode}
                        </span>
                        <Badge
                          variant={
                            b.status === "COMPLETED"
                              ? "success"
                              : b.status === "FAILED"
                                ? "danger"
                                : "brand"
                          }
                        >
                          {b.status}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-[#606060] tabular-nums">
                        <span>
                          {b.regenerateExisting ? "Regeração" : "Pendentes"} •{" "}
                          {b.processedCount}/{b.totalCount}
                          {b.failedCount > 0 ? ` (${b.failedCount}f)` : ""}
                        </span>
                        <span>{formatDateTimePtBr(b.createdAt)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="hidden sm:block overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F1F4F9] font-bold text-[#202224]">
                      <th className="py-2.5 pl-3 pr-3 rounded-l-[10px]">Módulo</th>
                      <th className="py-2.5 px-3">Modo</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Itens</th>
                      <th className="py-2.5 pl-3 pr-3 text-right rounded-r-[10px]">
                        Data
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAEAEA] tabular-nums">
                    {report.recentBatches.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-6 text-center text-[#606060]"
                        >
                          Nenhum lote registrado.
                        </td>
                      </tr>
                    ) : (
                      report.recentBatches.map((b) => (
                        <tr key={b.id} className="hover:bg-[#F5F6FA]/60">
                          <td className="py-2.5 pl-3 pr-3 font-mono font-bold text-[#4880FF]">
                            {b.moduleCode}
                          </td>
                          <td className="py-2.5 px-3 text-[#202224]">
                            {b.regenerateExisting ? "Regeração" : "Pendentes"}
                          </td>
                          <td className="py-2.5 px-3">
                            <Badge
                              variant={
                                b.status === "COMPLETED"
                                  ? "success"
                                  : b.status === "FAILED"
                                    ? "danger"
                                    : "brand"
                              }
                            >
                              {b.status}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold">
                            {b.processedCount}/{b.totalCount}
                            {b.failedCount > 0 ? ` (${b.failedCount}f)` : ""}
                          </td>
                          <td className="py-2.5 pl-3 pr-3 text-right text-[#606060] whitespace-nowrap">
                            {formatDateTimePtBr(b.createdAt)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card className="p-4 sm:p-6">
              <h2 className="text-lg font-bold text-[#202224] mb-4">
                Eventos Recentes de Auditoria (50 últimos)
              </h2>

              <div className="sm:hidden max-h-96 overflow-y-auto divide-y divide-[#EAEAEA]">
                {report.recentEvents.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#606060]">
                    Nenhum evento registrado no período.
                  </p>
                ) : (
                  report.recentEvents.map((ev) => {
                    const info = EVENT_LABELS[ev.eventType];
                    const detail =
                      ev.validationCode ||
                      (ev.metadata && typeof ev.metadata.searchBy === "string"
                        ? `Busca: ${ev.metadata.searchBy}`
                        : ev.metadata && typeof ev.metadata.code === "string"
                          ? ev.metadata.code
                          : ev.moduleCode || "—");
                    return (
                      <div key={ev.id} className="py-2.5 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant={info.variant}>{info.label}</Badge>
                          <span className="text-[#606060] tabular-nums">
                            {formatDateTimePtBr(ev.createdAt)}
                          </span>
                        </div>
                        <p className="font-mono text-[#202224] break-all">
                          {detail}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="hidden sm:block overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F1F4F9] font-bold text-[#202224]">
                      <th className="py-2.5 pl-3 pr-3 rounded-l-[10px]">Evento</th>
                      <th className="py-2.5 px-3">Código / Detalhe</th>
                      <th className="py-2.5 pl-3 pr-3 text-right rounded-r-[10px]">
                        Data/Hora
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAEAEA]">
                    {report.recentEvents.length === 0 ? (
                      <tr>
                        <td
                          colSpan={3}
                          className="py-6 text-center text-[#606060]"
                        >
                          Nenhum evento registrado no período.
                        </td>
                      </tr>
                    ) : (
                      report.recentEvents.map((ev) => {
                        const info = EVENT_LABELS[ev.eventType];
                        return (
                          <tr key={ev.id} className="hover:bg-[#F5F6FA]/60">
                            <td className="py-2.5 pl-3 pr-3">
                              <Badge variant={info.variant}>{info.label}</Badge>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#202224]">
                              {ev.validationCode ||
                                (ev.metadata &&
                                typeof ev.metadata.searchBy === "string"
                                  ? `Busca: ${ev.metadata.searchBy}`
                                  : ev.metadata &&
                                      typeof ev.metadata.code === "string"
                                    ? ev.metadata.code
                                    : ev.moduleCode || "—")}
                            </td>
                            <td className="py-2.5 pl-3 pr-3 text-right text-[#606060] whitespace-nowrap tabular-nums">
                              {formatDateTimePtBr(ev.createdAt)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
