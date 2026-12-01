import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isValidUuid } from "@/lib/utils";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const { id: moduleId } = await context.params;
    if (!isValidUuid(moduleId)) {
      return NextResponse.json(
        { error: "Identificador de módulo inválido." },
        { status: 400 },
      );
    }

    const [
      mod,
      totalEnrollments,
      generatedCount,
      latestBatch,
    ] = await Promise.all([
      prisma.module.findUnique({
        where: { id: moduleId },
        include: {
          syllabusItems: { select: { hours: true } },
          template: true,
        },
      }),
      prisma.enrollment.count({ where: { moduleId } }),
      prisma.enrollment.count({
        where: { moduleId, certificate: { isNot: null } },
      }),
      prisma.generationBatch.findFirst({
        where: { moduleId },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    if (!mod) {
      return NextResponse.json(
        { error: "Módulo não encontrado." },
        { status: 404 },
      );
    }

    const pendingCount = Math.max(0, totalEnrollments - generatedCount);
    const syllabusHoursSum = mod.syllabusItems.reduce(
      (acc, i) => acc + i.hours,
      0,
    );

    const checklist = {
      moduleOk: Boolean(mod.name && mod.periodLabel && mod.workloadHours > 0),
      syllabusOk:
        mod.syllabusItems.length > 0 && syllabusHoursSum === mod.workloadHours,
      participantsOk: totalEnrollments > 0,
      templateOk: Boolean(
        mod.template && mod.template.frontImageKey && mod.template.backImageKey,
      ),
    };

    return NextResponse.json({
      module: {
        id: mod.id,
        code: mod.code,
        name: mod.name,
        workloadHours: mod.workloadHours,
        syllabusHoursSum,
      },
      counts: {
        totalEnrollments,
        generatedCount,
        pendingCount,
      },
      checklist,
      readyToGenerate:
        checklist.moduleOk &&
        checklist.syllabusOk &&
        checklist.participantsOk &&
        checklist.templateOk,
      latestBatch,
    });
  } catch (err) {
    console.error("Erro ao verificar status de geração:", err);
    return NextResponse.json(
      { error: "Erro ao consultar status de geração." },
      { status: 500 },
    );
  }
}
