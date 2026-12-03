"use client";

import React, { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Download,
  Paintbrush,
  Play,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { Alert, Badge, Button, Card, Input } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAdminSession } from "@/components/admin/AdminContext";
import { PeriodSelector } from "@/components/admin/PeriodSelector";
import {
  formatPeriodLabel,
  isValidPeriodRange,
  parsePeriodLabel,
  type PeriodRange,
} from "@/lib/period";
import { groupSyllabusItems } from "@/lib/syllabus";

interface SyllabusRowForm {
  contentType: string;
  contentName: string;
  hours: number;
}

interface ModuleDetail {
  id: string;
  code: string;
  name: string;
  periodLabel: string;
  startMonth: number | null;
  startYear: number | null;
  endMonth: number | null;
  endYear: number | null;
  workloadHours: number;
  validationPrefix: string;
  validationYear: number;
  syllabusItems: Array<{
    id: string;
    order: number;
    contentType: string;
    contentName: string;
    hours: number;
  }>;
  _count: { enrollments: number };
}

export default function EditModulePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { isSuperAdmin } = useAdminSession();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const currentYear = new Date().getFullYear();
  const [periodRange, setPeriodRange] = useState<PeriodRange>({
    startMonth: 1,
    startYear: currentYear,
    endMonth: 12,
    endYear: currentYear,
  });
  const [workloadHours, setWorkloadHours] = useState(48);
  const [validationPrefix, setValidationPrefix] = useState("ARAPIRACA");
  const [validationYear, setValidationYear] = useState(2026);
  const [enrollmentsCount, setEnrollmentsCount] = useState(0);
  const [items, setItems] = useState<SyllabusRowForm[]>([]);

  const loadModule = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/modules/${id}`);
      const json = (await res.json()) as {
        module?: ModuleDetail;
        error?: string;
      };
      if (!res.ok || !json.module) {
        setError(json.error || "Módulo não encontrado.");
        return;
      }
      const m = json.module;
      setCode(m.code);
      setName(m.name);
      if (m.startMonth && m.startYear && m.endMonth && m.endYear) {
        setPeriodRange({
          startMonth: m.startMonth,
          startYear: m.startYear,
          endMonth: m.endMonth,
          endYear: m.endYear,
        });
      } else {
        setPeriodRange(parsePeriodLabel(m.periodLabel));
      }
      setWorkloadHours(m.workloadHours);
      setValidationPrefix(m.validationPrefix);
      setValidationYear(m.validationYear);
      setEnrollmentsCount(m._count.enrollments);
      setItems(
        m.syllabusItems.map((s) => ({
          contentType: s.contentType,
          contentName: s.contentName,
          hours: s.hours,
        })),
      );
    } catch {
      setError("Erro ao carregar dados do módulo.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadModule();
  }, [loadModule]);

  const totalHoursSum = useMemo(
    () => items.reduce((acc, row) => acc + (Number(row.hours) || 0), 0),
    [items],
  );

  const groupedPreview = useMemo(
    () =>
      groupSyllabusItems(
        items.map((item, idx) => ({
          order: idx + 1,
          contentType: item.contentType,
          contentName: item.contentName,
          hours: Number(item.hours) || 0,
        })),
      ),
    [items],
  );

  function addRow() {
    setItems((prev) => [
      ...prev,
      { contentType: "MÓDULO I", contentName: "", hours: 4 },
    ]);
  }

  function removeRow(index: number) {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  }

  function moveRow(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  }

  function updateRow(
    index: number,
    field: keyof SyllabusRowForm,
    value: string | number,
  ) {
    setItems((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row)),
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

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

    if (items.length > 0 && totalHoursSum !== workloadHours) {
      setError(
        `A soma dos itens (${totalHoursSum}h) precisa ser igual à carga horária total do módulo (${workloadHours}h).`,
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/admin/modules/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          periodLabel: formatPeriodLabel(periodRange),
          startMonth: periodRange.startMonth,
          startYear: periodRange.startYear,
          endMonth: periodRange.endMonth,
          endYear: periodRange.endYear,
          workloadHours,
          validationPrefix,
          validationYear,
          syllabusItems: items.map((item, idx) => ({
            order: idx + 1,
            contentType: item.contentType,
            contentName: item.contentName,
            hours: Number(item.hours) || 0,
          })),
        }),
      });

      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Erro ao salvar alterações.");
        return;
      }

      setSuccess("Módulo e conteúdo programático salvos com sucesso.");
    } catch {
      setError("Falha de conexão ao salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function executeDeleteModule() {
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/modules/${id}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Não foi possível excluir o módulo.");
        return;
      }
      router.push("/admin/modulos");
    } catch {
      setError("Falha de conexão ao excluir módulo.");
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return <Card className="p-8 text-sm text-slate-600">Carregando módulo...</Card>;
  }

  const hoursMatch = items.length === 0 || totalHoursSum === workloadHours;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <Link
            href="/admin/modulos"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-brand-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar para Módulos
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[24px] sm:text-[30px] font-bold tracking-tight text-[#202224] break-words">
              {name || "Editar Módulo"}
            </h1>
            <Badge variant="brand">{code}</Badge>
          </div>
          <p className="text-sm text-[#606060] tabular-nums">
            {enrollmentsCount} participantes vinculados
          </p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
          <a href={`/api/admin/modules/${id}/export`} className="w-full sm:w-auto">
            <Button variant="outline" size="sm" className="w-full sm:w-auto">
              <Download className="h-4 w-4 shrink-0" />
              Exportar Planilha (.xlsx)
            </Button>
          </a>
          <Link href={`/admin/modulos/${id}/certificado`} className="w-full sm:w-auto">
            <Button variant="outline" size="sm" className="w-full sm:w-auto">
              <Paintbrush className="h-4 w-4 shrink-0" />
              Editor de Certificado
            </Button>
          </Link>
          <Link href={`/admin/modulos/${id}/gerar`} className="w-full sm:w-auto">
            <Button variant="secondary" size="sm" className="w-full sm:w-auto">
              <Play className="h-4 w-4 shrink-0" />
              Geração em Lote
            </Button>
          </Link>
          {isSuperAdmin && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmDeleteOpen(true)}
              className="w-full sm:w-auto text-[#EF3826] border-[#EF3826]/30 hover:bg-[#EF3826]/10"
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              Excluir Módulo
            </Button>
          )}
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <form onSubmit={handleSave} className="space-y-6">
        <Card className="p-4 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Dados do Módulo
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
            <div className="sm:col-span-2 lg:col-span-6">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome do Curso
              </label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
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
                onChange={(e) =>
                  setWorkloadHours(Number.parseInt(e.target.value, 10) || 0)
                }
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Prefixo de Validação
              </label>
              <Input
                required
                value={validationPrefix}
                onChange={(e) =>
                  setValidationPrefix(e.target.value.toUpperCase())
                }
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
                onChange={(e) =>
                  setValidationYear(
                    Number.parseInt(e.target.value, 10) || 2026,
                  )
                }
              />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Conteúdo Programático (Verso do Certificado)
              </h2>
              <p className="text-xs text-slate-600">
                Linhas consecutivas com o mesmo &ldquo;Tipo de Conteúdo&rdquo;
                (ex.: SEMINÁRIO) serão agrupadas automaticamente no PDF.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <Badge variant={hoursMatch ? "success" : "danger"}>
                Soma: {totalHoursSum}h / Meta: {workloadHours}h
              </Badge>
              <Button type="button" variant="outline" size="sm" onClick={addRow}>
                <Plus className="h-4 w-4" />
                Adicionar Linha
              </Button>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
              Nenhum item programático adicionado. Clique em &ldquo;Adicionar
              Linha&rdquo; para montar a grade do verso.
            </div>
          ) : (
            <div className="space-y-3 sm:space-y-2.5">
              {items.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                >
                  <div className="sm:col-span-1 flex items-center justify-between sm:justify-start gap-1">
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-xs text-slate-500 w-5">
                        {idx + 1}.
                      </span>
                      <button
                        type="button"
                        onClick={() => moveRow(idx, -1)}
                        disabled={idx === 0}
                        className="p-2 sm:p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                        title="Mover para cima"
                        aria-label={`Mover linha ${idx + 1} para cima`}
                      >
                        <ArrowUp className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveRow(idx, 1)}
                        disabled={idx === items.length - 1}
                        className="p-2 sm:p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                        title="Mover para baixo"
                        aria-label={`Mover linha ${idx + 1} para baixo`}
                      >
                        <ArrowDown className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      </button>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeRow(idx)}
                      className="sm:hidden text-red-600 hover:bg-red-50"
                      aria-label="Remover linha"
                    >
                      <Trash2 className="h-4 w-4" />
                      Remover
                    </Button>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block sm:hidden text-[11px] font-medium text-slate-600 mb-1">
                      Tipo de Conteúdo
                    </label>
                    <Input
                      required
                      value={row.contentType}
                      onChange={(e) =>
                        updateRow(idx, "contentType", e.target.value)
                      }
                      placeholder="Ex.: MÓDULO I ou SEMINÁRIO"
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label className="block sm:hidden text-[11px] font-medium text-slate-600 mb-1">
                      Temática abordada
                    </label>
                    <Input
                      required
                      value={row.contentName}
                      onChange={(e) =>
                        updateRow(idx, "contentName", e.target.value)
                      }
                      placeholder="Temática abordada"
                    />
                  </div>

                  <div className="sm:col-span-1">
                    <label className="block sm:hidden text-[11px] font-medium text-slate-600 mb-1">
                      Carga Horária (h)
                    </label>
                    <Input
                      type="number"
                      min={1}
                      required
                      value={row.hours}
                      onChange={(e) =>
                        updateRow(
                          idx,
                          "hours",
                          Number.parseInt(e.target.value, 10) || 0,
                        )
                      }
                    />
                  </div>

                  <div className="hidden sm:flex sm:col-span-1 justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeRow(idx)}
                      className="text-red-600 hover:bg-red-50"
                      aria-label="Remover linha"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {groupedPreview.rows.length > 0 && (
            <div className="pt-3">
              <p className="text-xs font-medium text-slate-600 mb-2">
                Pré-visualização do agrupamento no verso:
              </p>
              <div className="overflow-x-auto rounded-lg border border-slate-300">
                <table className="w-full min-w-[460px] border-collapse text-xs">
                  <thead>
                    <tr className="bg-brand-600 text-white uppercase">
                      <th className="border border-slate-300 px-3 py-2 text-center w-1/4">
                        Módulos
                      </th>
                      <th className="border border-slate-300 px-3 py-2 text-left">
                        Temática
                      </th>
                      <th className="border border-slate-300 px-3 py-2 text-center w-28">
                        Carga Horária
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white">
                    {groupedPreview.rows.map((r, i) => (
                      <tr key={i}>
                        {r.isFirstInGroup && (
                          <td
                            rowSpan={r.rowSpan}
                            className="border border-slate-300 px-3 py-2 text-center font-bold uppercase align-middle"
                          >
                            {r.contentType}
                          </td>
                        )}
                        <td className="border border-slate-300 px-3 py-2">
                          {r.contentName}
                        </td>
                        <td className="border border-slate-300 px-3 py-2 text-center tabular-nums">
                          {r.hours} h
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 font-bold">
                      <td
                        colSpan={2}
                        className="border border-slate-300 px-3 py-2 text-right uppercase"
                      >
                        Total
                      </td>
                      <td className="border border-slate-300 px-3 py-2 text-center tabular-nums">
                        {groupedPreview.totalHours} h
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              disabled={saving || !hoursMatch}
              className="w-full sm:w-auto"
            >
              <Save className="h-4 w-4" />
              {saving ? "Salvando..." : "Salvar Alterações"}
            </Button>
          </div>
        </Card>
      </form>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={executeDeleteModule}
        title="Excluir Módulo"
        description={`Tem certeza que deseja excluir o módulo "${name}" (${code})? Todo o conteúdo programático, layout, matrículas e certificados emitidos serão removidos permanentemente.`}
        confirmLabel="Excluir Módulo"
        loading={deleting}
      />
    </div>
  );
}
