"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Clock,
  FileText,
  Layers,
  Paintbrush,
  Play,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { Alert, Badge, Button, Card, Input } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAdminSession } from "@/components/admin/AdminContext";
import { PeriodSelector } from "@/components/admin/PeriodSelector";
import {
  formatPeriodLabel,
  isValidPeriodRange,
  type PeriodRange,
} from "@/lib/period";

export interface ModuleItem {
  id: string;
  code: string;
  name: string;
  periodLabel: string;
  workloadHours: number;
  validationPrefix: string;
  validationYear: number;
  issuedCount: number;
  template: {
    id: string;
    frontImageKey: string;
    backImageKey: string;
  } | null;
  _count: {
    enrollments: number;
    syllabusItems: number;
  };
}

export function ModulesClient({
  initialModules,
}: {
  initialModules: ModuleItem[];
}) {
  const { isSuperAdmin } = useAdminSession();
  const [modules, setModules] = useState<ModuleItem[]>(initialModules);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ModuleItem | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [name, setName] = useState("");
  const currentYear = new Date().getFullYear();
  const [periodRange, setPeriodRange] = useState<PeriodRange>({
    startMonth: 2,
    startYear: currentYear,
    endMonth: 11,
    endYear: currentYear,
  });
  const [workloadHours, setWorkloadHours] = useState("48");
  const [validationPrefix, setValidationPrefix] = useState("ARAPIRACA");
  const [validationYear, setValidationYear] = useState(
    String(new Date().getFullYear()),
  );
  const [creating, setCreating] = useState(false);

  const loadModules = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/admin/modules");
      const json = (await res.json()) as {
        modules?: ModuleItem[];
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || "Erro ao carregar módulos.");
        return;
      }
      setModules(json.modules ?? []);
    } catch {
      setError("Falha de conexão ao carregar módulos.");
    }
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (
      !isValidPeriodRange(
        periodRange.startMonth,
        periodRange.startYear,
        periodRange.endMonth,
        periodRange.endYear,
      )
    ) {
      setError("O mês/ano de término não pode ser anterior ao início.");
      return;
    }

    setCreating(true);
    setError(null);

    try {
      const res = await fetch("/api/admin/modules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          periodLabel: formatPeriodLabel(periodRange),
          startMonth: periodRange.startMonth,
          startYear: periodRange.startYear,
          endMonth: periodRange.endMonth,
          endYear: periodRange.endYear,
          workloadHours: Number.parseInt(workloadHours, 10),
          validationPrefix,
          validationYear: Number.parseInt(validationYear, 10),
          syllabusItems: [],
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Erro ao cadastrar módulo.");
        return;
      }
      setName("");
      setWorkloadHours("48");
      setShowCreate(false);
      await loadModules();
    } catch {
      setError("Falha ao criar módulo.");
    } finally {
      setCreating(false);
    }
  }

  async function executeDeleteSingle() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/admin/modules/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Não foi possível excluir o módulo.");
        return;
      }
      const deletedName = deleteTarget.name;
      setDeleteTarget(null);
      setSuccess(`Módulo "${deletedName}" excluído com sucesso.`);
      await loadModules();
    } catch {
      setError("Falha de conexão ao excluir módulo.");
    } finally {
      setDeleting(false);
    }
  }

  async function executeDeleteAll() {
    setDeleting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/admin/modules", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "EXCLUIR_TODOS_MODULOS" }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        deletedModules?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || "Não foi possível excluir todos os módulos.");
        return;
      }
      setConfirmDeleteAll(false);
      setSuccess(
        `Todos os módulos foram excluídos (${json.deletedModules ?? 0} removidos).`,
      );
      await loadModules();
    } catch {
      setError("Falha de conexão ao excluir todos os módulos.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[24px] sm:text-[30px] font-bold tracking-tight text-[#202224]">
            Módulos e Conteúdo Programático
          </h1>
          <p className="mt-1 text-sm text-[#606060]">
            Cadastre formações, configure a grade programática, edite o layout
            do certificado e gere PDFs em lote.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto shrink-0">
          {isSuperAdmin && modules.length > 0 && (
            <Button
              variant="outline"
              onClick={() => setConfirmDeleteAll(true)}
              className="w-full sm:w-auto text-[#EF3826] border-[#EF3826]/30 hover:bg-[#EF3826]/10"
            >
              <Trash2 className="h-4 w-4" />
              Excluir Todos
            </Button>
          )}
          <Button
            onClick={() => setShowCreate((v) => !v)}
            className="w-full sm:w-auto shrink-0"
          >
            <Plus className="h-4 w-4" />
            Novo Módulo
          </Button>
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {showCreate && (
        <Card className="p-4 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Cadastrar Novo Módulo
          </h2>
          <form
            onSubmit={handleCreate}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4"
          >
            <div className="sm:col-span-2 lg:col-span-6">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome do Curso / Módulo
              </label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Formação Continuada em Educação Inclusiva"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-6">
              <PeriodSelector value={periodRange} onChange={setPeriodRange} />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Carga Horária Total (h)
              </label>
              <Input
                type="number"
                min={1}
                required
                value={workloadHours}
                onChange={(e) => setWorkloadHours(e.target.value)}
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Prefixo do Código
              </label>
              <Input
                required
                value={validationPrefix}
                onChange={(e) =>
                  setValidationPrefix(e.target.value.toUpperCase())
                }
                placeholder="ARAPIRACA"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Ano de Emissão
              </label>
              <Input
                type="number"
                min={2000}
                max={2100}
                required
                value={validationYear}
                onChange={(e) => setValidationYear(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-6 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowCreate(false)}
                className="w-full sm:w-auto"
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={creating} className="w-full sm:w-auto">
                {creating ? "Salvando..." : "Criar Módulo"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {modules.length === 0 ? (
        <Card className="p-6 sm:p-10 text-center">
          <BookOpen className="h-10 w-10 text-slate-400 mx-auto" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            Nenhum módulo cadastrado
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Crie o primeiro módulo para cadastrar conteúdos programáticos e
            importar participantes.
          </p>
          <Button className="mt-4 w-full sm:w-auto" onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" />
            Cadastrar Primeiro Módulo
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4">
          {modules.map((mod) => (
            <Card key={mod.id} className="p-4 sm:p-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="brand">{mod.code}</Badge>
                    <span className="font-mono text-xs text-slate-500">
                      Padrão: {mod.validationPrefix}
                      {mod.validationYear}/XXXXXX
                    </span>
                    {mod.template?.frontImageKey &&
                    mod.template?.backImageKey ? (
                      <Badge variant="success">Template pronto</Badge>
                    ) : (
                      <Badge variant="warning">Template pendente</Badge>
                    )}
                  </div>

                  <h2 className="text-base sm:text-lg font-bold text-[#202224] break-words">
                    {mod.name}
                  </h2>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-[#606060] tabular-nums">
                    <span>{mod.periodLabel}</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-4 w-4 text-slate-400 shrink-0" />
                      {mod.workloadHours}h
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-4 w-4 text-slate-400 shrink-0" />
                      {mod._count.syllabusItems} itens programáticos
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-4 w-4 text-slate-400 shrink-0" />
                      {mod._count.enrollments} inscritos ({mod.issuedCount}{" "}
                      emitidos)
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
                  <Link href={`/admin/modulos/${mod.id}`} className="w-full sm:w-auto">
                    <Button variant="outline" size="sm" className="w-full sm:w-auto">
                      <FileText className="h-4 w-4 shrink-0" />
                      Dados & Conteúdo
                    </Button>
                  </Link>
                  <Link href={`/admin/modulos/${mod.id}/certificado`} className="w-full sm:w-auto">
                    <Button variant="outline" size="sm" className="w-full sm:w-auto">
                      <Paintbrush className="h-4 w-4 shrink-0" />
                      Editor Visual
                    </Button>
                  </Link>
                  <Link href={`/admin/modulos/${mod.id}/gerar`} className="w-full sm:w-auto">
                    <Button variant="secondary" size="sm" className="w-full sm:w-auto">
                      <Play className="h-4 w-4 shrink-0" />
                      Gerar Lote
                    </Button>
                  </Link>
                  {isSuperAdmin && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(mod)}
                      aria-label={`Excluir ${mod.name}`}
                      className="w-full sm:w-auto text-[#EF3826] hover:bg-[#EF3826]/10"
                    >
                      <Trash2 className="h-4 w-4 shrink-0" />
                      <span className="sm:hidden">Excluir</span>
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={executeDeleteSingle}
        title="Excluir Módulo"
        description={
          deleteTarget
            ? `Tem certeza que deseja excluir o módulo "${deleteTarget.name}" (${deleteTarget.code})? Isso removerá permanentemente conteúdo programático, matrículas, templates e certificados vinculados.`
            : ""
        }
        confirmLabel="Excluir Módulo"
        loading={deleting}
      />

      <ConfirmDialog
        open={confirmDeleteAll}
        onClose={() => setConfirmDeleteAll(false)}
        onConfirm={executeDeleteAll}
        title="Excluir Todos os Módulos"
        description={`Atenção: esta ação removerá todos os ${modules.length} módulos cadastrados, suas grades, layouts, matrículas e todos os certificados emitidos. Esta operação não pode ser desfeita.`}
        confirmLabel="Excluir Todos"
        confirmText="EXCLUIR"
        loading={deleting}
      />
    </div>
  );
}
