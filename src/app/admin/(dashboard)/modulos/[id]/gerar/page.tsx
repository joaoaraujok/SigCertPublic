"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Download,
  Paintbrush,
  Play,
  RefreshCw,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  Alert,
  Badge,
  Button,
  Card,
  ProgressBar,
} from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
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
    status: "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED" | "CANCELLED";
    totalCount: number;
    processedCount: number;
    failedCount: number;
    regenerateExisting: boolean;
    createdAt: string;
  } | null;
}

const BATCH_STATUS_LABEL: Record<
  NonNullable<GenerationStatusResponse["latestBatch"]>["status"],
  string
> = {
  PENDING: "Na fila",
  PROCESSING: "Processando",
  COMPLETED: "Concluído",
  FAILED: "Falhou",
  CANCELLED: "Cancelado",
};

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
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancelAndDeleteOpen, setConfirmCancelAndDeleteOpen] =
    useState(false);
  const [confirmDeleteModuleCertsOpen, setConfirmDeleteModuleCertsOpen] =
    useState(false);
  const [deletingModuleCerts, setDeletingModuleCerts] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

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
    setSuccess(null);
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

  async function handleCancelBatch(deleteGenerated: boolean) {
    if (!statusData?.latestBatch) return;
    setCancelling(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/admin/modules/${id}/generate/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId: statusData.latestBatch.id,
          deleteGenerated,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        deletedCertificates?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || "Não foi possível cancelar a geração.");
        return;
      }
      setConfirmCancelAndDeleteOpen(false);
      setSuccess(
        deleteGenerated
          ? `Geração cancelada e apagada (${json.deletedCertificates ?? 0} certificados do lote removidos).`
          : "Geração cancelada. Os certificados já concluídos antes da interrupção foram mantidos.",
      );
      await fetchStatus();
    } catch {
      setError("Falha de conexão ao cancelar geração.");
    } finally {
      setCancelling(false);
    }
  }

  async function executeDeleteModuleCertificates() {
    setDeletingModuleCerts(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/admin/certificates", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "module",
          moduleId: id,
          confirm: "EXCLUIR_CERTIFICADOS_MODULO",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        deletedCertificates?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || "Não foi possível excluir certificados do módulo.");
        return;
      }
      setConfirmDeleteModuleCertsOpen(false);
      setSuccess(
        `Certificados do módulo excluídos (${json.deletedCertificates ?? 0} removidos).`,
      );
      await fetchStatus();
    } catch {
      setError("Falha de conexão ao excluir certificados do módulo.");
    } finally {
      setDeletingModuleCerts(false);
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
          <h1 className="text-[24px] sm:text-[30px] font-bold tracking-tight text-[#202224] mt-1">
            Geração em Lote de Certificados
          </h1>
          <p className="text-sm text-[#606060] break-words">{mod.name}</p>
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
      {success && <Alert variant="success">{success}</Alert>}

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
            <div className="rounded-[12px] border border-[#E8E8E8] bg-[#F5F6FA] p-2.5 sm:p-3.5">
              <p className="text-[11px] sm:text-xs font-semibold text-[#606060] leading-tight">
                Total de Inscritos
              </p>
              <p className="mt-1 text-xl sm:text-2xl font-bold text-[#202224] tabular-nums">
                {counts.totalEnrollments}
              </p>
            </div>
            <div className="rounded-[12px] border border-[#E8E8E8] bg-[#F5F6FA] p-2.5 sm:p-3.5">
              <p className="text-[11px] sm:text-xs font-semibold text-[#606060] leading-tight">
                Já Emitidos
              </p>
              <p className="mt-1 text-xl sm:text-2xl font-bold text-[#00B69B] tabular-nums">
                {counts.generatedCount}
              </p>
            </div>
            <div className="rounded-[12px] border border-[#E8E8E8] bg-[#F5F6FA] p-2.5 sm:p-3.5">
              <p className="text-[11px] sm:text-xs font-semibold text-[#606060] leading-tight">
                Pendentes
              </p>
              <p className="mt-1 text-xl sm:text-2xl font-bold text-[#D97706] tabular-nums">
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

            {!isRunning && isSuperAdmin && counts.generatedCount > 0 && (
              <Button
                variant="outline"
                disabled={submitting || deletingModuleCerts}
                onClick={() => setConfirmDeleteModuleCertsOpen(true)}
                className="w-full sm:w-auto text-[#EF3826] border-[#EF3826]/30 hover:bg-[#EF3826]/10"
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                Excluir Certificados do Módulo ({counts.generatedCount})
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
                          : latestBatch.status === "CANCELLED"
                            ? "warning"
                            : "brand"
                    }
                  >
                    {BATCH_STATUS_LABEL[latestBatch.status] ?? latestBatch.status}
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

              {isRunning && (
                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 pt-2 border-t border-slate-200">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={cancelling}
                    onClick={() => void handleCancelBatch(false)}
                    className="w-full sm:w-auto"
                  >
                    <Ban className="h-4 w-4 shrink-0" />
                    {cancelling ? "Cancelando..." : "Cancelar Geração"}
                  </Button>
                  {isSuperAdmin && (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={cancelling}
                      onClick={() => setConfirmCancelAndDeleteOpen(true)}
                      className="w-full sm:w-auto"
                    >
                      <Trash2 className="h-4 w-4 shrink-0" />
                      Cancelar e Apagar Geração
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={confirmCancelAndDeleteOpen}
        onClose={() => setConfirmCancelAndDeleteOpen(false)}
        onConfirm={() => handleCancelBatch(true)}
        title="Cancelar e Apagar Geração"
        description="O processamento em andamento será interrompido imediatamente e todos os certificados já emitidos por este lote serão apagados do banco e do armazenamento."
        confirmLabel="Cancelar e Apagar"
        loading={cancelling}
      />

      <ConfirmDialog
        open={confirmDeleteModuleCertsOpen}
        onClose={() => setConfirmDeleteModuleCertsOpen(false)}
        onConfirm={executeDeleteModuleCertificates}
        title="Excluir Certificados do Módulo"
        description={`Todos os ${counts.generatedCount} certificados emitidos para "${mod.name}" e seus PDFs serão excluídos permanentemente.`}
        confirmLabel="Excluir Certificados"
        confirmText="EXCLUIR"
        loading={deletingModuleCerts}
      />
    </div>
  );
}
