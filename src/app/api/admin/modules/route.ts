import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAdminAudit } from "@/lib/audit";
import { requireAdminApi, requireSuperAdminApi } from "@/lib/auth";
import {
  DeleteAllModulesSchema,
  deleteStorageKeysBestEffort,
} from "@/lib/cleanup";
import { generateUniqueModuleCode } from "@/lib/module-code";
import { listModulesCompact, listModulesSummary } from "@/lib/modules-data";
import { formatPeriodLabel, isValidPeriodRange } from "@/lib/period";
import { prisma } from "@/lib/prisma";
import { cancelActiveBatchesForScope } from "@/lib/queue";
import { consumeRateLimit } from "@/lib/rate-limit";
import { sanitizeValidationPrefix } from "@/lib/validation-code";

const SyllabusItemSchema = z.object({
  order: z.number().int().min(1).max(1000),
  contentType: z.string().trim().min(1, "Informe o tipo de conteúdo").max(120),
  contentName: z.string().trim().min(1, "Informe a temática").max(500),
  hours: z.number().int().min(1, "Carga horária deve ser maior que zero").max(10_000),
});

const CreateModuleSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do módulo").max(250),
  periodLabel: z.string().trim().max(150).optional().default(""),
  startMonth: z.number().int().min(1).max(12).optional(),
  startYear: z.number().int().min(1990).max(2100).optional(),
  endMonth: z.number().int().min(1).max(12).optional(),
  endYear: z.number().int().min(1990).max(2100).optional(),
  workloadHours: z.number().int().min(1, "Informe a carga horária total").max(50_000),
  validationPrefix: z.string().trim().min(2).max(40).default("ARAPIRACA"),
  validationYear: z.number().int().min(2000).max(2100).default(2026),
  syllabusItems: z.array(SyllabusItemSchema).max(200).default([]),
});

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const compact = request.nextUrl.searchParams.get("compact") === "1";
    if (compact) {
      const modules = await listModulesCompact();
      return NextResponse.json({ modules });
    }

    const result = await listModulesSummary();
    return NextResponse.json(result);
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

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Corpo da requisição JSON inválido." },
        { status: 400 },
      );
    }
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

export async function DELETE(request: NextRequest) {
  try {
    const guard = await requireSuperAdminApi();
    if (guard.errorResponse) return guard.errorResponse;

    const rl = consumeRateLimit(`bulk-delete-modules:${guard.admin.id}`, 10, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas exclusões em sequência. Aguarde instantes." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = DeleteAllModulesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            "Confirmação inválida. Informe { confirm: \"EXCLUIR_TODOS_MODULOS\" }.",
        },
        { status: 400 },
      );
    }

    await cancelActiveBatchesForScope();

    const [templates, certs] = await Promise.all([
      prisma.certificateTemplate.findMany({
        select: { frontImageKey: true, backImageKey: true },
      }),
      prisma.certificate.findMany({
        select: { pdfStorageKey: true },
      }),
    ]);

    const certKeys = certs.map((c) => c.pdfStorageKey);
    const storageKeys = [
      ...templates.flatMap((t) => [t.frontImageKey, t.backImageKey]),
      ...certKeys,
    ];

    const result = await prisma.module.deleteMany({});
    await deleteStorageKeysBestEffort(storageKeys);

    await recordAdminAudit({
      actorId: guard.admin.id,
      actorEmail: guard.admin.email,
      action: "MODULES_DELETED_ALL",
      targetType: "Module",
      headers: request.headers,
      metadata: {
        deletedModules: result.count,
        deletedCertificates: certKeys.length,
      },
    });

    return NextResponse.json({
      ok: true,
      deletedModules: result.count,
      deletedCertificates: certKeys.length,
    });
  } catch (err) {
    console.error("Erro ao excluir todos os módulos:", err);
    return NextResponse.json(
      { error: "Erro ao excluir todos os módulos." },
      { status: 500 },
    );
  }
}
