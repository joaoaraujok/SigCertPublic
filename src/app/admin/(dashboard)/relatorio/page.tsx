"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, ShieldCheck } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAdminSession } from "@/components/admin/AdminContext";
import {
  Alert,
  Badge,
  Button,
  Card,
  Select,
} from "@/components/ui/primitives";
import { formatDateTimePtBr, formatNumberPtBr } from "@/lib/utils";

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
    void fetch("/api/admin/modules")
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
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Relatório Detalhado do Sistema
            </h1>
            <Badge variant="warning">
              <ShieldCheck className="h-3.5 w-3.5" />
              Exclusivo Superadmin
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Auditoria completa de emissões, revogações, consultas públicas,
            validações, lotes e taxa de retirada.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 w-full lg:w-auto">
          <div className="grid grid-cols-3 w-full sm:w-auto sm:inline-flex rounded-lg bg-slate-200/70 p-1">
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
                className={`rounded-md px-2 sm:px-3 py-2 sm:py-1.5 text-xs font-medium transition-colors text-center ${
                  period === opt.key
                    ? "bg-white text-brand-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[1, 2, 3, 4].map((n) => (
            <Card key={n} className="h-28 p-4 sm:p-5 animate-pulse bg-slate-100" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <Card className="p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">
                Módulos & Cobertura de E-mail
              </p>
              <p className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
                {formatNumberPtBr(report.overview.modulesCount)} módulos
              </p>
              <p className="mt-1 text-xs text-slate-600 tabular-nums">
                {formatNumberPtBr(report.overview.totalUniqueParticipants)}{" "}
                participantes • {report.overview.emailCoveragePercent}% com
                e-mail
              </p>
            </Card>

            <Card className="p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">
                Emissão & Revogações
              </p>
              <p className="mt-2 text-xl sm:text-2xl font-bold text-brand-700 tabular-nums">
                {formatNumberPtBr(report.overview.generatedCount)} emitidos
              </p>
              <p className="mt-1 text-xs text-slate-600 tabular-nums">
                {formatNumberPtBr(report.overview.pendingCount)} pendentes •{" "}
                <span className="text-red-700 font-medium">
                  {formatNumberPtBr(report.overview.revokedCount)} revogados
                </span>
              </p>
            </Card>

            <Card className="p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">
                Consultas Públicas (Período)
              </p>
              <p className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
                {formatNumberPtBr(report.searches.filteredTotal)}
              </p>
              <p className="mt-1 text-xs text-slate-600 tabular-nums">
                CPF: {formatNumberPtBr(report.searches.byCpf)} • E-mail:{" "}
                {formatNumberPtBr(report.searches.byEmail)} (Sem:{" "}
                {report.searches.week} / Mês: {report.searches.month})
              </p>
            </Card>

            <Card className="p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">
                Downloads & Validações
              </p>
              <p className="mt-2 text-xl sm:text-2xl font-bold text-emerald-700 tabular-nums">
                {formatNumberPtBr(report.downloads.filteredTotal)} downloads
              </p>
              <p className="mt-1 text-xs text-slate-600 tabular-nums">
                Validações: {report.validations.validCount} válidas /{" "}
                {report.validations.invalidCount} inválidas
              </p>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-4 sm:p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-4">
                Participantes, Emitidos e Downloads por Módulo
              </h2>
              <div className="h-60 sm:h-72 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.moduleBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="code" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} width={32} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar
                      dataKey="participantsCount"
                      name="Participantes"
                      fill="#1B4F9C"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="generatedCount"
                      name="Emitidos"
                      fill="#059669"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="downloadsCount"
                      name="Downloads"
                      fill="#0284c7"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-4 sm:p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-4">
                Tendência Diária (Últimos 14 dias)
              </h2>
              <div className="h-60 sm:h-72 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={report.dailyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10 }}
                      interval="preserveStartEnd"
                    />
                    <YAxis tick={{ fontSize: 10 }} width={32} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line
                      type="monotone"
                      dataKey="searches"
                      name="Consultas"
                      stroke="#1B4F9C"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="downloads"
                      name="Downloads"
                      stroke="#059669"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="validations"
                      name="Validações"
                      stroke="#d97706"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <Card className="p-4 sm:p-5">
            <h2 className="text-base font-semibold text-slate-900 mb-4">
              Detalhamento Completo por Módulo
            </h2>

            {/* Cards no mobile/tablet */}
            <div className="lg:hidden space-y-3">
              {report.moduleBreakdown.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  Nenhum módulo encontrado.
                </p>
              ) : (
                report.moduleBreakdown.map((m) => (
                  <div
                    key={m.moduleId}
                    className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="brand">{m.code}</Badge>
                        <span className="text-xs font-semibold text-slate-700 tabular-nums">
                          Retirada: {m.withdrawalRate}%
                        </span>
                      </div>
                      <p className="mt-1.5 font-semibold text-slate-900 break-words">
                        {m.name}
                      </p>
                      <p className="text-xs text-slate-500">{m.periodLabel}</p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs tabular-nums pt-2 border-t border-slate-200/70">
                      <div>
                        <p className="text-slate-500">Inscritos</p>
                        <p className="font-semibold text-slate-900">
                          {formatNumberPtBr(m.participantsCount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Emitidos</p>
                        <p className="font-semibold text-emerald-700">
                          {formatNumberPtBr(m.generatedCount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Pendentes</p>
                        <p className="font-semibold text-amber-700">
                          {formatNumberPtBr(m.pendingCount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Revogados</p>
                        <p className="font-semibold text-red-700">
                          {formatNumberPtBr(m.revokedCount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Downloads</p>
                        <p className="font-semibold text-slate-900">
                          {formatNumberPtBr(m.downloadsCount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Taxa</p>
                        <p className="font-semibold text-brand-700">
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
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                    <th className="py-2.5 pr-4">Módulo</th>
                    <th className="py-2.5 pr-4">Período</th>
                    <th className="py-2.5 pr-4 text-right">Inscritos</th>
                    <th className="py-2.5 pr-4 text-right">Emitidos</th>
                    <th className="py-2.5 pr-4 text-right">Revogados</th>
                    <th className="py-2.5 pr-4 text-right">Pendentes</th>
                    <th className="py-2.5 pr-4 text-right">Downloads</th>
                    <th className="py-2.5 text-right">Taxa Retirada</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {report.moduleBreakdown.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-6 text-center text-slate-500"
                      >
                        Nenhum módulo encontrado.
                      </td>
                    </tr>
                  ) : (
                    report.moduleBreakdown.map((m) => (
                      <tr key={m.moduleId}>
                        <td className="py-2.5 pr-4 font-medium text-slate-900">
                          <span className="font-mono text-xs text-brand-700 mr-2">
                            {m.code}
                          </span>
                          {m.name}
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-slate-600">
                          {m.periodLabel}
                        </td>
                        <td className="py-2.5 pr-4 text-right">
                          {formatNumberPtBr(m.participantsCount)}
                        </td>
                        <td className="py-2.5 pr-4 text-right text-emerald-700 font-medium">
                          {formatNumberPtBr(m.generatedCount)}
                        </td>
                        <td className="py-2.5 pr-4 text-right text-red-700">
                          {formatNumberPtBr(m.revokedCount)}
                        </td>
                        <td className="py-2.5 pr-4 text-right text-amber-700">
                          {formatNumberPtBr(m.pendingCount)}
                        </td>
                        <td className="py-2.5 pr-4 text-right">
                          {formatNumberPtBr(m.downloadsCount)}
                        </td>
                        <td className="py-2.5 text-right font-semibold">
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
            <Card className="p-4 sm:p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-3">
                Histórico de Lotes de Geração
              </h2>

              <div className="sm:hidden max-h-96 overflow-y-auto divide-y divide-slate-100">
                {report.recentBatches.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Nenhum lote registrado.
                  </p>
                ) : (
                  report.recentBatches.map((b) => (
                    <div key={b.id} className="py-2.5 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-brand-700">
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
                      <div className="flex items-center justify-between text-slate-600 tabular-nums">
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
                    <tr className="border-b border-slate-200 font-semibold text-slate-500 uppercase">
                      <th className="py-2 pr-3">Módulo</th>
                      <th className="py-2 pr-3">Modo</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3 text-right">Itens</th>
                      <th className="py-2 text-right">Data</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {report.recentBatches.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-6 text-center text-slate-500"
                        >
                          Nenhum lote registrado.
                        </td>
                      </tr>
                    ) : (
                      report.recentBatches.map((b) => (
                        <tr key={b.id}>
                          <td className="py-2 pr-3 font-mono text-brand-700">
                            {b.moduleCode}
                          </td>
                          <td className="py-2 pr-3 text-slate-700">
                            {b.regenerateExisting ? "Regeração" : "Pendentes"}
                          </td>
                          <td className="py-2 pr-3">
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
                          <td className="py-2 pr-3 text-right">
                            {b.processedCount}/{b.totalCount}
                            {b.failedCount > 0 ? ` (${b.failedCount}f)` : ""}
                          </td>
                          <td className="py-2 text-right text-slate-500 whitespace-nowrap">
                            {formatDateTimePtBr(b.createdAt)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card className="p-4 sm:p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-3">
                Eventos Recentes de Auditoria (50 últimos)
              </h2>

              <div className="sm:hidden max-h-96 overflow-y-auto divide-y divide-slate-100">
                {report.recentEvents.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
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
                          <span className="text-slate-500 tabular-nums">
                            {formatDateTimePtBr(ev.createdAt)}
                          </span>
                        </div>
                        <p className="font-mono text-slate-700 break-all">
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
                    <tr className="border-b border-slate-200 font-semibold text-slate-500 uppercase">
                      <th className="py-2 pr-3">Evento</th>
                      <th className="py-2 pr-3">Código / Detalhe</th>
                      <th className="py-2 text-right">Data/Hora</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.recentEvents.length === 0 ? (
                      <tr>
                        <td
                          colSpan={3}
                          className="py-6 text-center text-slate-500"
                        >
                          Nenhum evento registrado no período.
                        </td>
                      </tr>
                    ) : (
                      report.recentEvents.map((ev) => {
                        const info = EVENT_LABELS[ev.eventType];
                        return (
                          <tr key={ev.id}>
                            <td className="py-2 pr-3">
                              <Badge variant={info.variant}>{info.label}</Badge>
                            </td>
                            <td className="py-2 pr-3 font-mono text-slate-700">
                              {ev.validationCode ||
                                (ev.metadata &&
                                typeof ev.metadata.searchBy === "string"
                                  ? `Busca: ${ev.metadata.searchBy}`
                                  : ev.metadata &&
                                      typeof ev.metadata.code === "string"
                                    ? ev.metadata.code
                                    : ev.moduleCode || "—")}
                            </td>
                            <td className="py-2 text-right text-slate-500 whitespace-nowrap tabular-nums">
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
