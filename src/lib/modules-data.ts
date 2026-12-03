import { prisma } from "@/lib/prisma";

export async function listModulesCompact() {
  return prisma.module.findMany({
    select: {
      id: true,
      code: true,
      name: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function listModulesSummary() {
  const [modules, issuedByModule] = await Promise.all([
    prisma.module.findMany({
      include: {
        template: {
          select: {
            id: true,
            frontImageKey: true,
            backImageKey: true,
          },
        },
        _count: {
          select: { enrollments: true, syllabusItems: true },
        },
      },
      orderBy: { createdAt: "desc" },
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

  return {
    modules: modules.map((m) => ({
      id: m.id,
      code: m.code,
      name: m.name,
      periodLabel: m.periodLabel,
      workloadHours: m.workloadHours,
      validationPrefix: m.validationPrefix,
      validationYear: m.validationYear,
      issuedCount: issuedMap.get(m.id) ?? 0,
      template: m.template,
      _count: m._count,
    })),
  };
}
