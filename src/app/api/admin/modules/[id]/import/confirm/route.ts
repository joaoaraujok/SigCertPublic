import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAdminAudit } from "@/lib/audit";
import { requireAdminApi } from "@/lib/auth";
import { isValidCpf, normalizeCpf } from "@/lib/cpf";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { isValidUuid } from "@/lib/utils";

const ConfirmImportSchema = z.object({
  rows: z
    .array(
      z.object({
        fullName: z.string().trim().min(3).max(200),
        cpf: z.string().min(1).max(20),
        email: z.string().email().max(255).nullable().optional(),
      }),
    )
    .min(1, "Nenhuma linha válida para importar.")
    .max(10_000, "Limite máximo de 10.000 linhas por importação."),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = consumeRateLimit(`import-confirm:${auth.admin.id}`, 20, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas importações em sequência. Aguarde instantes." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }

    const { id: moduleId } = await context.params;
    if (!isValidUuid(moduleId)) {
      return NextResponse.json(
        { error: "Identificador de módulo inválido." },
        { status: 400 },
      );
    }

    const mod = await prisma.module.findUnique({
      where: { id: moduleId },
      select: { id: true },
    });
    if (!mod) {
      return NextResponse.json(
        { error: "Módulo não encontrado." },
        { status: 404 },
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Corpo da requisição JSON inválido." },
        { status: 400 },
      );
    }
    const parsed = ConfirmImportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dados inválidos." },
        { status: 400 },
      );
    }

    const deduped = new Map<
      string,
      { fullName: string; cpf: string; email: string | null }
    >();

    for (const row of parsed.data.rows) {
      const cpf = normalizeCpf(row.cpf);
      if (!isValidCpf(cpf)) continue;
      deduped.set(cpf, {
        fullName: row.fullName.replace(/\s+/g, " ").trim(),
        cpf,
        email: row.email ? row.email.trim().toLowerCase() : null,
      });
    }

    const uniqueList = Array.from(deduped.values());
    if (uniqueList.length === 0) {
      return NextResponse.json(
        { error: "Nenhum CPF válido encontrado para importar." },
        { status: 400 },
      );
    }

    const cpfs = uniqueList.map((r) => r.cpf);

    const existing = await prisma.participant.findMany({
      where: { cpf: { in: cpfs } },
      select: { id: true, cpf: true, email: true },
    });
    const existingByCpf = new Map(existing.map((p) => [p.cpf, p]));

    const toCreate = uniqueList.filter((r) => !existingByCpf.has(r.cpf));
    if (toCreate.length > 0) {
      await prisma.participant.createMany({
        data: toCreate,
        skipDuplicates: true,
      });
    }

    // Atualiza e-mail em chunks de 200 registros para evitar transações gigantes
    const toUpdateEmail = uniqueList.filter((r) => {
      const ex = existingByCpf.get(r.cpf);
      return ex && !ex.email && r.email;
    });
    const CHUNK_SIZE = 200;
    for (let i = 0; i < toUpdateEmail.length; i += CHUNK_SIZE) {
      const chunk = toUpdateEmail.slice(i, i + CHUNK_SIZE);
      await prisma.$transaction(
        chunk.map((r) =>
          prisma.participant.update({
            where: { cpf: r.cpf },
            data: { email: r.email },
          }),
        ),
      );
    }

    const allParticipants = await prisma.participant.findMany({
      where: { cpf: { in: cpfs } },
      select: { id: true },
    });

    const enrollResult = await prisma.enrollment.createMany({
      data: allParticipants.map((p) => ({
        moduleId,
        participantId: p.id,
      })),
      skipDuplicates: true,
    });

    await recordAdminAudit({
      actorId: auth.admin.id,
      actorEmail: auth.admin.email,
      action: "PARTICIPANTS_IMPORTED",
      targetType: "Module",
      targetId: moduleId,
      headers: request.headers,
      metadata: {
        importedTotal: uniqueList.length,
        createdParticipants: toCreate.length,
        createdEnrollments: enrollResult.count,
      },
    });

    return NextResponse.json({
      importedTotal: uniqueList.length,
      createdParticipants: toCreate.length,
      reusedParticipants: existing.length,
      createdEnrollments: enrollResult.count,
    });
  } catch (err) {
    console.error("Erro ao confirmar importação:", err);
    return NextResponse.json(
      { error: "Erro ao confirmar importação no banco de dados." },
      { status: 500 },
    );
  }
}
