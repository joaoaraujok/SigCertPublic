import { NextResponse } from "next/server";
import { z } from "zod";
import { recordAdminAudit } from "@/lib/audit";
import { hashPassword, requireSuperAdminApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validateStrongPassword } from "@/lib/security";

const CreateAdminSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do administrador").max(150),
  email: z.string().trim().email("E-mail inválido").max(255),
  password: z
    .string()
    .min(10, "A senha deve ter no mínimo 10 caracteres")
    .max(128)
    .superRefine((pwd, ctx) => {
      const check = validateStrongPassword(pwd);
      if (!check.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: check.reason || "Senha não atende aos requisitos mínimos.",
        });
      }
    }),
  role: z.enum(["ADMIN", "SUPERADMIN"]).default("ADMIN"),
});

export async function GET() {
  try {
    const guard = await requireSuperAdminApi();
    if (guard.errorResponse) return guard.errorResponse;

    const users = await prisma.adminUser.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
      orderBy: [{ role: "desc" }, { createdAt: "asc" }],
    });

    return NextResponse.json({ users });
  } catch (err) {
    console.error("Erro ao listar administradores:", err);
    return NextResponse.json(
      { error: "Erro ao listar administradores." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const guard = await requireSuperAdminApi();
    if (guard.errorResponse) return guard.errorResponse;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Corpo da requisição JSON inválido." },
        { status: 400 },
      );
    }

    const parsed = CreateAdminSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dados inválidos." },
        { status: 400 },
      );
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await prisma.adminUser.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Já existe um administrador cadastrado com este e-mail." },
        { status: 409 },
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const created = await prisma.adminUser.create({
      data: {
        name: parsed.data.name,
        email,
        passwordHash,
        role: parsed.data.role,
      },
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
      action: "ADMIN_USER_CREATED",
      targetType: "AdminUser",
      targetId: created.id,
      headers: request.headers,
      metadata: { role: created.role, targetEmail: created.email },
    });

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err) {
    console.error("Erro ao criar administrador:", err);
    return NextResponse.json(
      { error: "Erro ao cadastrar administrador." },
      { status: 500 },
    );
  }
}
