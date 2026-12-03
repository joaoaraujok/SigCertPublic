import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAdminAudit } from "@/lib/audit";
import { requireAdminApi, requireSuperAdminApi } from "@/lib/auth";
import { deleteStorageKeysBestEffort } from "@/lib/cleanup";
import { formatPeriodLabel, isValidPeriodRange } from "@/lib/period";
import { prisma } from "@/lib/prisma";
import { cancelActiveBatchesForScope } from "@/lib/queue";
import { isValidUuid } from "@/lib/utils";
import { sanitizeValidationPrefix } from "@/lib/validation-code";

const SyllabusItemSchema = z.object({
  order: z.number().int().min(1).max(1000),
  contentType: z.string().trim().min(1, "Informe o tipo de conteúdo").max(120),
  contentName: z.string().trim().min(1, "Informe a temática").max(500),
  hours: z.number().int().min(1, "Carga horária deve ser maior que zero").max(10_000),
});

const UpdateModuleSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do módulo").max(250),
  periodLabel: z.string().trim().max(150).optional().default(""),
  startMonth: z.number().int().min(1).max(12).nullable().optional(),
  startYear: z.number().int().min(1990).max(2100).nullable().optional(),
  endMonth: z.number().int().min(1).max(12).nullable().optional(),
  endYear: z.number().int().min(1990).max(2100).nullable().optional(),
  workloadHours: z.number().int().min(1, "Informe a carga horária total").max(50_000),
  validationPrefix: z.string().trim().min(2).max(40).default("ARAPIRACA"),
  validationYear: z.number().int().min(2000).max(2100).default(2026),
  syllabusItems: z.array(SyllabusItemSchema).max(200),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Identificador de módulo inválido." },
        { status: 400 },
      );
    }
    const mod = await prisma.module.findUnique({
      where: { id },
      include: {
        syllabusItems: { orderBy: { order: "asc" } },
        template: true,
        _count: { select: { enrollments: true } },
      },
    });

    if (!mod) {
      return NextResponse.json(
        { error: "Módulo não encontrado." },
        { status: 404 },
      );
    }

    return NextResponse.json({ module: mod });
  } catch (err) {
    console.error("Erro ao buscar módulo:", err);
    return NextResponse.json(
      { error: "Erro ao buscar módulo." },
      { status: 500 },
    );
  }
}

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
        { error: "Identificador de módulo inválido." },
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
    const parsed = UpdateModuleSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dados inválidos." },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const hasStructuredPeriod =
      data.startMonth != null &&
      data.startYear != null &&
      data.endMonth != null &&
      data.endYear != null;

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
            error: `A soma do conteúdo programático (${sumHours}h) diverge da carga horária total do módulo (${data.workloadHours}h).`,
          },
          { status: 400 },
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.syllabusItem.deleteMany({ where: { moduleId: id } });
      return tx.module.update({
        where: { id },
        data: {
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
          template: true,
        },
      });
    });

    return NextResponse.json({ module: updated });
  } catch (err) {
    console.error("Erro ao atualizar módulo:", err);
    return NextResponse.json(
      { error: "Erro ao atualizar módulo." },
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
        { error: "Identificador de módulo inválido." },
        { status: 400 },
      );
    }

    const existing = await prisma.module.findUnique({
      where: { id },
      select: {
        id: true,
        code: true,
        name: true,
        template: {
          select: { frontImageKey: true, backImageKey: true },
        },
      },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Módulo não encontrado." },
        { status: 404 },
      );
    }

    await cancelActiveBatchesForScope(id);

    const certs = await prisma.certificate.findMany({
      where: { enrollment: { moduleId: id } },
      select: { pdfStorageKey: true },
    });
    const certKeys = certs.map((c) => c.pdfStorageKey);
    const storageKeys = [
      existing.template?.frontImageKey,
      existing.template?.backImageKey,
      ...certKeys,
    ];

    await prisma.module.delete({ where: { id } });
    await deleteStorageKeysBestEffort(storageKeys);

    await recordAdminAudit({
      actorId: guard.admin.id,
      actorEmail: guard.admin.email,
      action: "MODULE_DELETED",
      targetType: "Module",
      targetId: id,
      headers: request.headers,
      metadata: {
        moduleCode: existing.code,
        moduleName: existing.name,
        deletedCertificates: certKeys.length,
      },
    });

    return NextResponse.json({
      ok: true,
      deletedCertificates: certKeys.length,
    });
  } catch (err) {
    console.error("Erro ao excluir módulo:", err);
    return NextResponse.json(
      { error: "Erro ao excluir módulo." },
      { status: 500 },
    );
  }
}
