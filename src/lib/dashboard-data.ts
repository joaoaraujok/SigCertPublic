import { prisma } from "@/lib/prisma";

export interface DashboardDataPayload {
  summary: {
    modulesCount: number;
    uniqueParticipantsCount: number;
    totalEnrollments: number;
    issuedCertificatesCount: number;
    pendingCertificatesCount: number;
    downloadsLast30Days: number;
  };
  recentModules: Array<{
    id: string;
    code: string;
    name: string;
    periodLabel: string;
    workloadHours: number;
    syllabusCount: number;
    enrollmentsCount: number;
    issuedCount: number;
    pendingCount: number;
    templateReady: boolean;
  }>;
  recentBatches: Array<{
    id: string;
    moduleId: string;
    moduleCode: string;
    moduleName: string;
    status: string;
    totalCount: number;
    processedCount: number;
    failedCount: number;
    createdAt: string;
  }>;
  moduleChart: Array<{
    code: string;
    name: string;
    participantes: number;
    emitidos: number;
  }>;
}

export async function getDashboardData(): Promise<DashboardDataPayload> {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [
    modulesCount,
    topModules,
    uniqueParticipantsCount,
    totalEnrollments,
    issuedCertificatesCount,
    downloadsLast30Days,
    recentBatches,
    issuedByModuleRows,
  ] = await Promise.all([
    prisma.module.count(),
    prisma.module.findMany({
      take: 8,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        code: true,
        name: true,
        periodLabel: true,
        workloadHours: true,
        template: {
          select: { frontImageKey: true, backImageKey: true },
        },
        _count: {
          select: { enrollments: true, syllabusItems: true },
        },
      },
    }),
    prisma.participant.count(),
    prisma.enrollment.count(),
    prisma.certificate.count(),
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

  const pendingCertificatesCount = Math.max(
    0,
    totalEnrollments - issuedCertificatesCount,
  );

  const issuedMap = new Map<string, number>();
  for (const row of issuedByModuleRows) {
    issuedMap.set(row.moduleId, row._count._all);
  }

  const recentModules = topModules.slice(0, 6).map((m) => {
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

  const moduleChart = topModules.map((m) => ({
    code: m.code,
    name: m.name,
    participantes: m._count.enrollments,
    emitidos: issuedMap.get(m.id) ?? 0,
  }));

  return {
    summary: {
      modulesCount,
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
      createdAt: b.createdAt.toISOString(),
    })),
    moduleChart,
  };
}
