"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  KeyRound,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useAdminSession } from "@/components/admin/AdminContext";
import {
  Alert,
  Badge,
  Button,
  Card,
  Input,
  Select,
} from "@/components/ui/primitives";
import type { AdminRole } from "@/lib/session";
import { formatDateTimePtBr } from "@/lib/utils";

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  createdAt: string;
}

export default function ManageAdminsPage() {
  const { isSuperAdmin, id: currentAdminId } = useAdminSession();
  const router = useRouter();

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Formulário de criação
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AdminRole>("ADMIN");
  const [saving, setSaving] = useState(false);

  // Edição inline
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState<AdminRole>("ADMIN");
  const [editPassword, setEditPassword] = useState("");
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (!isSuperAdmin) {
      router.replace("/admin/dashboard?forbidden=1");
    }
  }, [isSuperAdmin, router]);

  const loadUsers = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/users");
      const json = (await res.json()) as {
        users?: AdminUserRow[];
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || "Erro ao carregar administradores.");
        return;
      }
      setUsers(json.users ?? []);
    } catch {
      setError("Falha de conexão ao listar administradores.");
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, role }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Erro ao cadastrar administrador.");
        return;
      }
      setName("");
      setEmail("");
      setPassword("");
      setRole("ADMIN");
      setShowCreate(false);
      setSuccess("Administrador cadastrado com sucesso.");
      await loadUsers();
    } catch {
      setError("Falha de conexão ao cadastrar administrador.");
    } finally {
      setSaving(false);
    }
  }

  function startEdit(u: AdminUserRow) {
    setEditingUser(u);
    setEditName(u.name);
    setEditRole(u.role);
    setEditPassword("");
    setError(null);
    setSuccess(null);
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setUpdating(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch(`/api/admin/users/${editingUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          role: editRole,
          ...(editPassword.trim() ? { password: editPassword } : {}),
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Erro ao atualizar administrador.");
        return;
      }
      setEditingUser(null);
      setSuccess("Dados do administrador atualizados.");
      await loadUsers();
    } catch {
      setError("Falha de conexão ao atualizar administrador.");
    } finally {
      setUpdating(false);
    }
  }

  async function handleDelete(u: AdminUserRow) {
    if (
      !window.confirm(
        `Excluir permanentemente o acesso de "${u.name}" (${u.email})?`,
      )
    ) {
      return;
    }

    setError(null);
    setSuccess(null);
    const res = await fetch(`/api/admin/users/${u.id}`, { method: "DELETE" });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setError(json.error || "Não foi possível excluir o administrador.");
      return;
    }
    setSuccess(`Administrador ${u.email} excluído.`);
    await loadUsers();
  }

  if (!isSuperAdmin) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[24px] sm:text-[30px] font-bold tracking-tight text-[#202224]">
              Gestão de Administradores
            </h1>
            <Badge variant="warning">
              <ShieldCheck className="h-3.5 w-3.5" />
              Exclusivo Superadmin
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[#606060]">
            Cadastre, promova ou remova administradores. Apenas Superadmins
            acessam o Relatório detalhado, exclusões definitivas, revogação de
            certificados e regeração em massa.
          </p>
        </div>

        <Button
          onClick={() => {
            setShowCreate((v) => !v);
            setEditingUser(null);
          }}
          className="w-full sm:w-auto shrink-0"
        >
          <UserPlus className="h-4 w-4" />
          Novo Administrador
        </Button>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      {showCreate && (
        <Card className="p-4 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Cadastrar Novo Administrador
          </h2>
          <form
            onSubmit={handleCreate}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome Completo
              </label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome do operador"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                E-mail Institucional
              </label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operador@instituicao.gov.br"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Senha Inicial (mín. 10 chars, maiúscula, minúscula, número e símbolo)
              </label>
              <Input
                type="password"
                minLength={10}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Perfil de Acesso
              </label>
              <Select
                value={role}
                onChange={(e) => setRole(e.target.value as AdminRole)}
              >
                <option value="ADMIN">Administrador (Operacional)</option>
                <option value="SUPERADMIN">Superadmin (Acesso Total)</option>
              </Select>
            </div>

            <div className="sm:col-span-2 lg:col-span-4 flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowCreate(false)}
                className="w-full sm:w-auto"
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving} className="w-full sm:w-auto">
                <Plus className="h-4 w-4" />
                {saving ? "Cadastrando..." : "Cadastrar Administrador"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {editingUser && (
        <Card className="p-4 sm:p-6 border-brand-300 bg-brand-50/30">
          <h2 className="text-base font-semibold text-slate-900 mb-4 break-all">
            Editar Administrador: {editingUser.email}
          </h2>
          <form
            onSubmit={handleUpdate}
            className="grid grid-cols-1 sm:grid-cols-3 gap-4"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome Completo
              </label>
              <Input
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Perfil
              </label>
              <Select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as AdminRole)}
              >
                <option value="ADMIN">Administrador (Operacional)</option>
                <option value="SUPERADMIN">Superadmin (Acesso Total)</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nova Senha (opcional, mín. 10 chars fortes)
              </label>
              <Input
                type="password"
                minLength={10}
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                placeholder="Deixe vazio para manter a atual"
              />
            </div>

            <div className="sm:col-span-3 flex flex-col-reverse sm:flex-row justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingUser(null)}
                className="w-full sm:w-auto"
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={updating} className="w-full sm:w-auto">
                {updating ? "Salvando..." : "Salvar Alterações"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="p-4 sm:p-5">
        {/* Lista em cards no mobile */}
        <div className="md:hidden space-y-3">
          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Carregando administradores...
            </p>
          ) : users.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Nenhum administrador encontrado.
            </p>
          ) : (
            users.map((u) => {
              const isSelf = u.id === currentAdminId;
              return (
                <div
                  key={u.id}
                  className="rounded-[12px] border border-[#E8E8E8] bg-[#F5F6FA]/60 p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-[#202224] break-words">
                      {u.name}
                      {isSelf && (
                        <span className="ml-1.5 text-xs font-normal text-[#606060]">
                          (você)
                        </span>
                      )}
                    </p>
                    <Badge variant={u.role === "SUPERADMIN" ? "warning" : "brand"}>
                      {u.role === "SUPERADMIN" ? (
                        <>
                          <ShieldAlert className="h-3 w-3" />
                          Superadmin
                        </>
                      ) : (
                        "Administrador"
                      )}
                    </Badge>
                  </div>

                  <p className="font-mono text-xs text-[#606060] break-all">
                    {u.email}
                  </p>
                  <p className="text-xs text-[#606060] tabular-nums">
                    Cadastrado em {formatDateTimePtBr(u.createdAt)}
                  </p>

                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#E8E8E8]">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => startEdit(u)}
                      className="w-full"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Editar
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isSelf}
                      onClick={() => handleDelete(u)}
                      className="w-full text-[#EF3826] border-[#EF3826]/30 hover:bg-[#EF3826]/10 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Excluir
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F1F4F9] text-xs font-bold text-[#202224]">
                <th className="py-3 pl-4 pr-4 rounded-l-[10px]">Nome</th>
                <th className="py-3 px-4">E-mail</th>
                <th className="py-3 px-4">Perfil</th>
                <th className="py-3 px-4">Cadastrado em</th>
                <th className="py-3 pl-4 pr-4 text-right rounded-r-[10px]">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#606060]">
                    Carregando administradores...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#606060]">
                    Nenhum administrador encontrado.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = u.id === currentAdminId;
                  return (
                    <tr key={u.id} className="hover:bg-[#F5F6FA]/70">
                      <td className="py-3.5 pl-4 pr-4 font-semibold text-[#202224]">
                        {u.name}
                        {isSelf && (
                          <span className="ml-2 text-xs text-[#606060]">
                            (você)
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#606060]">
                        {u.email}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge
                          variant={
                            u.role === "SUPERADMIN" ? "warning" : "brand"
                          }
                        >
                          {u.role === "SUPERADMIN" ? (
                            <>
                              <ShieldAlert className="h-3 w-3" />
                              Superadmin
                            </>
                          ) : (
                            "Administrador"
                          )}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#606060] tabular-nums">
                        {formatDateTimePtBr(u.createdAt)}
                      </td>
                      <td className="py-3.5 pl-4 pr-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => startEdit(u)}
                            title="Editar perfil ou senha"
                          >
                            <KeyRound className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isSelf}
                            onClick={() => handleDelete(u)}
                            title={
                              isSelf
                                ? "Não é possível excluir a própria conta"
                                : "Excluir administrador"
                            }
                            className="text-[#EF3826] hover:bg-[#EF3826]/10 disabled:opacity-30"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
