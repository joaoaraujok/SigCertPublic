"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  XCircle,
} from "lucide-react";
import {
  Alert,
  Badge,
  Button,
  Card,
  Input,
  Select,
} from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAdminSession } from "@/components/admin/AdminContext";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

interface ModuleSummary {
  id: string;
  code: string;
  name: string;
}

interface ParticipantRecord {
  id: string;
  fullName: string;
  cpf: string;
  cpfFormatted: string;
  email: string | null;
  enrollments: Array<{
    id: string;
    module: { id: string; code: string; name: string };
    certificate: {
      id: string;
      validationCode: string;
      status: string;
    } | null;
  }>;
}

interface PreviewResponse {
  module: { id: string; name: string };
  summary: {
    totalRows: number;
    validCount: number;
    invalidCount: number;
    duplicateInFileCount: number;
    newParticipantsCount: number;
    reusedParticipantsCount: number;
    alreadyEnrolledCount: number;
  };
  validRows: Array<{
    rowNumber: number;
    fullName: string;
    cpf: string;
    cpfFormatted: string;
    email: string | null;
    existsInDatabase: boolean;
    alreadyEnrolledInModule: boolean;
  }>;
  invalidRows: Array<{
    rowNumber: number;
    fullName: string;
    rawCpf: string;
    reason: string;
  }>;
  duplicateRows: Array<{
    rowNumber: number;
    fullName: string;
    cpf: string;
    reason: string;
  }>;
}

