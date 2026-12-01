"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Ban,
  Check,
  Copy,
  Download,
  RefreshCw,
  RotateCcw,
  Search,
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

export default function AdminCertificatesPage() {
  const { isSuperAdmin } = useAdminSession();
  const [modules, setModules] = useState<ModuleOption[]>([]);
  const [certificates, setCertificates] = useState<CertificateRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);

  const [moduleId, setModuleId] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/admin/modules")
      .then((r) => r.json())
      .then((j: { modules?: ModuleOption[] }) => setModules(j.modules ?? []))
      .catch(() => {});
  }, []);

  const loadCertificates = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "25",
      });
      if (moduleId) params.set("moduleId", moduleId);
      if (status) params.set("status", status);
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/admin/certificates?${params.toString()}`);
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
    } catch {
      setError("Falha de conexão ao buscar certificados.");
    } finally {
      setLoading(false);
    }
  }, [page, moduleId, status, search]);

  useEffect(() => {
    void loadCertificates();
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Gestão Global de Certificados
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Consulte todos os certificados emitidos, baixe os PDFs, copie links de
          autenticação, revogue ou reemita documentos.
        </p>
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
                className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-900 break-all">
                    {cert.validationCode}
                  </span>
                  <Badge variant={cert.status === "VALID" ? "success" : "danger"}>
                    {cert.status === "VALID" ? "Válido" : "Revogado"}
                  </Badge>
                </div>

                <div>
                  <p className="font-semibold text-slate-900 break-words">
                    {cert.participantName}
                  </p>
                  <p className="font-mono text-xs text-slate-500 mt-0.5">
                    {cert.maskedCpf}
                  </p>
                </div>

                <div className="text-xs text-slate-600 space-y-0.5">
                  <p className="break-words">
                    <span className="font-semibold text-slate-800">{cert.moduleCode}</span>{" "}
                    — {cert.moduleName}
                  </p>
                  <p className="tabular-nums text-slate-500">
                    Emitido em {formatDatePtBr(cert.generatedAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/70">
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
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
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
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId === cert.id}
                      onClick={() => toggleStatus(cert)}
                      className={
                        cert.status === "VALID"
                          ? "flex-1 min-w-[110px] text-red-600 border-red-200 hover:bg-red-50"
                          : "flex-1 min-w-[110px] text-emerald-700 border-emerald-200 hover:bg-emerald-50"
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
                <th className="py-3 pr-4">Código</th>
                <th className="py-3 pr-4">Participante</th>
                <th className="py-3 pr-4">Módulo</th>
                <th className="py-3 pr-4">Emissão</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Carregando certificados...
                  </td>
                </tr>
              ) : certificates.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Nenhum certificado encontrado.
                  </td>
                </tr>
              ) : (
                certificates.map((cert) => (
                  <tr key={cert.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {cert.validationCode}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900">
                        {cert.participantName}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {cert.maskedCpf}
                      </p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-700">
                      <span className="font-semibold">{cert.moduleCode}</span>{" "}
                      — {cert.moduleName}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDatePtBr(cert.generatedAt)}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge
                        variant={cert.status === "VALID" ? "success" : "danger"}
                      >
                        {cert.status === "VALID" ? "Válido" : "Revogado"}
                      </Badge>
                    </td>
                    <td className="py-3 text-right">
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
                            <Check className="h-4 w-4 text-emerald-600" />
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
                                ? "text-red-600 hover:bg-red-50"
                                : "text-emerald-700 hover:bg-emerald-50"
                            }
                          >
                            {cert.status === "VALID" ? (
                              <Ban className="h-4 w-4" />
                            ) : (
                              <RotateCcw className="h-4 w-4" />
                            )}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 pt-2">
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
    </div>
  );
}
