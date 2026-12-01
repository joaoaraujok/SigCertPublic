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
import { useAdminSession } from "@/components/admin/AdminContext";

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
  const [filterModuleId, setFilterModuleId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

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
    const res = await fetch("/api/admin/modules");
    if (res.ok) {
      const json = (await res.json()) as { modules?: ModuleSummary[] };
      const list = json.modules ?? [];
      setModules(list);
      if (list.length > 0 && !importModuleId) {
        setImportModuleId(list[0].id);
      }
    }
  }, [importModuleId]);

  const loadParticipants = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "25",
      });
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (filterModuleId) params.set("moduleId", filterModuleId);

      const res = await fetch(`/api/admin/participants?${params.toString()}`);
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
    } catch {
      setError("Falha de conexão ao listar participantes.");
    } finally {
      setLoading(false);
    }
  }, [page, searchQuery, filterModuleId]);

  useEffect(() => {
    void loadModules();
  }, [loadModules]);

  useEffect(() => {
    void loadParticipants();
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

  async function handleDelete(id: string, name: string) {
    if (!window.confirm(`Remover "${name}" e suas matrículas/certificados?`)) {
      return;
    }
    const res = await fetch(`/api/admin/participants/${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadParticipants();
    } else {
      setError("Não foi possível excluir o participante.");
    }
  }

  const exportModuleTarget = filterModuleId || importModuleId;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Pessoas & Importação de Planilhas
          </h1>
          <p className="mt-1 text-sm text-slate-600">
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
                className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 break-words">
                      {p.fullName}
                    </p>
                    <p className="font-mono text-xs text-slate-600 mt-0.5">
                      {p.cpfFormatted}
                    </p>
                    {p.email && (
                      <p className="text-xs text-slate-600 break-all mt-0.5">
                        {p.email}
                      </p>
                    )}
                  </div>
                  {isSuperAdmin && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(p.id, p.fullName)}
                      className="text-red-600 hover:bg-red-50 shrink-0"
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
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-3 pr-4">Nome Completo</th>
                <th className="py-3 pr-4">CPF</th>
                <th className="py-3 pr-4">E-mail</th>
                <th className="py-3 pr-4">Módulos / Status</th>
                <th className="py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Carregando participantes...
                  </td>
                </tr>
              ) : participants.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Nenhum participante encontrado.
                  </td>
                </tr>
              ) : (
                participants.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {p.fullName}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-700">
                      {p.cpfFormatted}
                    </td>
                    <td className="py-3 pr-4 text-slate-600 text-xs">
                      {p.email || "—"}
                    </td>
                    <td className="py-3 pr-4">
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
                    <td className="py-3 text-right">
                      {isSuperAdmin ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(p.id, p.fullName)}
                          className="text-red-600 hover:bg-red-50"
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
    </div>
  );
}
