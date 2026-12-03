import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAdminAudit } from "@/lib/audit";
import { hashPassword, requireSuperAdminApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validateStrongPassword } from "@/lib/security";
import { isValidUuid } from "@/lib/utils";

const UpdateAdminSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome").max(150).optional(),
  role: z.enum(["ADMIN", "SUPERADMIN"]).optional(),
  password: z
    .string()
    .max(128)
    .optional()
    .or(z.literal(""))
    .superRefine((pwd, ctx) => {
      if (!pwd || pwd.length === 0) return;
      const check = validateStrongPassword(pwd);
      if (!check.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            check.reason || "A nova senha não atende aos requisitos mínimos.",
        });
      }
    }),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const guard = await requireSuperAdminApi();
    if (guard.errorResponse) return guard.errorResponse;

    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Identificador inválido." },
        { status: 400 },
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Corpo da requisição JSON inválido." },
        { status: 400 },
      );
    }

    const parsed = UpdateAdminSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dados inválidos." },
        { status: 400 },
      );
    }

    const target = await prisma.adminUser.findUnique({
      where: { id },
      select: { id: true, email: true, role: true },
    });
    if (!target) {
      return NextResponse.json(
        { error: "Administrador não encontrado." },
        { status: 404 },
      );
    }

    if (target.role === "SUPERADMIN" && parsed.data.role === "ADMIN") {
      const superCount = await prisma.adminUser.count({
        where: { role: "SUPERADMIN" },
      });
      if (superCount <= 1) {
        return NextResponse.json(
          {
            error:
              "Não é possível rebaixar o único Superadministrador do sistema.",
          },
          { status: 400 },
        );
      }
      if (target.id === guard.admin.id) {
        return NextResponse.json(
          {
            error:
              "Você não pode rebaixar seu próprio perfil de Superadministrador.",
          },
          { status: 400 },
        );
      }
    }

    const updateData: {
      name?: string;
      role?: "ADMIN" | "SUPERADMIN";
      passwordHash?: string;
      tokenVersion?: { increment: number };
    } = {};

    const roleChanged = Boolean(parsed.data.role && parsed.data.role !== target.role);
    const passwordChanged = Boolean(
      parsed.data.password && parsed.data.password.length >= 10,
    );

    if (parsed.data.name) updateData.name = parsed.data.name;
    if (parsed.data.role) updateData.role = parsed.data.role;
    if (passwordChanged && parsed.data.password) {
      updateData.passwordHash = await hashPassword(parsed.data.password);
    }

    // Revoga imediatamente sessões existentes se cargo ou senha foram alterados
    if (roleChanged || passwordChanged) {
      updateData.tokenVersion = { increment: 1 };
    }

    const updated = await prisma.adminUser.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    await recordAdminAudit({
      actorId: guard.admin.id,
      actorEmail: guard.admin.email,
      action: "ADMIN_USER_UPDATED",
      targetType: "AdminUser",
      targetId: updated.id,
      headers: request.headers,
      metadata: {
        roleChanged,
        passwordChanged,
        newRole: updated.role,
      },
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("Erro ao atualizar administrador:", err);
    return NextResponse.json(
      { error: "Erro ao atualizar administrador." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const guard = await requireSuperAdminApi();
    if (guard.errorResponse) return guard.errorResponse;

    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Identificador inválido." },
        { status: 400 },
      );
    }
    if (id === guard.admin.id) {
      return NextResponse.json(
        { error: "Você não pode excluir a sua própria conta conectada." },
        { status: 400 },
      );
    }

    const target = await prisma.adminUser.findUnique({
      where: { id },
      select: { id: true, email: true, role: true },
    });
    if (!target) {
      return NextResponse.json(
        { error: "Administrador não encontrado." },
        { status: 404 },
      );
    }

    if (target.role === "SUPERADMIN") {
      const superCount = await prisma.adminUser.count({
        where: { role: "SUPERADMIN" },
      });
      if (superCount <= 1) {
        return NextResponse.json(
          {
            error:
              "Não é possível excluir o único Superadministrador do sistema.",
          },
          { status: 400 },
        );
      }
    }

    await prisma.adminUser.delete({ where: { id } });

    await recordAdminAudit({
      actorId: guard.admin.id,
      actorEmail: guard.admin.email,
      action: "ADMIN_USER_DELETED",
      targetType: "AdminUser",
      targetId: target.id,
      headers: request.headers,
      metadata: { deletedEmail: target.email, deletedRole: target.role },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Erro ao excluir administrador:", err);
    return NextResponse.json(
      { error: "Erro ao excluir administrador." },
      { status: 500 },
    );
  }
}
