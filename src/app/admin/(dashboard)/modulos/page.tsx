"use client";

import React, { useCallback, useEffect, useState } from "react";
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
import { useAdminSession } from "@/components/admin/AdminContext";
import { PeriodSelector } from "@/components/admin/PeriodSelector";
import {
  formatPeriodLabel,
  isValidPeriodRange,
  type PeriodRange,
} from "@/lib/period";

interface ModuleItem {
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

export default function AdminModulesPage() {
  const { isSuperAdmin } = useAdminSession();
  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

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
    setLoading(true);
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
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadModules();
  }, [loadModules]);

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

  async function handleDelete(id: string, modName: string) {
    if (
      !window.confirm(
        `Excluir o módulo "${modName}"? Isso removerá matrículas, conteúdo programático e certificados vinculados.`,
      )
    ) {
      return;
    }

    const res = await fetch(`/api/admin/modules/${id}`, { method: "DELETE" });
    if (res.ok) {
      await loadModules();
    } else {
      setError("Não foi possível excluir o módulo.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Módulos e Conteúdo Programático
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cadastre formações, configure a grade programática, edite o layout
            do certificado e gere PDFs em lote.
          </p>
        </div>

        <Button onClick={() => setShowCreate((v) => !v)} className="w-full sm:w-auto shrink-0">
          <Plus className="h-4 w-4" />
          Novo Módulo
        </Button>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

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

      {loading ? (
        <div className="grid gap-4">
          {[1, 2].map((n) => (
            <Card key={n} className="p-4 sm:p-6 animate-pulse h-32 bg-slate-100" />
          ))}
        </div>
      ) : modules.length === 0 ? (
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

                  <h2 className="text-base sm:text-lg font-bold text-slate-900 break-words">
                    {mod.name}
                  </h2>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-slate-600 tabular-nums">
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
                      onClick={() => handleDelete(mod.id, mod.name)}
                      aria-label={`Excluir ${mod.name}`}
                      className="w-full sm:w-auto text-red-600 hover:bg-red-50 hover:text-red-700"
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
    </div>
  );
}