export default function AdminParticipantsPage() {
  const { isSuperAdmin } = useAdminSession();
  const [modules, setModules] = useState<ModuleSummary[]>([]);
  const [participants, setParticipants] = useState<ParticipantRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebouncedValue(searchQuery, 300);
  const [filterModuleId, setFilterModuleId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ParticipantRecord | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Cadastro manual
  const [showManual, setShowManual] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualCpf, setManualCpf] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [manualModuleId, setManualModuleId] = useState("");
  const [savingManual, setSavingManual] = useState(false);

  // Importação
  const [showImport, setShowImport] = useState(false);
  const [importModuleId, setImportModuleId] = useState("");
  const [importFile, setImportFile] = useState<File | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [previewData, setPreviewData] = useState<PreviewResponse | null>(null);

  const loadModules = useCallback(async () => {
    const res = await fetch("/api/admin/modules?compact=1");
    if (res.ok) {
      const json = (await res.json()) as { modules?: ModuleSummary[] };
      const list = json.modules ?? [];
      setModules(list);
      if (list.length > 0 && !importModuleId) {
        setImportModuleId(list[0].id);
      }
    }
  }, [importModuleId]);

  const loadParticipants = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: "25",
        });
        if (debouncedSearch.trim()) params.set("q", debouncedSearch.trim());
        if (filterModuleId) params.set("moduleId", filterModuleId);

        const res = await fetch(`/api/admin/participants?${params.toString()}`, {
          signal,
        });
        const json = (await res.json()) as {
          participants?: ParticipantRecord[];
          total?: number;
          error?: string;
        };
        if (!res.ok) {
          setError(json.error || "Erro ao carregar pessoas.");
          return;
        }
        setParticipants(json.participants ?? []);
        setTotal(json.total ?? 0);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setError("Falha de conexão ao listar participantes.");
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [page, debouncedSearch, filterModuleId],
  );

  useEffect(() => {
    void loadModules();
  }, [loadModules]);

  useEffect(() => {
    const controller = new AbortController();
    void loadParticipants(controller.signal);
    return () => controller.abort();
  }, [loadParticipants]);

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSavingManual(true);
    try {
      const res = await fetch("/api/admin/participants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: manualName,
          cpf: manualCpf,
          email: manualEmail,
          moduleId: manualModuleId,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Erro ao salvar participante.");
        return;
      }
      setManualName("");
      setManualCpf("");
      setManualEmail("");
      setShowManual(false);
      setSuccess("Participante cadastrado/vinculado com sucesso.");
      await loadParticipants();
    } catch {
      setError("Falha ao salvar participante.");
    } finally {
      setSavingManual(false);
    }
  }

  async function handlePreviewImport(e: React.FormEvent) {
    e.preventDefault();
    if (!importModuleId) {
      setError("Selecione o módulo de destino da importação.");
      return;
    }
    if (!importFile) {
      setError("Selecione uma planilha .xlsx ou .csv.");
      return;
    }

    setError(null);
    setSuccess(null);
    setPreviewing(true);
    setPreviewData(null);

    try {
      const formData = new FormData();
      formData.append("file", importFile);
      const res = await fetch(
        `/api/admin/modules/${importModuleId}/import/preview`,
        {
          method: "POST",
          body: formData,
        },
      );
      const json = (await res.json()) as PreviewResponse & { error?: string };
      if (!res.ok) {
        setError(json.error || "Falha na pré-validação da planilha.");
        return;
      }
      setPreviewData(json);
    } catch {
      setError("Erro ao enviar planilha para pré-validação.");
    } finally {
      setPreviewing(false);
    }
  }

  async function handleConfirmImport() {
    if (!previewData || previewData.validRows.length === 0) return;
    setConfirming(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/admin/modules/${previewData.module.id}/import/confirm`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rows: previewData.validRows.map((r) => ({
              fullName: r.fullName,
              cpf: r.cpf,
              email: r.email,
            })),
          }),
        },
      );
      const json = (await res.json()) as {
        importedTotal?: number;
        createdParticipants?: number;
        reusedParticipants?: number;
        createdEnrollments?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || "Erro ao confirmar importação.");
        return;
      }

      setSuccess(
        `Importação concluída: ${json.importedTotal} registros processados (${json.createdParticipants} novos cadastros, ${json.reusedParticipants} reaproveitados por CPF, ${json.createdEnrollments} novas matrículas).`,
      );
      setPreviewData(null);
      setImportFile(null);
      setShowImport(false);
      await loadParticipants();
    } catch {
      setError("Erro de conexão ao confirmar importação.");
    } finally {
      setConfirming(false);
    }
  }

  async function executeDeleteSingle() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/admin/participants/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Não foi possível excluir o participante.");
        return;
      }
      const deletedName = deleteTarget.fullName;
      setDeleteTarget(null);
      setSuccess(`Participante "${deletedName}" excluído com sucesso.`);
      if (participants.length === 1 && page > 1) {
        setPage((p) => Math.max(1, p - 1));
      } else {
        await loadParticipants();
      }
    } catch {
      setError("Falha de conexão ao excluir participante.");
    } finally {
      setDeleting(false);
    }
  }

  async function executeDeleteAll() {
    setDeleting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/admin/participants", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "EXCLUIR_TODAS_PESSOAS" }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        deletedParticipants?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || "Não foi possível excluir todos os participantes.");
        return;
      }
      setConfirmDeleteAll(false);
      setSuccess(
        `Todos os participantes foram excluídos (${json.deletedParticipants ?? 0} removidos).`,
      );
      setPage(1);
      await loadParticipants();
    } catch {
      setError("Falha de conexão ao excluir todos os participantes.");
    } finally {
      setDeleting(false);
    }
  }

  const exportModuleTarget = filterModuleId || importModuleId;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[24px] sm:text-[30px] font-bold tracking-tight text-[#202224]">
            Pessoas & Importação de Planilhas
          </h1>
          <p className="mt-1 text-sm text-[#606060]">
            Cadastre participantes manualmente, importe planilhas com
            pré-validação e deduplicação por CPF ou exporte códigos emitidos.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
          {exportModuleTarget && (
            <a href={`/api/admin/modules/${exportModuleTarget}/export`} className="w-full sm:w-auto">
              <Button variant="outline" size="sm" className="w-full sm:w-auto">
                <Download className="h-4 w-4 shrink-0" />
                Exportar .xlsx do Módulo
              </Button>
            </a>
          )}
          <Button
            variant="outline"
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => {
              setShowImport((v) => !v);
              setShowManual(false);
            }}
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0" />
            Importar Planilha
          </Button>
          <Button
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => {
              setShowManual((v) => !v);
              setShowImport(false);
            }}
          >
            <UserPlus className="h-4 w-4 shrink-0" />
            Novo Participante
          </Button>
          {isSuperAdmin && total > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="w-full sm:w-auto text-[#EF3826] border-[#EF3826]/30 hover:bg-[#EF3826]/10"
              onClick={() => setConfirmDeleteAll(true)}
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              Excluir Todas
            </Button>
          )}
        </div>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {showManual && (
        <Card className="p-4 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Cadastro Manual de Participante
          </h2>
          <form
            onSubmit={handleManualSubmit}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome Completo
              </label>
              <Input
                required
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Nome completo sem abreviações"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                CPF
              </label>
              <Input
                required
                value={manualCpf}
                onChange={(e) => setManualCpf(e.target.value)}
                placeholder="000.000.000-00"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                E-mail (opcional)
              </label>
              <Input
                type="email"
                value={manualEmail}
                onChange={(e) => setManualEmail(e.target.value)}
                placeholder="participante@exemplo.com"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Vincular ao Módulo (opcional)
              </label>
              <Select
                value={manualModuleId}
                onChange={(e) => setManualModuleId(e.target.value)}
              >
                <option value="">Apenas cadastrar sem vincular</option>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} — {m.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="sm:col-span-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-end justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowManual(false)}
                className="w-full sm:w-auto"
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={savingManual} className="w-full sm:w-auto">
                <Plus className="h-4 w-4" />
                {savingManual ? "Salvando..." : "Salvar Participante"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {showImport && (
        <Card className="p-4 sm:p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Importar Participantes (.xlsx ou .csv)
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              A planilha deve conter as colunas{" "}
              <strong>Nome completo</strong>, <strong>CPF</strong> e
              opcionalmente <strong>E-mail</strong>. Zeros à esquerda no CPF são
              preservados automaticamente.
            </p>
          </div>

          <form
            onSubmit={handlePreviewImport}
            className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Módulo de Destino
              </label>
              <Select
                value={importModuleId}
                onChange={(e) => setImportModuleId(e.target.value)}
              >
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} — {m.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Arquivo (.xlsx / .csv)
              </label>
              <input
                type="file"
                accept=".xlsx,.csv"
                onChange={(e) =>
                  setImportFile(e.target.files?.[0] ?? null)
                }
                className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-slate-50 file:px-3 file:py-2 file:text-xs file:font-medium hover:file:bg-slate-100"
              />
            </div>

            <div>
              <Button type="submit" disabled={previewing} className="w-full">
                <Upload className="h-4 w-4" />
                {previewing ? "Analisando..." : "Pré-validar Planilha"}
              </Button>
            </div>
          </form>

          {previewData && (
            <div className="space-y-4 border-t border-slate-200 pt-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Válidas</p>
                  <p className="text-xl font-bold text-emerald-700 tabular-nums">
                    {previewData.summary.validCount}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Novos / Reaproveitados</p>
                  <p className="text-xl font-bold text-brand-700 tabular-nums">
                    {previewData.summary.newParticipantsCount} /{" "}
                    {previewData.summary.reusedParticipantsCount}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Duplicadas no arquivo</p>
                  <p className="text-xl font-bold text-amber-700 tabular-nums">
                    {previewData.summary.duplicateInFileCount}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Linhas inválidas</p>
                  <p className="text-xl font-bold text-red-700 tabular-nums">
                    {previewData.summary.invalidCount}
                  </p>
                </div>
              </div>

              {previewData.invalidRows.length > 0 && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-4">
                  <p className="text-xs font-semibold text-red-900 mb-2 flex items-center gap-1.5">
                    <XCircle className="h-4 w-4" />
                    Linhas ignoradas por erro ({previewData.invalidRows.length})
                  </p>
                  <div className="max-h-40 overflow-y-auto space-y-1 text-xs text-red-800">
                    {previewData.invalidRows.map((row) => (
                      <p key={`${row.rowNumber}-${row.rawCpf}`}>
                        Linha {row.rowNumber}:{" "}
                        <strong>{row.fullName || "(sem nome)"}</strong> — CPF{" "}
                        <code className="font-mono">{row.rawCpf || "vazio"}</code>{" "}
                        ({row.reason})
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {previewData.duplicateRows.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                  <p className="text-xs font-semibold text-amber-900 mb-2">
                    CPFs duplicados na planilha (apenas a 1ª ocorrência será
                    importada): {previewData.duplicateRows.length}
                  </p>
                  <div className="max-h-32 overflow-y-auto space-y-1 text-xs text-amber-800">
                    {previewData.duplicateRows.map((row) => (
                      <p key={`${row.rowNumber}-${row.cpf}`}>
                        Linha {row.rowNumber}: {row.fullName} ({row.cpf})
                      </p>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewData(null)}
                  className="w-full sm:w-auto"
                >
                  Descartar
                </Button>
                <Button
                  type="button"
                  disabled={
                    confirming || previewData.summary.validCount === 0
                  }
                  onClick={handleConfirmImport}
                  className="w-full sm:w-auto"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {confirming
                    ? "Importando..."
                    : `Confirmar Importação (${previewData.summary.validCount} válidos)`}
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      <Card className="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por nome, CPF ou e-mail..."
              className="pl-9"
            />
          </div>
          <div className="sm:w-72">
            <Select
              value={filterModuleId}
              onChange={(e) => {
                setFilterModuleId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos os módulos</option>
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} — {m.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {/* Lista em cards no mobile */}
        <div className="md:hidden space-y-3">
          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Carregando participantes...
            </p>
          ) : participants.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Nenhum participante encontrado.
            </p>
          ) : (
            participants.map((p) => (
              <div
                key={p.id}
                className="rounded-[12px] border border-[#E8E8E8] bg-[#F5F6FA]/60 p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-[#202224] break-words">
                      {p.fullName}
                    </p>
                    <p className="font-mono text-xs text-[#606060] mt-0.5">
                      {p.cpfFormatted}
                    </p>
                    {p.email && (
                      <p className="text-xs text-[#606060] break-all mt-0.5">
                        {p.email}
                      </p>
                    )}
                  </div>
                  {isSuperAdmin && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(p)}
                      className="text-[#EF3826] hover:bg-[#EF3826]/10 shrink-0"
                      aria-label={`Remover ${p.fullName}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {p.enrollments.length === 0 ? (
                    <span className="text-xs text-slate-400">Sem vínculo</span>
                  ) : (
                    p.enrollments.map((enr) => (
                      <Badge
                        key={enr.id}
                        variant={
                          enr.certificate
                            ? enr.certificate.status === "VALID"
                              ? "success"
                              : "danger"
                            : "neutral"
                        }
                      >
                        {enr.module.code}
                        {enr.certificate
                          ? ` (${enr.certificate.validationCode})`
                          : " (Pendente)"}
                      </Badge>
                    ))
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F1F4F9] text-xs font-bold text-[#202224]">
                <th className="py-3 pl-4 pr-4 rounded-l-[10px]">Nome Completo</th>
                <th className="py-3 px-4">CPF</th>
                <th className="py-3 px-4">E-mail</th>
                <th className="py-3 px-4">Módulos / Status</th>
                <th className="py-3 pl-4 pr-4 text-right rounded-r-[10px]">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#606060]">
                    Carregando participantes...
                  </td>
                </tr>
              ) : participants.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#606060]">
                    Nenhum participante encontrado.
                  </td>
                </tr>
              ) : (
                participants.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F5F6FA]/70">
                    <td className="py-3.5 pl-4 pr-4 font-semibold text-[#202224]">
                      {p.fullName}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#606060]">
                      {p.cpfFormatted}
                    </td>
                    <td className="py-3.5 px-4 text-[#606060] text-xs">
                      {p.email || "—"}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        {p.enrollments.length === 0 ? (
                          <span className="text-xs text-slate-400">
                            Sem vínculo
                          </span>
                        ) : (
                          p.enrollments.map((enr) => (
                            <Badge
                              key={enr.id}
                              variant={
                                enr.certificate
                                  ? enr.certificate.status === "VALID"
                                    ? "success"
                                    : "danger"
                                  : "neutral"
                              }
                            >
                              {enr.module.code}
                              {enr.certificate
                                ? ` (${enr.certificate.validationCode})`
                                : " (Pendente)"}
                            </Badge>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 pl-4 pr-4 text-right">
                      {isSuperAdmin ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteTarget(p)}
                          className="text-[#EF3826] hover:bg-[#EF3826]/10"
                          aria-label={`Remover ${p.fullName}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <span className="tabular-nums">Total: {total} participantes</span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Anterior
            </Button>
            <span className="tabular-nums">Página {page}</span>
            <Button
              variant="outline"
              size="sm"
              disabled={page * 25 >= total}
              onClick={() => setPage((p) => p + 1)}
            >
              Próxima
            </Button>
          </div>
        </div>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={executeDeleteSingle}
        title="Excluir Participante"
        description={
          deleteTarget
            ? `Tem certeza que deseja excluir "${deleteTarget.fullName}" (CPF ${deleteTarget.cpfFormatted})? Todas as matrículas e certificados emitidos para esta pessoa serão removidos permanentemente.`
            : ""
        }
        confirmLabel="Excluir Participante"
        loading={deleting}
      />

      <ConfirmDialog
        open={confirmDeleteAll}
        onClose={() => setConfirmDeleteAll(false)}
        onConfirm={executeDeleteAll}
        title="Excluir Todas as Pessoas"
        description={`Atenção: esta ação excluirá permanentemente todos os ${total} participantes cadastrados, além de todas as matrículas e certificados emitidos vinculados a eles.`}
        confirmLabel="Excluir Todas"
        confirmText="EXCLUIR"
        loading={deleting}
      />
    </div>
  );
}
