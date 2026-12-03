"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Award, Lock, Mail } from "lucide-react";
import { Alert, Button, Card, Input } from "@/components/ui/primitives";
import { sanitizeAdminRedirect } from "@/lib/utils";

function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeAdminRedirect(searchParams.get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Credenciais inválidas.");
        return;
      }

      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Falha de conexão ao autenticar. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center bg-[#F5F6FA] px-4 py-8 sm:py-12 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-[#4880FF]/10 to-transparent"
      />
      <div className="relative w-full max-w-md space-y-6">
        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#4880FF] text-white shadow-[0_6px_14px_-4px_rgba(72,128,255,0.45)]">
              <Award className="h-6 w-6" />
            </div>
            <span className="text-[28px] font-extrabold tracking-tight leading-none">
              <span className="text-[#4880FF]">Sig</span>
              <span className="text-[#202224]">Cert</span>
            </span>
          </Link>
          <h1 className="mt-5 text-[24px] font-bold text-[#202224]">
            Entrar no Painel
          </h1>
          <p className="mt-1 text-sm text-[#606060]">
            Entre com suas credenciais para gerenciar módulos, participantes e
            certificados.
          </p>
        </div>

        <Card className="rounded-[20px] p-6 sm:p-9 border-[#E8E8E8]">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-semibold text-[#202224] mb-1.5"
              >
                E-mail institucional
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#606060] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@sigcert.local"
                  className="pl-9 bg-[#F1F4F9]"
                  autoComplete="email"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-semibold text-[#202224] mb-1.5"
              >
                Senha
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#606060] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pl-9 bg-[#F1F4F9]"
                  autoComplete="current-password"
                />
              </div>
            </div>

            {error && <Alert variant="danger">{error}</Alert>}

            <Button type="submit" className="w-full" size="lg" disabled={loading}>
              {loading ? "Entrando..." : "Entrar no Painel"}
            </Button>
          </form>
        </Card>

        <p className="text-center text-xs text-[#606060]">
          <Link href="/" className="font-semibold hover:text-[#4880FF] hover:underline">
            Voltar ao portal público de consulta
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
          Carregando...
        </div>
      }
    >
      <AdminLoginForm />
    </Suspense>
  );
}
