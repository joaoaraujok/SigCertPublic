import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { hashPassword, requireSuperAdminApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isValidUuid } from "@/lib/utils";

const UpdateAdminSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome").optional(),
  role: z.enum(["ADMIN", "SUPERADMIN"]).optional(),
  password: z
    .string()
    .min(8, "A nova senha deve ter ao menos 8 caracteres")
    .max(128)
    .optional()
    .or(z.literal("")),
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
    const body = await request.json();
    const parsed = UpdateAdminSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dados inválidos." },
        { status: 400 },
      );
    }

    const target = await prisma.adminUser.findUnique({
      where: { id },
      select: { id: true, role: true },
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
    } = {};

    if (parsed.data.name) updateData.name = parsed.data.name;
    if (parsed.data.role) updateData.role = parsed.data.role;
    if (parsed.data.password && parsed.data.password.length >= 8) {
      updateData.passwordHash = await hashPassword(parsed.data.password);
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
  _request: NextRequest,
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
      select: { id: true, role: true },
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
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Erro ao excluir administrador:", err);
    return NextResponse.json(
      { error: "Erro ao excluir administrador." },
      { status: 500 },
    );
  }
}
