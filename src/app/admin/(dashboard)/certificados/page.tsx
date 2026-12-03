"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Ban,
  Check,
  Copy,
  Download,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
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
import { formatDatePtBr } from "@/lib/utils";

interface CertificateRow {
  id: string;
  validationCode: string;
  status: "VALID" | "REVOKED";
  generatedAt: string;
  participantName: string;
  maskedCpf: string;
  moduleId: string;
  moduleCode: string;
  moduleName: string;
  downloadUrl: string;
  validatePath: string;
}

interface ModuleOption {
  id: string;
  code: string;
  name: string;
}

function AdminCertificatesContent() {
  const { isSuperAdmin } = useAdminSession();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";

  const [modules, setModules] = useState<ModuleOption[]>([]);
  const [certificates, setCertificates] = useState<CertificateRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);

  const [moduleId, setModuleId] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState(initialQuery);
  const debouncedSearch = useDebouncedValue(search, 300);

  useEffect(() => {
    setSearch(initialQuery);
    setPage(1);
  }, [initialQuery]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CertificateRow | null>(null);
  const [confirmDeleteModuleOpen, setConfirmDeleteModuleOpen] = useState(false);
  const [deleteModuleId, setDeleteModuleId] = useState("");
  const [confirmDeleteAllOpen, setConfirmDeleteAllOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/admin/modules?compact=1")
      .then((r) => r.json())
      .then((j: { modules?: ModuleOption[] }) => setModules(j.modules ?? []))
      .catch(() => { });
  }, []);

  const loadCertificates = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: "25",
        });
        if (moduleId) params.set("moduleId", moduleId);
        if (status) params.set("status", status);
        if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());

        const res = await fetch(
          `/api/admin/certificates?${params.toString()}`,
          { signal },
        );
        const json = (await res.json()) as {
          certificates?: CertificateRow[];
          total?: number;
          error?: string;
        };
        if (!res.ok) {
          setError(json.error || "Erro ao carregar certificados.");
          return;
        }
        setCertificates(json.certificates ?? []);
        setTotal(json.total ?? 0);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setError("Falha de conexão ao buscar certificados.");
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [page, moduleId, status, debouncedSearch],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadCertificates(controller.signal);
    return () => controller.abort();
  }, [loadCertificates]);

  async function toggleStatus(cert: CertificateRow) {
    const nextStatus = cert.status === "VALID" ? "REVOKED" : "VALID";
    setBusyId(cert.id);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/admin/certificates/${cert.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        setError("Não foi possível alterar o status.");
        return;
      }
      setSuccess(
        nextStatus === "REVOKED"
          ? `Certificado ${cert.validationCode} revogado.`
          : `Certificado ${cert.validationCode} reativado.`,
      );
      await loadCertificates();
    } finally {
      setBusyId(null);
    }
  }

  async function handleReissue(cert: CertificateRow) {
    setBusyId(cert.id);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/admin/certificates/${cert.id}/reissue`, {
        method: "POST",
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Erro ao reemitir PDF.");
        return;
      }
      setSuccess(`PDF do certificado ${cert.validationCode} regerado.`);
      await loadCertificates();
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopyLink(cert: CertificateRow) {
    const fullUrl = `${window.location.origin}${cert.validatePath}`;
    await navigator.clipboard.writeText(fullUrl);
    setCopiedId(cert.id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function executeDeleteSingle() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/admin/certificates/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Não foi possível excluir o certificado.");
        return;
      }
      const code = deleteTarget.validationCode;
      setDeleteTarget(null);
      setSuccess(`Certificado ${code} excluído permanentemente.`);
      if (certificates.length === 1 && page > 1) {
        setPage((p) => Math.max(1, p - 1));
      } else {
        await loadCertificates();
      }
    } catch {
      setError("Falha de conexão ao excluir certificado.");
    } finally {
      setDeleting(false);
    }
  }

  async function executeDeleteByModule() {
    if (!deleteModuleId) return;
    setDeleting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/admin/certificates", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "module",
          moduleId: deleteModuleId,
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
      const targetMod = modules.find((m) => m.id === deleteModuleId);
      setConfirmDeleteModuleOpen(false);
      setSuccess(
        `Foram excluídos ${json.deletedCertificates ?? 0} certificados do módulo ${targetMod ? `${targetMod.code} — ${targetMod.name}` : "selecionado"}.`,
      );
      setPage(1);
      await loadCertificates();
    } catch {
      setError("Falha de conexão ao excluir certificados do módulo.");
    } finally {
      setDeleting(false);
    }
  }

  async function executeDeleteAll() {
    setDeleting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/admin/certificates", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "all",
          confirm: "EXCLUIR_TODOS_CERTIFICADOS",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        deletedCertificates?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || "Não foi possível excluir todos os certificados.");
        return;
      }
      setConfirmDeleteAllOpen(false);
      setSuccess(
        `Todos os certificados foram excluídos (${json.deletedCertificates ?? 0} removidos).`,
      );
      setPage(1);
      await loadCertificates();
    } catch {
      setError("Falha de conexão ao excluir todos os certificados.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[24px] sm:text-[30px] font-bold tracking-tight text-[#202224]">
            Gestão Global de Certificados
          </h1>
          <p className="mt-1 text-sm text-[#606060]">
            Consulte todos os certificados emitidos, baixe os PDFs, copie links de
            autenticação, revogue, reemita ou exclua documentos.
          </p>
        </div>

        {isSuperAdmin && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto shrink-0">
            <Button
              variant="outline"
              size="sm"
              disabled={modules.length === 0}
              onClick={() => {
                setDeleteModuleId(moduleId || modules[0]?.id || "");
                setConfirmDeleteModuleOpen(true);
              }}
              className="w-full sm:w-auto text-[#EF3826] border-[#EF3826]/30 hover:bg-[#EF3826]/10"
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              Excluir por Módulo
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={total === 0}
              onClick={() => setConfirmDeleteAllOpen(true)}
              className="w-full sm:w-auto text-[#EF3826] border-[#EF3826]/30 hover:bg-[#EF3826]/10"
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              Excluir Todos
            </Button>
          </div>
        )}
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <Card className="p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por nome, CPF ou código..."
              className="pl-9"
            />
          </div>

          <div className="sm:col-span-4">
            <Select
              value={moduleId}
              onChange={(e) => {
                setModuleId(e.target.value);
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

          <div className="sm:col-span-3">
            <Select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos os status</option>
              <option value="VALID">Válidos</option>
              <option value="REVOKED">Revogados</option>
            </Select>
          </div>
        </div>

        {/* Lista em cards no mobile */}
        <div className="md:hidden space-y-3">
          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Carregando certificados...
            </p>
          ) : certificates.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Nenhum certificado encontrado.
            </p>
          ) : (
            certificates.map((cert) => (
              <div
                key={cert.id}
                className="rounded-[12px] border border-[#E8E8E8] bg-[#F5F6FA]/60 p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#202224] break-all">
                    {cert.validationCode}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full px-3 py-0.5 text-xs font-bold text-white ${cert.status === "VALID" ? "bg-[#00B69B]" : "bg-[#FD5454]"
                      }`}
                  >
                    {cert.status === "VALID" ? "Válido" : "Revogado"}
                  </span>
                </div>

                <div>
                  <p className="font-bold text-[#202224] break-words">
                    {cert.participantName}
                  </p>
                  <p className="font-mono text-xs text-[#606060] mt-0.5">
                    {cert.maskedCpf}
                  </p>
                </div>

                <div className="text-xs text-[#606060] space-y-0.5">
                  <p className="break-words">
                    <span className="font-bold text-[#4880FF]">{cert.moduleCode}</span>{" "}
                    — {cert.moduleName}
                  </p>
                  <p className="tabular-nums text-[#606060]">
                    Emitido em {formatDatePtBr(cert.generatedAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-[#E8E8E8]">
                  {cert.status === "VALID" && (
                    <a href={cert.downloadUrl} className="flex-1 min-w-[110px]">
                      <Button variant="outline" size="sm" className="w-full">
                        <Download className="h-3.5 w-3.5" />
                        Baixar
                      </Button>
                    </a>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleCopyLink(cert)}
                    className="flex-1 min-w-[110px]"
                  >
                    {copiedId === cert.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#00B69B]" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar link
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId === cert.id}
                    onClick={() => handleReissue(cert)}
                    className="flex-1 min-w-[110px]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Reemitir
                  </Button>
                  {isSuperAdmin && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyId === cert.id}
                        onClick={() => toggleStatus(cert)}
                        className={
                          cert.status === "VALID"
                            ? "flex-1 min-w-[110px] text-[#EF3826] border-[#EF3826]/30 hover:bg-[#EF3826]/10"
                            : "flex-1 min-w-[110px] text-[#00B69B] border-[#00B69B]/30 hover:bg-[#00B69B]/10"
                        }
                      >
                        {cert.status === "VALID" ? (
                          <>
                            <Ban className="h-3.5 w-3.5" />
                            Revogar
                          </>
                        ) : (
                          <>
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reativar
                          </>
                        )}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyId === cert.id}
                        onClick={() => setDeleteTarget(cert)}
                        className="flex-1 min-w-[110px] text-[#EF3826] border-[#EF3826]/30 hover:bg-[#EF3826]/10"
                        aria-label={`Excluir certificado ${cert.validationCode}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Excluir
                      </Button>
                    </>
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
                <th className="py-3 pl-4 pr-4 rounded-l-[10px]">Código</th>
                <th className="py-3 px-4">Participante</th>
                <th className="py-3 px-4">Módulo</th>
                <th className="py-3 px-4">Emissão</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 pl-4 pr-4 text-right rounded-r-[10px]">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#606060]">
                    Carregando certificados...
                  </td>
                </tr>
              ) : certificates.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#606060]">
                    Nenhum certificado encontrado.
                  </td>
                </tr>
              ) : (
                certificates.map((cert) => (
                  <tr key={cert.id} className="hover:bg-[#F5F6FA]/70">
                    <td className="py-3.5 pl-4 pr-4 font-mono text-xs font-bold text-[#202224] whitespace-nowrap">
                      {cert.validationCode}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#202224]">
                        {cert.participantName}
                      </p>
                      <p className="font-mono text-xs text-[#606060]">
                        {cert.maskedCpf}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#606060]">
                      <span className="font-bold text-[#4880FF]">{cert.moduleCode}</span>{" "}
                      — {cert.moduleName}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#606060] tabular-nums whitespace-nowrap">
                      {formatDatePtBr(cert.generatedAt)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold text-white ${cert.status === "VALID" ? "bg-[#00B69B]" : "bg-[#FD5454]"
                          }`}
                      >
                        {cert.status === "VALID" ? "Válido" : "Revogado"}
                      </span>
                    </td>
                    <td className="py-3.5 pl-4 pr-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        {cert.status === "VALID" && (
                          <a href={cert.downloadUrl} title="Baixar PDF">
                            <Button variant="ghost" size="sm">
                              <Download className="h-4 w-4" />
                            </Button>
                          </a>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleCopyLink(cert)}
                          title="Copiar link de validação"
                        >
                          {copiedId === cert.id ? (
                            <Check className="h-4 w-4 text-[#00B69B]" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busyId === cert.id}
                          onClick={() => handleReissue(cert)}
                          title="Reemitir PDF mantendo código"
                        >
                          <RefreshCw className="h-4 w-4" />
                        </Button>
                        {isSuperAdmin && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busyId === cert.id}
                              onClick={() => toggleStatus(cert)}
                              title={
                                cert.status === "VALID"
                                  ? "Revogar certificado"
                                  : "Reativar certificado"
                              }
                              className={
                                cert.status === "VALID"
                                  ? "text-[#EF3826] hover:bg-[#EF3826]/10"
                                  : "text-[#00B69B] hover:bg-[#00B69B]/10"
                              }
                            >
                              {cert.status === "VALID" ? (
                                <Ban className="h-4 w-4" />
                              ) : (
                                <RotateCcw className="h-4 w-4" />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busyId === cert.id}
                              onClick={() => setDeleteTarget(cert)}
                              title="Excluir certificado permanentemente"
                              aria-label={`Excluir certificado ${cert.validationCode}`}
                              className="text-[#EF3826] hover:bg-[#EF3826]/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#606060] pt-2">
          <span className="tabular-nums">Total: {total} certificados</span>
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
        title="Excluir Certificado"
        description={
          deleteTarget
            ? `Tem certeza que deseja excluir o certificado ${deleteTarget.validationCode} de "${deleteTarget.participantName}"? O registro e o PDF armazenado serão removidos permanentemente.`
            : ""
        }
        confirmLabel="Excluir Certificado"
        loading={deleting}
      />

      <ConfirmDialog
        open={confirmDeleteModuleOpen}
        onClose={() => setConfirmDeleteModuleOpen(false)}
        onConfirm={executeDeleteByModule}
        title="Excluir Certificados por Módulo"
        description="Todos os certificados emitidos para o módulo selecionado e seus arquivos PDF serão removidos permanentemente. As matrículas dos participantes serão mantidas como pendentes."
        confirmLabel="Excluir do Módulo"
        confirmText="EXCLUIR"
        disabled={!deleteModuleId}
        loading={deleting}
      >
        <div>
          <label className="block text-xs font-semibold text-[#202224] mb-1">
            Módulo
          </label>
          <Select
            value={deleteModuleId}
            onChange={(e) => setDeleteModuleId(e.target.value)}
            disabled={deleting}
          >
            <option value="">Selecione um módulo...</option>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} — {m.name}
              </option>
            ))}
          </Select>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmDeleteAllOpen}
        onClose={() => setConfirmDeleteAllOpen(false)}
        onConfirm={executeDeleteAll}
        title="Excluir Todos os Certificados"
        description={`Atenção: esta ação removerá permanentemente todos os ${total} certificados emitidos no sistema e seus respectivos PDFs. Esta operação não pode ser desfeita.`}
        confirmLabel="Excluir Todos"
        confirmText="EXCLUIR"
        loading={deleting}
      />
    </div>
  );
}

export default function AdminCertificatesPage() {
  return (
    <Suspense
      fallback={
        <Card className="p-8 text-sm text-[#606060]">
          Carregando certificados...
        </Card>
      }
    >
      <AdminCertificatesContent />
    </Suspense>
  );
}
