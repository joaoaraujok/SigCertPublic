"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Alert, Badge, Button, Card, Input } from "@/components/ui/primitives";
import { formatDatePtBr } from "@/lib/utils";

interface SyllabusRow {
  order: number;
  contentType: string;
  contentName: string;
  hours: number;
  isFirstInGroup: boolean;
  rowSpan: number;
}

interface ValidateResponse {
  valid: boolean;
  status?: "VALID" | "REVOKED" | "NOT_FOUND";
  message?: string;
  error?: string;
  certificate?: {
    id: string;
    validationCode: string;
    generatedAt: string;
    participantName: string;
    maskedCpf: string;
    moduleName: string;
    moduleCode: string;
    periodLabel: string;
    workloadHours: number;
    syllabusRows: SyllabusRow[];
    totalHours: number;
    downloadUrl: string;
  };
}

function ValidateCertificateContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialCode = searchParams.get("codigo") || "";

  const [codeInput, setCodeInput] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ValidateResponse | null>(null);

  const runValidation = useCallback(async (rawCode: string) => {
    const cleaned = rawCode
      .trim()
      .replace(/\s*\/\s*/g, "/")
      .replace(/\s+/g, "")
      .toUpperCase();

    if (!cleaned) {
      setError("Informe o código de validação no padrão ARAPIRACA2026/123456.");
      return;
    }

    setCodeInput(cleaned);
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(
        `/api/public/validate?codigo=${encodeURIComponent(cleaned)}`,
      );
      const json = (await res.json()) as ValidateResponse;
      if (res.status === 400) {
        setError(json.error || "Código inválido.");
        setData(null);
        return;
      }
      setData(json);
    } catch {
      setError("Falha ao consultar autenticidade. Tente novamente.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialCode.trim()) {
      setCodeInput(initialCode);
      void runValidation(initialCode);
    }
  }, [initialCode, runValidation]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = codeInput
      .trim()
      .replace(/\s*\/\s*/g, "/")
      .replace(/\s+/g, "")
      .toUpperCase();
    router.replace(`/validar?codigo=${encodeURIComponent(cleaned)}`, {
      scroll: false,
    });
    void runValidation(cleaned);
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F6FA]">
      <header className="border-b border-[#E8E8E8] bg-white">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 min-h-[70px] py-2.5 flex items-center justify-between gap-2 sm:gap-4">
          <Link href="/" className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#4880FF] text-white shadow-[0_4px_12px_rgba(72,128,255,0.3)]">
              <Award className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[20px] font-extrabold tracking-tight">
                <span className="text-[#4880FF]">Sig</span>
                <span className="text-[#202224]">Cert</span>
              </span>
              <span className="hidden sm:inline-block ml-2 text-xs font-semibold text-[#606060]">
                Verificação de Autenticidade
              </span>
            </div>
          </Link>

          <Link href="/" className="shrink-0">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span>
                <span className="hidden sm:inline">Consultar por CPF / E-mail</span>
                <span className="sm:hidden">Consultar</span>
              </span>
            </Button>
          </Link>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-6 sm:py-12">
        <div className="max-w-2xl mb-6 sm:mb-8">
          <h1 className="text-[26px] sm:text-4xl font-bold tracking-tight text-[#202224]">
            Validar Código do Certificado
          </h1>
          <p className="mt-2.5 sm:mt-3 text-sm sm:text-base text-[#606060] leading-relaxed">
            Digite o código impresso no verso do certificado (padrão{" "}
            <code className="font-mono text-xs sm:text-sm bg-[#F1F4F9] border border-[#E8E8E8] px-1.5 py-0.5 rounded text-[#202224] break-all">
              ARAPIRACA2026/123456
            </code>
            ) para confirmar a autenticidade e os dados da emissão.
          </p>
        </div>

        <Card className="p-4 sm:p-8">
          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 min-w-0">
              <label htmlFor="codigo-input" className="sr-only">
                Código de Validação
              </label>
              <Input
                id="codigo-input"
                type="text"
                placeholder="Ex.: ARAPIRACA2026/123456"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                className="h-11 font-mono text-base uppercase"
                autoComplete="off"
              />
            </div>
            <Button
              type="submit"
              size="lg"
              disabled={loading}
              className="sm:w-auto w-full shrink-0"
            >
              <Search className="h-4 w-4" />
              {loading ? "Validando..." : "Validar Certificado"}
            </Button>
          </form>

          {error && (
            <Alert variant="danger" className="mt-5">
              {error}
            </Alert>
          )}
        </Card>

        {data && !data.valid && (
          <Card className="mt-6 sm:mt-8 p-4 sm:p-8 border-red-200 bg-red-50/50">
            <div className="flex items-start gap-3 sm:gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <Badge variant="danger">
                  {data.status === "REVOKED"
                    ? "Certificado Revogado"
                    : "Código Não Encontrado"}
                </Badge>
                <h2 className="mt-2 text-lg sm:text-xl font-bold text-slate-900">
                  Não foi possível confirmar a autenticidade
                </h2>
                <p className="mt-1 text-sm text-slate-700">
                  {data.message ||
                    "Verifique se o código foi digitado corretamente, incluindo a barra (/)."}
                </p>
              </div>
            </div>
          </Card>
        )}

        {data && data.valid && data.certificate && (
          <section className="mt-6 sm:mt-8 space-y-6" aria-live="polite">
            <Card className="p-4 sm:p-8 border-[#00B69B]/35 bg-[#00B69B]/5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                  <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-[14px] bg-[#00B69B] text-white">
                    <CheckCircle2 className="h-6 w-6 sm:h-7 sm:w-7" />
                  </div>
                  <div className="min-w-0">
                    <Badge variant="success">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Certificado Autêntico
                    </Badge>
                    <h2 className="mt-2 text-xl sm:text-2xl font-bold text-[#202224] break-words">
                      {data.certificate.participantName}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#606060]">
                      <span>
                        CPF:{" "}
                        <span className="font-mono font-bold text-[#202224]">
                          {data.certificate.maskedCpf}
                        </span>
                      </span>
                      <span className="text-slate-400">•</span>
                      <span className="break-all">
                        Código:{" "}
                        <span className="font-mono font-bold text-[#202224]">
                          {data.certificate.validationCode}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                <a href={data.certificate.downloadUrl} className="w-full sm:w-auto shrink-0">
                  <Button variant="primary" className="w-full sm:w-auto">
                    <Download className="h-4 w-4" />
                    Baixar PDF Oficial
                  </Button>
                </a>
              </div>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[#00B69B]/25 pt-5 text-sm">
                <div>
                  <p className="text-xs font-semibold text-[#606060]">
                    Curso / Formação
                  </p>
                  <p className="mt-0.5 font-bold text-[#202224] break-words">
                    {data.certificate.moduleName}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#606060]">
                    Período de Realização
                  </p>
                  <p className="mt-0.5 font-semibold text-[#202224] inline-flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-[#4880FF] shrink-0" />
                    {data.certificate.periodLabel}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#606060]">
                    Carga Horária e Emissão
                  </p>
                  <p className="mt-0.5 font-semibold text-[#202224] inline-flex items-center gap-1.5 tabular-nums">
                    <Clock className="h-4 w-4 text-[#00B69B] shrink-0" />
                    {data.certificate.workloadHours}h • Emitido em{" "}
                    {formatDatePtBr(data.certificate.generatedAt)}
                  </p>
                </div>
              </div>
            </Card>

            {data.certificate.syllabusRows.length > 0 && (
              <Card className="overflow-hidden">
                <div className="border-b border-[#E8E8E8] px-4 sm:px-6 py-4 bg-white">
                  <h3 className="text-base font-bold text-[#202224]">
                    Resumo do Conteúdo Programático
                  </h3>
                </div>

                {/* Lista empilhada no mobile */}
                <div className="sm:hidden divide-y divide-[#EAEAEA] bg-white">
                  {data.certificate.syllabusRows.map((row, idx) => (
                    <div key={`${row.order}-${idx}`} className="px-4 py-3 space-y-1">
                      {row.isFirstInGroup && (
                        <p className="text-xs font-bold uppercase tracking-wide text-[#4880FF]">
                          {row.contentType}
                        </p>
                      )}
                      <div className="flex items-start justify-between gap-3 text-sm">
                        <span className="text-[#202224] leading-snug">
                          {row.contentName}
                        </span>
                        <span className="shrink-0 font-mono text-xs font-bold text-[#202224] tabular-nums pt-0.5">
                          {row.hours} h
                        </span>
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center justify-between bg-[#F1F4F9] px-4 py-3 text-sm font-bold text-[#202224]">
                    <span className="uppercase">Total</span>
                    <span className="tabular-nums">{data.certificate.totalHours} h</span>
                  </div>
                </div>

                {/* Tabela oficial em sm+ */}
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="bg-[#4880FF] text-white text-xs uppercase tracking-wider">
                        <th className="border border-[#376DF0] px-4 py-3 text-center w-1/4">
                          Módulos
                        </th>
                        <th className="border border-[#376DF0] px-4 py-3 text-left">
                          Temática
                        </th>
                        <th className="border border-[#376DF0] px-4 py-3 text-center w-32">
                          Carga Horária
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white">
                      {data.certificate.syllabusRows.map((row, idx) => (
                        <tr key={`${row.order}-${idx}`}>
                          {row.isFirstInGroup && (
                            <td
                              rowSpan={row.rowSpan}
                              className="border border-[#E8E8E8] px-4 py-2.5 text-center font-bold text-[#202224] uppercase align-middle bg-[#F5F6FA]"
                            >
                              {row.contentType}
                            </td>
                          )}
                          <td className="border border-[#E8E8E8] px-4 py-2.5 text-[#202224]">
                            {row.contentName}
                          </td>
                          <td className="border border-[#E8E8E8] px-4 py-2.5 text-center font-semibold text-[#202224] tabular-nums whitespace-nowrap">
                            {row.hours} h
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-[#F1F4F9] font-bold text-[#202224]">
                        <td
                          colSpan={2}
                          className="border border-slate-200 px-4 py-2.5 text-right uppercase"
                        >
                          Total
                        </td>
                        <td className="border border-slate-200 px-4 py-2.5 text-center tabular-nums">
                          {data.certificate.totalHours} h
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </Card>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

export default function ValidateCertificatePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
          Carregando validador...
        </div>
      }
    >
      <ValidateCertificateContent />
    </Suspense>
  );
}
