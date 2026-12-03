"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Award,
  Calendar,
  Clock,
  Download,
  FileCheck2,
  Mail,
  Search,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { Alert, Badge, Button, Card, Input } from "@/components/ui/primitives";

interface CertificateResult {
  certificateId: string;
  validationCode: string;
  generatedAt: string;
  moduleId: string;
  moduleCode: string;
  moduleName: string;
  periodLabel: string;
  workloadHours: number;
  downloadUrl: string;
  validateUrl: string;
}

interface SearchResponse {
  found: boolean;
  participant: {
    fullName: string;
    maskedCpf: string;
  } | null;
  certificates: CertificateResult[];
  error?: string;
}

function applyCpfMask(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

export default function PublicSearchPage() {
  const [searchBy, setSearchBy] = useState<"cpf" | "email">("cpf");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResponse | null>(null);

  function handleTabChange(nextTab: "cpf" | "email") {
    setSearchBy(nextTab);
    setQuery("");
    setError(null);
    setResult(null);
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value;
    setQuery(searchBy === "cpf" ? applyCpfMask(val) : val);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (!query.trim()) {
      setError(
        searchBy === "cpf"
          ? "Informe seu CPF para consultar os certificados."
          : "Informe seu e-mail para consultar os certificados.",
      );
      return;
    }

    setLoading(true);
    try {
      const params = new URLSearchParams({
        by: searchBy,
        q: query.trim(),
      });
      const res = await fetch(`/api/public/search?${params.toString()}`);
      const data = (await res.json()) as SearchResponse;

      if (!res.ok) {
        setError(data.error || "Não foi possível realizar a consulta.");
        return;
      }

      setResult(data);
    } catch {
      setError("Falha de conexão ao consultar certificados. Tente novamente.");
    } finally {
      setLoading(false);
    }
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
                Portal de Certificados
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link href="/validar" className="shrink-0">
              <Button variant="primary" size="sm">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>
                  <span className="hidden sm:inline">Verificar Autenticidade / </span>
                  Validar
                  <span className="hidden sm:inline"> Código</span>
                </span>
              </Button>
            </Link>
            <Link
              href="/admin"
              className="py-2 px-1.5 text-xs font-semibold text-[#606060] hover:text-[#4880FF] transition-colors shrink-0"
            >
              <span className="hidden sm:inline">Área Administrativa</span>
              <span className="sm:hidden">Admin</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-6 sm:py-12">
        <div className="max-w-2xl mb-6 sm:mb-8">
          <h1 className="text-[26px] sm:text-4xl font-bold tracking-tight text-[#202224]">
            Consulta de Certificados
          </h1>
          <p className="mt-2.5 sm:mt-3 text-sm sm:text-base text-[#606060] leading-relaxed">
            Informe seu CPF ou e-mail cadastrado para visualizar e baixar em PDF
            os certificados das formações e cursos concluídos.
          </p>
        </div>

        <Card className="p-4 sm:p-8">
          <div
            className="grid grid-cols-2 w-full sm:w-auto sm:inline-flex rounded-[10px] bg-[#F1F4F9] p-1 mb-5 sm:mb-6"
            role="tablist"
            aria-label="Forma de consulta"
          >
            <button
              type="button"
              role="tab"
              aria-selected={searchBy === "cpf"}
              onClick={() => handleTabChange("cpf")}
              className={`inline-flex items-center justify-center gap-2 rounded-[8px] px-3 sm:px-4 py-2.5 sm:py-2 text-xs sm:text-sm font-bold transition-colors ${
                searchBy === "cpf"
                  ? "bg-white text-[#4880FF] shadow-sm"
                  : "text-[#606060] hover:text-[#202224]"
              }`}
            >
              <UserCheck className="h-4 w-4 shrink-0" />
              <span>
                <span className="hidden sm:inline">Consultar por </span>CPF
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={searchBy === "email"}
              onClick={() => handleTabChange("email")}
              className={`inline-flex items-center justify-center gap-2 rounded-[8px] px-3 sm:px-4 py-2.5 sm:py-2 text-xs sm:text-sm font-bold transition-colors ${
                searchBy === "email"
                  ? "bg-white text-[#4880FF] shadow-sm"
                  : "text-[#606060] hover:text-[#202224]"
              }`}
            >
              <Mail className="h-4 w-4 shrink-0" />
              <span>
                <span className="hidden sm:inline">Consultar por </span>E-mail
              </span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 min-w-0">
              <label htmlFor="search-input" className="sr-only">
                {searchBy === "cpf" ? "CPF" : "E-mail"}
              </label>
              <Input
                id="search-input"
                type={searchBy === "cpf" ? "text" : "email"}
                inputMode={searchBy === "cpf" ? "numeric" : "email"}
                placeholder={
                  searchBy === "cpf"
                    ? "Digite seu CPF (ex.: 000.000.000-00)"
                    : "Digite seu e-mail cadastrado"
                }
                value={query}
                onChange={handleInputChange}
                className="h-11 text-base"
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
              {loading ? "Buscando..." : "Buscar Certificados"}
            </Button>
          </form>

          {error && (
            <Alert variant="danger" className="mt-5">
              {error}
            </Alert>
          )}
        </Card>

        {result && !result.found && (
          <Alert variant="warning" title="Nenhum cadastro encontrado" className="mt-6">
            Não encontramos certificados emitidos para os dados informados.
            Verifique se o {searchBy === "cpf" ? "CPF" : "e-mail"} está correto
            ou entre em contato com a coordenação do curso.
          </Alert>
        )}

        {result && result.found && result.participant && (
          <section className="mt-6 sm:mt-8 space-y-5" aria-live="polite">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 rounded-[14px] border border-[#E8E8E8] bg-white px-4 sm:px-6 py-4 shadow-card">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#606060]">
                  Titular localizado
                </p>
                <h2 className="text-lg sm:text-xl font-bold text-[#202224] break-words">
                  {result.participant.fullName}
                </h2>
              </div>
              <div className="text-left sm:text-right shrink-0">
                <p className="text-xs text-[#606060]">CPF (protegido LGPD)</p>
                <p className="font-mono text-sm font-bold text-[#202224]">
                  {result.participant.maskedCpf}
                </p>
              </div>
            </div>

            {result.certificates.length === 0 ? (
              <Alert variant="info" title="Cadastro encontrado, certificados em processamento">
                Seu cadastro está ativo no sistema, porém ainda não há
                certificados emitidos disponíveis para download neste momento.
              </Alert>
            ) : (
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-[#202224]">
                  Cursos / Formações concluídas ({result.certificates.length})
                </h3>

                {result.certificates.map((cert) => (
                  <Card
                    key={cert.certificateId}
                    className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-5"
                  >
                    <div className="space-y-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="brand">{cert.moduleCode}</Badge>
                        <span className="font-mono text-xs text-[#606060] break-all">
                          Código: {cert.validationCode}
                        </span>
                      </div>
                      <h4 className="text-base sm:text-lg font-bold text-[#202224] break-words">
                        {cert.moduleName}
                      </h4>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-[#606060]">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-4 w-4 text-[#4880FF] shrink-0" />
                          {cert.periodLabel}
                        </span>
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <Clock className="h-4 w-4 text-[#00B69B] shrink-0" />
                          {cert.workloadHours} horas
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:items-end gap-2 w-full sm:w-auto shrink-0">
                      <a href={cert.downloadUrl} className="w-full sm:w-auto">
                        <Button className="w-full sm:w-auto">
                          <Download className="h-4 w-4" />
                          Baixar Certificado (PDF)
                        </Button>
                      </a>
                      <Link
                        href={cert.validateUrl}
                        className="inline-flex items-center justify-center sm:justify-end gap-1 py-1.5 text-xs font-bold text-[#4880FF] hover:underline"
                      >
                        <FileCheck2 className="h-3.5 w-3.5" />
                        Ver ficha de autenticidade
                      </Link>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="border-t border-[#E8E8E8] bg-white py-6">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#606060] text-center sm:text-left">
          <div>
            <p>
              SigCert — Sistema de Emissão e Autenticação de Certificados
              Digitais
            </p>
            <p className="mt-1 text-[11px] text-[#808489]">
              LGPD: dados utilizados exclusivamente para emissão, consulta e
              validação de autenticidade de certificados.
            </p>
          </div>
          <Link
            href="/validar"
            className="inline-flex items-center gap-1.5 py-1 font-bold text-[#4880FF] hover:underline"
          >
            <ShieldCheck className="h-4 w-4" />
            Verificar Autenticidade / Validar Código
          </Link>
        </div>
      </footer>
    </div>
  );
}
