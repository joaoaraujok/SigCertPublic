import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type ReportPeriodKey = "week" | "month" | "all";

function getPeriodStart(period: ReportPeriodKey): Date | null {
  const now = Date.now();
  if (period === "week") return new Date(now - 7 * 24 * 60 * 60 * 1000);
  if (period === "month") return new Date(now - 30 * 24 * 60 * 60 * 1000);
  return null;
}

export async function getDetailedReportData(
  period: ReportPeriodKey,
  moduleId: string | null,
) {
  const periodStart = getPeriodStart(period);
  const weekStart = getPeriodStart("week")!;
  const monthStart = getPeriodStart("month")!;
  const trendStart = new Date(Date.now() - 13 * 24 * 60 * 60 * 1000);
  trendStart.setUTCHours(0, 0, 0, 0);

  const moduleClause = moduleId
    ? Prisma.sql`AND "moduleId" = ${moduleId}`
    : Prisma.empty;
  const periodClause = periodStart
    ? Prisma.sql`AND "createdAt" >= ${periodStart}`
    : Prisma.empty;

  const [
    modules,
    totalUniqueParticipants,
    participantsWithEmail,
    enrollmentsTotalByModule,
    enrollmentsIssuedByModule,
    enrollmentsRevokedByModule,
    eventSummaryRows,
    searchBreakdownRows,
    downloadsByModuleRows,
    dailyTrendRows,
    recentEventsRaw,
    recentBatchesRaw,
  ] = await Promise.all([
    prisma.module.findMany({
      select: {
        id: true,
        code: true,
        name: true,
        periodLabel: true,
        workloadHours: true,
        _count: { select: { enrollments: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.participant.count(),
    prisma.participant.count({
      where: { email: { not: null, notIn: [""] } },
    }),
    prisma.enrollment.groupBy({
      by: ["moduleId"],
      where: moduleId ? { moduleId } : undefined,
      _count: { _all: true },
    }),
    prisma.enrollment.groupBy({
      by: ["moduleId"],
      where: {
        ...(moduleId ? { moduleId } : {}),
        certificate: { isNot: null },
      },
      _count: { _all: true },
    }),
    prisma.enrollment.groupBy({
      by: ["moduleId"],
      where: {
        ...(moduleId ? { moduleId } : {}),
        certificate: { status: "REVOKED" },
      },
      _count: { _all: true },
    }),
    prisma.$queryRaw<
      Array<{
        eventType: string;
        totalCount: number;
        weekCount: number;
        monthCount: number;
        filteredCount: number;
      }>
    >`
      SELECT
        "eventType"::text AS "eventType",
        COUNT(*)::int AS "totalCount",
        COUNT(*) FILTER (WHERE "createdAt" >= ${weekStart})::int AS "weekCount",
        COUNT(*) FILTER (WHERE "createdAt" >= ${monthStart})::int AS "monthCount",
        COUNT(*) FILTER (WHERE TRUE ${periodClause})::int AS "filteredCount"
      FROM "AccessEvent"
      WHERE TRUE ${moduleClause}
      GROUP BY "eventType"
    `,
    prisma.$queryRaw<
      Array<{
        searchBy: string | null;
        count: number;
      }>
    >`
      SELECT
        COALESCE("metadata"->>'searchBy', 'CPF') AS "searchBy",
        COUNT(*)::int AS "count"
      FROM "AccessEvent"
      WHERE "eventType" = 'PUBLIC_SEARCH'
        ${moduleClause}
        ${periodClause}
      GROUP BY 1
    `,
    prisma.$queryRaw<
      Array<{
        moduleId: string;
        downloadsCount: number;
        uniqueDownloadedCount: number;
      }>
    >`
      SELECT
        "moduleId",
        COUNT(*)::int AS "downloadsCount",
        COUNT(DISTINCT "certificateId")::int AS "uniqueDownloadedCount"
      FROM "AccessEvent"
      WHERE "eventType" = 'CERTIFICATE_DOWNLOAD'
        AND "moduleId" IS NOT NULL
        ${moduleClause}
        ${periodClause}
      GROUP BY "moduleId"
    `,
    prisma.$queryRaw<
      Array<{
        dayIso: string;
        eventType: string;
        count: number;
      }>
    >`
      SELECT
        TO_CHAR(DATE_TRUNC('day', "createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS "dayIso",
        "eventType"::text AS "eventType",
        COUNT(*)::int AS "count"
      FROM "AccessEvent"
      WHERE "createdAt" >= ${trendStart}
        ${moduleClause}
      GROUP BY 1, 2
    `,
    prisma.accessEvent.findMany({
      where: {
        ...(moduleId ? { moduleId } : {}),
        ...(periodStart ? { createdAt: { gte: periodStart } } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        module: { select: { code: true, name: true } },
        certificate: { select: { validationCode: true, status: true } },
      },
    }),
    prisma.generationBatch.findMany({
      where: moduleId ? { moduleId } : undefined,
      orderBy: { createdAt: "desc" },
      take: 20,
      include: {
        module: { select: { code: true, name: true } },
      },
    }),
  ]);

  const eventMap = new Map(
    eventSummaryRows.map((row) => [row.eventType, row]),
  );

  const searchStats = eventMap.get("PUBLIC_SEARCH") ?? {
    totalCount: 0,
    weekCount: 0,
    monthCount: 0,
    filteredCount: 0,
  };
  const valSuccessStats = eventMap.get("VALIDATION_SUCCESS") ?? {
    totalCount: 0,
    weekCount: 0,
    monthCount: 0,
    filteredCount: 0,
  };
  const valFailedStats = eventMap.get("VALIDATION_FAILED") ?? {
    totalCount: 0,
    weekCount: 0,
    monthCount: 0,
    filteredCount: 0,
  };
  const downloadStats = eventMap.get("CERTIFICATE_DOWNLOAD") ?? {
    totalCount: 0,
    weekCount: 0,
    monthCount: 0,
    filteredCount: 0,
  };

  let searchByCpf = 0;
  let searchByEmail = 0;
  for (const row of searchBreakdownRows) {
    if (row.searchBy === "EMAIL") searchByEmail += row.count;
    else searchByCpf += row.count;
  }

  const totalByMod = new Map(
    enrollmentsTotalByModule.map((r) => [r.moduleId, r._count._all]),
  );
  const issuedByMod = new Map(
    enrollmentsIssuedByModule.map((r) => [r.moduleId, r._count._all]),
  );
  const revokedByMod = new Map(
    enrollmentsRevokedByModule.map((r) => [r.moduleId, r._count._all]),
  );
  const downloadsByMod = new Map(
    downloadsByModuleRows.map((r) => [r.moduleId, r]),
  );

  let totalEnrollments = 0;
  let generatedCount = 0;
  let revokedCount = 0;
  for (const c of totalByMod.values()) totalEnrollments += c;
  for (const c of issuedByMod.values()) generatedCount += c;
  for (const c of revokedByMod.values()) revokedCount += c;
  const pendingCount = Math.max(0, totalEnrollments - generatedCount);

  const moduleBreakdown = modules
    .filter((m) => !moduleId || m.id === moduleId)
    .map((m) => {
      const total = totalByMod.get(m.id) ?? 0;
      const generated = issuedByMod.get(m.id) ?? 0;
      const revoked = revokedByMod.get(m.id) ?? 0;
      const dl = downloadsByMod.get(m.id);
      const uniqueDownloaded = dl?.uniqueDownloadedCount ?? 0;
      const withdrawalRate =
        total > 0
          ? Number(((uniqueDownloaded / total) * 100).toFixed(1))
          : 0;
      return {
        moduleId: m.id,
        code: m.code,
        name: m.name,
        periodLabel: m.periodLabel,
        workloadHours: m.workloadHours,
        participantsCount: total,
        generatedCount: generated,
        revokedCount: revoked,
        pendingCount: Math.max(0, total - generated),
        downloadsCount: dl?.downloadsCount ?? 0,
        uniqueDownloadedCount: uniqueDownloaded,
        withdrawalRate,
      };
    });

  const days = 14;
  const trendMap = new Map<
    string,
    { date: string; searches: number; downloads: number; validations: number }
  >();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const iso = d.toISOString().slice(0, 10);
    trendMap.set(iso, {
      date: `${iso.slice(8, 10)}/${iso.slice(5, 7)}`,
      searches: 0,
      downloads: 0,
      validations: 0,
    });
  }

  for (const row of dailyTrendRows) {
    const bucket = trendMap.get(row.dayIso);
    if (!bucket) continue;
    if (row.eventType === "PUBLIC_SEARCH") bucket.searches += row.count;
    else if (row.eventType === "CERTIFICATE_DOWNLOAD")
      bucket.downloads += row.count;
    else bucket.validations += row.count;
  }

  const emailCoveragePercent =
    totalUniqueParticipants > 0
      ? Number(
          ((participantsWithEmail / totalUniqueParticipants) * 100).toFixed(1),
        )
      : 0;

  return {
    period,
    moduleId,
    overview: {
      modulesCount: modules.length,
      totalUniqueParticipants,
      participantsWithEmail,
      emailCoveragePercent,
      totalEnrollments,
      generatedCount,
      revokedCount,
      pendingCount,
    },
    searches: {
      filteredTotal: searchStats.filteredCount,
      byCpf: searchByCpf,
      byEmail: searchByEmail,
      week: searchStats.weekCount,
      month: searchStats.monthCount,
      all: searchStats.totalCount,
    },
    validations: {
      filteredTotal:
        valSuccessStats.filteredCount + valFailedStats.filteredCount,
      validCount: valSuccessStats.filteredCount,
      invalidCount: valFailedStats.filteredCount,
      week: valSuccessStats.weekCount + valFailedStats.weekCount,
      month: valSuccessStats.monthCount + valFailedStats.monthCount,
      all: valSuccessStats.totalCount + valFailedStats.totalCount,
    },
    downloads: {
      filteredTotal: downloadStats.filteredCount,
      week: downloadStats.weekCount,
      month: downloadStats.monthCount,
      all: downloadStats.totalCount,
    },
    moduleBreakdown,
    dailyTrend: Array.from(trendMap.values()),
    recentEvents: recentEventsRaw.map((ev) => ({
      id: ev.id,
      eventType: ev.eventType,
      moduleCode: ev.module?.code ?? null,
      moduleName: ev.module?.name ?? null,
      validationCode: ev.certificate?.validationCode ?? null,
      metadata: ev.metadata,
      createdAt: ev.createdAt,
    })),
    recentBatches: recentBatchesRaw.map((b) => ({
      id: b.id,
      moduleCode: b.module.code,
      moduleName: b.module.name,
      status: b.status,
      totalCount: b.totalCount,
      processedCount: b.processedCount,
      failedCount: b.failedCount,
      regenerateExisting: b.regenerateExisting,
      createdAt: b.createdAt,
    })),
  };
}
