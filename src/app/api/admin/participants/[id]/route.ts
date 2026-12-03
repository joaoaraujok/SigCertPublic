import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAdminAudit } from "@/lib/audit";
import { requireAdminApi, requireSuperAdminApi } from "@/lib/auth";
import { deleteStorageKeysBestEffort } from "@/lib/cleanup";
import { formatCpf, isValidCpf, normalizeCpf } from "@/lib/cpf";
import { prisma } from "@/lib/prisma";
import { isValidUuid } from "@/lib/utils";

const UpdateParticipantSchema = z.object({
  fullName: z.string().trim().min(3, "Informe o nome completo").max(200),
  cpf: z.string().min(1, "Informe o CPF").max(20),
  email: z
    .string()
    .trim()
    .email("E-mail inválido")
    .max(255)
    .nullable()
    .optional()
    .or(z.literal("")),
});

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Identificador de participante inválido." },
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
    const parsed = UpdateParticipantSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dados inválidos." },
        { status: 400 },
      );
    }

    const cpf = normalizeCpf(parsed.data.cpf);
    if (!isValidCpf(cpf)) {
      return NextResponse.json({ error: "CPF inválido." }, { status: 400 });
    }

    const existingWithCpf = await prisma.participant.findUnique({
      where: { cpf },
      select: { id: true },
    });
    if (existingWithCpf && existingWithCpf.id !== id) {
      return NextResponse.json(
        { error: "Já existe outro participante cadastrado com este CPF." },
        { status: 409 },
      );
    }

    const updated = await prisma.participant.update({
      where: { id },
      data: {
        fullName: parsed.data.fullName.replace(/\s+/g, " ").trim(),
        cpf,
        email: parsed.data.email
          ? parsed.data.email.trim().toLowerCase()
          : null,
      },
    });

    return NextResponse.json({
      participant: {
        ...updated,
        cpfFormatted: formatCpf(updated.cpf),
      },
    });
  } catch (err) {
    console.error("Erro ao atualizar participante:", err);
    return NextResponse.json(
      { error: "Erro ao atualizar participante." },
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
        { error: "Identificador de participante inválido." },
        { status: 400 },
      );
    }

    const existing = await prisma.participant.findUnique({
      where: { id },
      select: { id: true, fullName: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Participante não encontrado." },
        { status: 404 },
      );
    }

    const certs = await prisma.certificate.findMany({
      where: { enrollment: { participantId: id } },
      select: { pdfStorageKey: true },
    });
    const certKeys = certs.map((c) => c.pdfStorageKey);

    await prisma.participant.delete({ where: { id } });
    await deleteStorageKeysBestEffort(certKeys);

    await recordAdminAudit({
      actorId: guard.admin.id,
      actorEmail: guard.admin.email,
      action: "PARTICIPANT_DELETED",
      targetType: "Participant",
      targetId: id,
      headers: request.headers,
      metadata: {
        participantName: existing.fullName,
        deletedCertificates: certKeys.length,
      },
    });

    return NextResponse.json({
      ok: true,
      deletedCertificates: certKeys.length,
    });
  } catch (err) {
    console.error("Erro ao excluir participante:", err);
    return NextResponse.json(
      { error: "Erro ao excluir participante." },
      { status: 500 },
    );
  }
}
