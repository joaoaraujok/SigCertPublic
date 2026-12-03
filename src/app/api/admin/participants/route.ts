import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAdminAudit } from "@/lib/audit";
import { requireAdminApi, requireSuperAdminApi } from "@/lib/auth";
import {
  DeleteAllParticipantsSchema,
  deleteStorageKeysBestEffort,
} from "@/lib/cleanup";
import { formatCpf, isValidCpf, normalizeCpf } from "@/lib/cpf";
import { prisma } from "@/lib/prisma";
import { cancelActiveBatchesForScope } from "@/lib/queue";
import { consumeRateLimit } from "@/lib/rate-limit";
import { isValidUuid } from "@/lib/utils";

const CreateParticipantSchema = z.object({
  fullName: z.string().trim().min(3, "Informe o nome completo").max(200),
  cpf: z.string().min(1, "Informe o CPF").max(20),
  email: z
    .string()
    .trim()
    .email("E-mail inválido")
    .max(255)
    .optional()
    .or(z.literal("")),
  moduleId: z.string().uuid().optional().or(z.literal("")),
});

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const q = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 120);
    const moduleId = (request.nextUrl.searchParams.get("moduleId") || "").trim();
    if (moduleId && !isValidUuid(moduleId)) {
      return NextResponse.json(
        { error: "Identificador de módulo inválido." },
        { status: 400 },
      );
    }
    const page = Math.max(
      1,
      Number.parseInt(request.nextUrl.searchParams.get("page") || "1", 10) || 1,
    );
    const pageSize = Math.min(
      100,
      Math.max(
        10,
        Number.parseInt(request.nextUrl.searchParams.get("pageSize") || "25", 10) || 25,
      ),
    );

    const digits = q.replace(/\D/g, "");
    const where: Record<string, unknown> = {};

    if (q) {
      where.OR = [
        { fullName: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        ...(digits ? [{ cpf: { contains: digits } }] : []),
      ];
    }

    if (moduleId) {
      where.enrollments = { some: { moduleId } };
    }

    const [total, items] = await Promise.all([
      prisma.participant.count({ where }),
      prisma.participant.findMany({
        where,
        include: {
          enrollments: {
            include: {
              module: { select: { id: true, code: true, name: true } },
              certificate: {
                select: { id: true, validationCode: true, status: true },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return NextResponse.json({
      total,
      page,
      pageSize,
      participants: items.map((p) => ({
        ...p,
        cpfFormatted: formatCpf(p.cpf),
      })),
    });
  } catch (err) {
    console.error("Erro ao listar pessoas:", err);
    return NextResponse.json(
      { error: "Erro ao listar participantes." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Corpo da requisição JSON inválido." },
        { status: 400 },
      );
    }
    const parsed = CreateParticipantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dados inválidos." },
        { status: 400 },
      );
    }

    const cpf = normalizeCpf(parsed.data.cpf);
    if (!isValidCpf(cpf)) {
      return NextResponse.json(
        { error: "CPF inválido. Verifique os dígitos verificadores." },
        { status: 400 },
      );
    }

    const email = parsed.data.email
      ? parsed.data.email.trim().toLowerCase()
      : null;
    const moduleId = parsed.data.moduleId || null;

    if (moduleId) {
      const targetMod = await prisma.module.findUnique({
        where: { id: moduleId },
        select: { id: true },
      });
      if (!targetMod) {
        return NextResponse.json(
          { error: "Módulo selecionado não encontrado." },
          { status: 404 },
        );
      }
    }

    // Deduplicação inteligente por CPF
    const participant = await prisma.participant.upsert({
      where: { cpf },
      update: {
        fullName: parsed.data.fullName.replace(/\s+/g, " ").trim(),
        ...(email ? { email } : {}),
      },
      create: {
        fullName: parsed.data.fullName.replace(/\s+/g, " ").trim(),
        cpf,
        email,
      },
    });

    if (moduleId) {
      await prisma.enrollment.upsert({
        where: {
          moduleId_participantId: {
            moduleId,
            participantId: participant.id,
          },
        },
        update: {},
        create: {
          moduleId,
          participantId: participant.id,
        },
      });
    }

    return NextResponse.json(
      {
        participant: {
          ...participant,
          cpfFormatted: formatCpf(participant.cpf),
        },
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("Erro ao cadastrar participante:", err);
    return NextResponse.json(
      { error: "Erro ao cadastrar participante." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const guard = await requireSuperAdminApi();
    if (guard.errorResponse) return guard.errorResponse;

    const rl = consumeRateLimit(
      `bulk-delete-participants:${guard.admin.id}`,
      10,
      60 * 1000,
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas exclusões em sequência. Aguarde instantes." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = DeleteAllParticipantsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            "Confirmação inválida. Informe { confirm: \"EXCLUIR_TODAS_PESSOAS\" }.",
        },
        { status: 400 },
      );
    }

    await cancelActiveBatchesForScope();

    const certs = await prisma.certificate.findMany({
      select: { pdfStorageKey: true },
    });
    const certKeys = certs.map((c) => c.pdfStorageKey);

    const result = await prisma.participant.deleteMany({});
    await deleteStorageKeysBestEffort(certKeys);

    await recordAdminAudit({
      actorId: guard.admin.id,
      actorEmail: guard.admin.email,
      action: "PARTICIPANTS_DELETED_ALL",
      targetType: "Participant",
      headers: request.headers,
      metadata: {
        deletedParticipants: result.count,
        deletedCertificates: certKeys.length,
      },
    });

    return NextResponse.json({
      ok: true,
      deletedParticipants: result.count,
      deletedCertificates: certKeys.length,
    });
  } catch (err) {
    console.error("Erro ao excluir todas as pessoas:", err);
    return NextResponse.json(
      { error: "Erro ao excluir todos os participantes." },
      { status: 500 },
    );
  }
}
