import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";
import { generateUniqueModuleCode } from "@/lib/module-code";
import { formatPeriodLabel, isValidPeriodRange } from "@/lib/period";
import { prisma } from "@/lib/prisma";
import { sanitizeValidationPrefix } from "@/lib/validation-code";

const SyllabusItemSchema = z.object({
  order: z.number().int().min(1),
  contentType: z.string().trim().min(1, "Informe o tipo de conteúdo"),
  contentName: z.string().trim().min(1, "Informe a temática"),
  hours: z.number().int().min(1, "Carga horária deve ser maior que zero"),
});

const CreateModuleSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do módulo"),
  periodLabel: z.string().trim().optional().default(""),
  startMonth: z.number().int().min(1).max(12).optional(),
  startYear: z.number().int().min(1990).max(2100).optional(),
  endMonth: z.number().int().min(1).max(12).optional(),
  endYear: z.number().int().min(1990).max(2100).optional(),
  workloadHours: z.number().int().min(1, "Informe a carga horária total"),
  validationPrefix: z.string().trim().min(2).default("ARAPIRACA"),
  validationYear: z.number().int().min(2000).max(2100).default(2026),
  syllabusItems: z.array(SyllabusItemSchema).default([]),
});

export async function GET() {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const [modules, certCounts, issuedByModule] = await Promise.all([
      prisma.module.findMany({
        include: {
          syllabusItems: { orderBy: { order: "asc" } },
          template: {
            select: {
              id: true,
              frontImageKey: true,
              backImageKey: true,
              updatedAt: true,
            },
          },
          _count: {
            select: { enrollments: true, syllabusItems: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.certificate.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.enrollment.groupBy({
        by: ["moduleId"],
        where: { certificate: { isNot: null } },
        _count: { _all: true },
      }),
    ]);

    const issuedMap = new Map<string, number>();
    for (const item of issuedByModule) {
      issuedMap.set(item.moduleId, item._count._all);
    }

    return NextResponse.json({
      modules: modules.map((m) => ({
        ...m,
        issuedCount: issuedMap.get(m.id) ?? 0,
      })),
      totalCertificates: certCounts.reduce((acc, c) => acc + c._count._all, 0),
    });
  } catch (err) {
    console.error("Erro ao listar módulos:", err);
    return NextResponse.json(
      { error: "Erro ao listar módulos." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const body = await request.json();
    const parsed = CreateModuleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dados inválidos." },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const hasStructuredPeriod =
      data.startMonth !== undefined &&
      data.startYear !== undefined &&
      data.endMonth !== undefined &&
      data.endYear !== undefined;

    let resolvedPeriodLabel = data.periodLabel;
    if (hasStructuredPeriod) {
      if (
        !isValidPeriodRange(
          data.startMonth!,
          data.startYear!,
          data.endMonth!,
          data.endYear!,
        )
      ) {
        return NextResponse.json(
          {
            error:
              "O mês/ano de término não pode ser anterior ao mês/ano de início.",
          },
          { status: 400 },
        );
      }
      resolvedPeriodLabel = formatPeriodLabel({
        startMonth: data.startMonth!,
        startYear: data.startYear!,
        endMonth: data.endMonth!,
        endYear: data.endYear!,
      });
    } else if (resolvedPeriodLabel.length < 2) {
      return NextResponse.json(
        { error: "Informe o período de realização (mês/ano inicial e final)." },
        { status: 400 },
      );
    }

    if (data.syllabusItems.length > 0) {
      const sumHours = data.syllabusItems.reduce((acc, i) => acc + i.hours, 0);
      if (sumHours !== data.workloadHours) {
        return NextResponse.json(
          {
            error: `A soma da carga horária do conteúdo programático (${sumHours}h) deve corresponder à carga horária total do módulo (${data.workloadHours}h).`,
          },
          { status: 400 },
        );
      }
    }

    const code = await generateUniqueModuleCode();
    const created = await prisma.module.create({
      data: {
        code,
        name: data.name,
        periodLabel: resolvedPeriodLabel,
        startMonth: data.startMonth ?? null,
        startYear: data.startYear ?? null,
        endMonth: data.endMonth ?? null,
        endYear: data.endYear ?? null,
        workloadHours: data.workloadHours,
        validationPrefix: sanitizeValidationPrefix(data.validationPrefix),
        validationYear: data.validationYear,
        syllabusItems: {
          create: data.syllabusItems.map((item, idx) => ({
            order: idx + 1,
            contentType: item.contentType,
            contentName: item.contentName,
            hours: item.hours,
          })),
        },
      },
      include: {
        syllabusItems: { orderBy: { order: "asc" } },
      },
    });

    return NextResponse.json({ module: created }, { status: 201 });
  } catch (err) {
    console.error("Erro ao criar módulo:", err);
    return NextResponse.json(
      { error: "Erro ao cadastrar módulo." },
      { status: 500 },
    );
  }
}
