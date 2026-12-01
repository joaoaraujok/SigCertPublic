"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Paintbrush,
  Play,
  RefreshCw,
  XCircle,
} from "lucide-react";
import {
  Alert,
  Badge,
  Button,
  Card,
  ProgressBar,
} from "@/components/ui/primitives";
import { useAdminSession } from "@/components/admin/AdminContext";

interface GenerationStatusResponse {
  module: {
    id: string;
    code: string;
    name: string;
    workloadHours: number;
    syllabusHoursSum: number;
  };
  counts: {
    totalEnrollments: number;
    generatedCount: number;
    pendingCount: number;
  };
  checklist: {
    moduleOk: boolean;
    syllabusOk: boolean;
    participantsOk: boolean;
    templateOk: boolean;
  };
  readyToGenerate: boolean;
  latestBatch: {
    id: string;
    status: "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
    totalCount: number;
    processedCount: number;
    failedCount: number;
    regenerateExisting: boolean;
    createdAt: string;
  } | null;
}

export default function BatchGenerationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { isSuperAdmin } = useAdminSession();

  const [statusData, setStatusData] =
    useState<GenerationStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/modules/${id}/generate/status`, {
        cache: "no-store",
      });
      const json = (await res.json()) as GenerationStatusResponse & {
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || "Erro ao consultar status de geração.");
        return;
      }
      setStatusData(json);
    } catch {
      setError("Falha de conexão ao consultar status.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const isRunning =
    statusData?.latestBatch?.status === "PENDING" ||
    statusData?.latestBatch?.status === "PROCESSING";

  useEffect(() => {
    if (!isRunning) return;
    const timer = setInterval(() => {
      void fetchStatus();
    }, 1500);
    return () => clearInterval(timer);
  }, [isRunning, fetchStatus]);

  async function startBatch(regenerateExisting: boolean) {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/modules/${id}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regenerateExisting }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Erro ao iniciar geração em lote.");
        return;
      }
      await fetchStatus();
    } catch {
      setError("Falha de conexão ao iniciar lote.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading || !statusData) {
    return (
      <Card className="p-8 text-sm text-slate-600">
        Carregando painel de geração...
      </Card>
    );
  }

  const { module: mod, counts, checklist, readyToGenerate, latestBatch } =
    statusData;

  const checkItems = [
    { label: "Dados do Módulo preenchidos", ok: checklist.moduleOk },
    {
      label: `Conteúdo Programático validado (${mod.syllabusHoursSum}h / ${mod.workloadHours}h)`,
      ok: checklist.syllabusOk,
    },
    {
      label: `Participantes vinculados (${counts.totalEnrollments})`,
      ok: checklist.participantsOk,
    },
    {
      label: "Template Frente e Verso configurado",
      ok: checklist.templateOk,
    },
  ];

  const batchProcessedTotal = latestBatch
    ? latestBatch.processedCount + latestBatch.failedCount
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <Link
            href={`/admin/modulos/${id}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-brand-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar ao Módulo {mod.code}
          </Link>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-1">
            Geração em Lote de Certificados
          </h1>
          <p className="text-sm text-slate-600 break-words">{mod.name}</p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
          <Link href={`/admin/modulos/${id}/certificado`} className="w-full sm:w-auto">
            <Button variant="outline" size="sm" className="w-full sm:w-auto">
              <Paintbrush className="h-4 w-4 shrink-0" />
              Ajustar Layout
            </Button>
          </Link>
          <a href={`/api/admin/modules/${id}/export`} className="w-full sm:w-auto">
            <Button variant="outline" size="sm" className="w-full sm:w-auto">
              <Download className="h-4 w-4 shrink-0" />
              Exportar Planilha (.xlsx)
            </Button>
          </a>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-4 sm:p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Checklist Pré-Geração
          </h2>
          <ul className="space-y-2.5 text-sm">
            {checkItems.map((item) => (
              <li key={item.label} className="flex items-start gap-2.5">
                {item.ok ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                )}
                <span className={item.ok ? "text-slate-800" : "text-red-700"}>
                  {item.label}
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-4 sm:p-6 lg:col-span-2 space-y-5">
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 sm:p-3.5">
              <p className="text-[11px] sm:text-xs text-slate-500 leading-tight">
                Total de Inscritos
              </p>
              <p className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
                {counts.totalEnrollments}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 sm:p-3.5">
              <p className="text-[11px] sm:text-xs text-slate-500 leading-tight">
                Já Emitidos
              </p>
              <p className="mt-1 text-xl sm:text-2xl font-bold text-emerald-700 tabular-nums">
                {counts.generatedCount}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 sm:p-3.5">
              <p className="text-[11px] sm:text-xs text-slate-500 leading-tight">
                Pendentes
              </p>
              <p className="mt-1 text-xl sm:text-2xl font-bold text-amber-700 tabular-nums">
                {counts.pendingCount}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
            <Button
              disabled={
                !readyToGenerate ||
                submitting ||
                isRunning ||
                counts.pendingCount === 0
              }
              onClick={() => startBatch(false)}
              className="w-full sm:w-auto"
            >
              <Play className="h-4 w-4 shrink-0" />
              Gerar Certificados Pendentes ({counts.pendingCount})
            </Button>

            {isSuperAdmin && (
              <Button
                variant="outline"
                disabled={
                  !readyToGenerate ||
                  submitting ||
                  isRunning ||
                  counts.totalEnrollments === 0
                }
                onClick={() => startBatch(true)}
                className="w-full sm:w-auto"
              >
                <RefreshCw className="h-4 w-4 shrink-0" />
                Regerar Todos Mantendo Códigos Existentes
              </Button>
            )}
          </div>

          {latestBatch && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    Progresso do Lote
                  </span>
                  <Badge
                    variant={
                      latestBatch.status === "COMPLETED"
                        ? "success"
                        : latestBatch.status === "FAILED"
                          ? "danger"
                          : "brand"
                    }
                  >
                    {latestBatch.status}
                  </Badge>
                </div>
                <span className="font-mono text-xs text-slate-700 tabular-nums">
                  Processando {batchProcessedTotal} / {latestBatch.totalCount}
                  {latestBatch.failedCount > 0
                    ? ` (${latestBatch.failedCount} falhas)`
                    : ""}
                </span>
              </div>

              <ProgressBar
                value={batchProcessedTotal}
                max={latestBatch.totalCount}
              />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
