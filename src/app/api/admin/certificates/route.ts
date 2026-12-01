import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { maskCpf } from "@/lib/cpf";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const moduleId = (request.nextUrl.searchParams.get("moduleId") || "").trim();
    const status = (request.nextUrl.searchParams.get("status") || "").trim();
    const search = (request.nextUrl.searchParams.get("search") || "").trim();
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

    const digits = search.replace(/\D/g, "");

    const where: Record<string, unknown> = {};
    if (status === "VALID" || status === "REVOKED") {
      where.status = status;
    }

    const enrollmentFilter: Record<string, unknown> = {};
    if (moduleId) {
      enrollmentFilter.moduleId = moduleId;
    }

    if (search) {
      where.OR = [
        { validationCode: { contains: search, mode: "insensitive" } },
        {
          enrollment: {
            participant: {
              fullName: { contains: search, mode: "insensitive" },
            },
          },
        },
        ...(digits
          ? [
              {
                enrollment: {
                  participant: { cpf: { contains: digits } },
                },
              },
            ]
          : []),
      ];
    }

    if (Object.keys(enrollmentFilter).length > 0) {
      where.enrollment = enrollmentFilter;
    }

    const [total, certificates] = await Promise.all([
      prisma.certificate.count({ where }),
      prisma.certificate.findMany({
        where,
        include: {
          enrollment: {
            include: {
              participant: true,
              module: {
                select: { id: true, code: true, name: true, periodLabel: true },
              },
            },
          },
        },
        orderBy: { generatedAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return NextResponse.json({
      total,
      page,
      pageSize,
      certificates: certificates.map((c) => ({
        id: c.id,
        validationCode: c.validationCode,
        status: c.status,
        generatedAt: c.generatedAt,
        participantName: c.enrollment.participant.fullName,
        maskedCpf: maskCpf(c.enrollment.participant.cpf),
        moduleId: c.enrollment.module.id,
        moduleCode: c.enrollment.module.code,
        moduleName: c.enrollment.module.name,
        downloadUrl: `/api/certificados/${c.id}/download`,
        validatePath: `/validar?codigo=${encodeURIComponent(c.validationCode)}`,
      })),
    });
  } catch (err) {
    console.error("Erro ao listar certificados:", err);
    return NextResponse.json(
      { error: "Erro ao listar certificados." },
      { status: 500 },
    );
  }
}
