"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Download,
  FileBadge2,
  FileSpreadsheet,
  Paintbrush,
  Play,
  UserCog,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAdminSession } from "@/components/admin/AdminContext";
import { Alert, Badge, Button, Card } from "@/components/ui/primitives";
import { formatDateTimePtBr, formatNumberPtBr } from "@/lib/utils";

interface DashboardResponse {
  summary: {
    modulesCount: number;
    uniqueParticipantsCount: number;
    totalEnrollments: number;
    issuedCertificatesCount: number;
    pendingCertificatesCount: number;
    downloadsLast30Days: number;
  };
  recentModules: Array<{
    id: string;
    code: string;
    name: string;
    periodLabel: string;
    workloadHours: number;
    syllabusCount: number;
    enrollmentsCount: number;
    issuedCount: number;
    pendingCount: number;
    templateReady: boolean;
  }>;
  recentBatches: Array<{
    id: string;
    moduleId: string;
    moduleCode: string;
    moduleName: string;
    status: string;
    totalCount: number;
    processedCount: number;
    failedCount: number;
    createdAt: string;
  }>;
  moduleChart: Array<{
    code: string;
    name: string;
    participantes: number;
    emitidos: number;
  }>;
}

function DashboardContent() {
  const searchParams = useSearchParams();
  const forbidden = searchParams.get("forbidden") === "1";
  const { isSuperAdmin, name } = useAdminSession();

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/dashboard");
      const json = (await res.json()) as DashboardResponse & {
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || "Erro ao carregar dashboard.");
        return;
      }
      setData(json);
    } catch {
      setError("Falha de conexão ao carregar visão geral.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dashboard Geral
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Olá, {name}. Visão operacional dos módulos, matrículas e emissões
            do SigCert.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <Link href="/admin/modulos" className="w-full sm:w-auto">
            <Button variant="outline" size="sm" className="w-full sm:w-auto">
              <BookOpen className="h-4 w-4 shrink-0" />
              Módulos
            </Button>
          </Link>
          <Link href="/admin/pessoas" className="w-full sm:w-auto">
            <Button variant="outline" size="sm" className="w-full sm:w-auto">
              <Users className="h-4 w-4 shrink-0" />
              Pessoas
            </Button>
          </Link>
          <Link href="/admin/certificados" className="w-full sm:w-auto">
            <Button variant="outline" size="sm" className="w-full sm:w-auto">
              <FileBadge2 className="h-4 w-4 shrink-0" />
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

      {error && <Alert variant="danger">{error}</Alert>}

      {loading || !data ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[1, 2, 3, 4].map((n) => (
            <Card key={n} className="h-28 p-4 sm:p-5 animate-pulse bg-slate-100" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <Card className="p-3.5 sm:p-5">
              <p className="text-xs font-medium text-slate-500">
                Módulos Cadastrados
              </p>
              <p className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
                {formatNumberPtBr(data.summary.modulesCount)}
              </p>
              <p className="mt-1 text-xs text-slate-600 tabular-nums">
                {formatNumberPtBr(data.summary.totalEnrollments)} matrículas
                vinculadas
              </p>
            </Card>

            <Card className="p-3.5 sm:p-5">
              <p className="text-xs font-medium text-slate-500">
                Participantes Únicos
              </p>
              <p className="mt-2 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
                {formatNumberPtBr(data.summary.uniqueParticipantsCount)}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Base deduplicada por CPF
              </p>
            </Card>

            <Card className="p-3.5 sm:p-5">
              <p className="text-xs font-medium text-slate-500">
                Certificados Emitidos
              </p>
              <p className="mt-2 text-xl sm:text-2xl font-bold text-brand-700 tabular-nums">
                {formatNumberPtBr(data.summary.issuedCertificatesCount)}
              </p>
              <p className="mt-1 text-xs text-slate-600 tabular-nums">
                {formatNumberPtBr(data.summary.pendingCertificatesCount)}{" "}
                pendentes de emissão
              </p>
            </Card>

            <Card className="p-3.5 sm:p-5">
              <p className="text-xs font-medium text-slate-500">
                Retiradas (Últimos 30 dias)
              </p>
              <p className="mt-2 text-xl sm:text-2xl font-bold text-emerald-700 tabular-nums flex items-center gap-2">
                <Download className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
                {formatNumberPtBr(data.summary.downloadsLast30Days)}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Downloads no portal público
              </p>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card className="p-4 sm:p-5 lg:col-span-7">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Módulos Recentes
                </h2>
                <Link
                  href="/admin/modulos"
                  className="text-xs font-medium text-brand-700 hover:underline inline-flex items-center gap-1"
                >
                  Ver todos <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {data.recentModules.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  Nenhum módulo cadastrado ainda.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.recentModules.map((mod) => (
                    <div
                      key={mod.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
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
                        <p className="mt-1 font-medium text-slate-900 line-clamp-2 sm:truncate">
                          {mod.name}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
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
                          <Button variant="secondary" size="sm" className="w-full sm:w-auto">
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

            <Card className="p-4 sm:p-5 lg:col-span-5">
              <h2 className="text-base font-semibold text-slate-900 mb-4">
                Participantes vs. Emitidos
              </h2>
              {data.moduleChart.length === 0 ? (
                <p className="text-sm text-slate-500 py-12 text-center">
                  Sem dados de módulos para exibir.
                </p>
              ) : (
                <div className="h-56 sm:h-64 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.moduleChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="code" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} width={32} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar
                        dataKey="participantes"
                        name="Inscritos"
                        fill="#1B4F9C"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="emitidos"
                        name="Emitidos"
                        fill="#059669"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>

          <Card className="p-4 sm:p-5">
            <h2 className="text-base font-semibold text-slate-900 mb-3">
              Últimos Lotes de Geração
            </h2>
            {data.recentBatches.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                Nenhuma geração em lote executada até o momento.
              </p>
            ) : (
              <>
                {/* Cards no mobile */}
                <div className="sm:hidden divide-y divide-slate-100">
                  {data.recentBatches.map((b) => (
                    <div key={b.id} className="py-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-brand-700">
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
                      <p className="text-sm font-medium text-slate-900 break-words">
                        {b.moduleName}
                      </p>
                      <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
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
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                        <th className="py-2 pr-4">Módulo</th>
                        <th className="py-2 pr-4">Status</th>
                        <th className="py-2 pr-4 text-right">Progresso</th>
                        <th className="py-2 text-right">Iniciado em</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {data.recentBatches.map((b) => (
                        <tr key={b.id}>
                          <td className="py-2.5 pr-4">
                            <span className="font-mono text-xs text-brand-700 mr-2">
                              {b.moduleCode}
                            </span>
                            <span className="text-slate-900">{b.moduleName}</span>
                          </td>
                          <td className="py-2.5 pr-4">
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
                          <td className="py-2.5 pr-4 text-right text-xs">
                            {b.processedCount}/{b.totalCount}
                            {b.failedCount > 0 ? ` (${b.failedCount} falhas)` : ""}
                          </td>
                          <td className="py-2.5 text-right text-xs text-slate-600">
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
        </>
      )}
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense
      fallback={
        <Card className="p-8 text-sm text-slate-600">
          Carregando dashboard...
        </Card>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
