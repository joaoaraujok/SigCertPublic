import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [
      modules,
      uniqueParticipantsCount,
      totalEnrollments,
      issuedCertificatesCount,
      pendingCertificatesCount,
      downloadsLast30Days,
      recentBatches,
      issuedByModuleRows,
    ] = await Promise.all([
      prisma.module.findMany({
        include: {
          template: {
            select: { frontImageKey: true, backImageKey: true },
          },
          _count: {
            select: { enrollments: true, syllabusItems: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.participant.count(),
      prisma.enrollment.count(),
      prisma.certificate.count(),
      prisma.enrollment.count({ where: { certificate: null } }),
      prisma.accessEvent.count({
        where: {
          eventType: "CERTIFICATE_DOWNLOAD",
          createdAt: { gte: thirtyDaysAgo },
        },
      }),
      prisma.generationBatch.findMany({
        take: 5,
        orderBy: { createdAt: "desc" },
        include: {
          module: { select: { id: true, code: true, name: true } },
        },
      }),
      prisma.enrollment.groupBy({
        by: ["moduleId"],
        where: { certificate: { isNot: null } },
        _count: { _all: true },
      }),
    ]);

    const issuedMap = new Map<string, number>();
    for (const row of issuedByModuleRows) {
      issuedMap.set(row.moduleId, row._count._all);
    }

    const recentModules = modules.slice(0, 6).map((m) => {
      const issued = issuedMap.get(m.id) ?? 0;
      const enrolled = m._count.enrollments;
      return {
        id: m.id,
        code: m.code,
        name: m.name,
        periodLabel: m.periodLabel,
        workloadHours: m.workloadHours,
        syllabusCount: m._count.syllabusItems,
        enrollmentsCount: enrolled,
        issuedCount: issued,
        pendingCount: Math.max(0, enrolled - issued),
        templateReady: Boolean(
          m.template?.frontImageKey && m.template?.backImageKey,
        ),
      };
    });

    const moduleChart = modules.slice(0, 8).map((m) => ({
      code: m.code,
      name: m.name,
      participantes: m._count.enrollments,
      emitidos: issuedMap.get(m.id) ?? 0,
    }));

    return NextResponse.json({
      summary: {
        modulesCount: modules.length,
        uniqueParticipantsCount,
        totalEnrollments,
        issuedCertificatesCount,
        pendingCertificatesCount,
        downloadsLast30Days,
      },
      recentModules,
      recentBatches: recentBatches.map((b) => ({
        id: b.id,
        moduleId: b.moduleId,
        moduleCode: b.module.code,
        moduleName: b.module.name,
        status: b.status,
        totalCount: b.totalCount,
        processedCount: b.processedCount,
        failedCount: b.failedCount,
        createdAt: b.createdAt,
      })),
      moduleChart,
    });
  } catch (err) {
    console.error("Erro ao carregar dashboard:", err);
    return NextResponse.json(
      { error: "Erro ao carregar dados do dashboard." },
      { status: 500 },
    );
  }
}
