import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";
import { formatCpf, isValidCpf, normalizeCpf } from "@/lib/cpf";
import { prisma } from "@/lib/prisma";

const CreateParticipantSchema = z.object({
  fullName: z.string().trim().min(3, "Informe o nome completo"),
  cpf: z.string().min(1, "Informe o CPF"),
  email: z
    .string()
    .trim()
    .email("E-mail inválido")
    .optional()
    .or(z.literal("")),
  moduleId: z.string().uuid().optional().or(z.literal("")),
});

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const q = (request.nextUrl.searchParams.get("q") || "").trim();
    const moduleId = (request.nextUrl.searchParams.get("moduleId") || "").trim();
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

    const body = await request.json();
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
