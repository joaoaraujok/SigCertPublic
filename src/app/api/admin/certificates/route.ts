import { NextResponse, type NextRequest } from "next/server";
import { recordAdminAudit } from "@/lib/audit";
import { requireAdminApi, requireSuperAdminApi } from "@/lib/auth";
import {
  DeleteCertificatesBulkSchema,
  deleteStorageKeysBestEffort,
} from "@/lib/cleanup";
import { maskCpf } from "@/lib/cpf";
import { prisma } from "@/lib/prisma";
import { cancelActiveBatchesForScope } from "@/lib/queue";
import { consumeRateLimit } from "@/lib/rate-limit";
import { isValidUuid } from "@/lib/utils";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const moduleId = (request.nextUrl.searchParams.get("moduleId") || "").trim();
    if (moduleId && !isValidUuid(moduleId)) {
      return NextResponse.json(
        { error: "Identificador de módulo inválido." },
        { status: 400 },
      );
    }
    const status = (request.nextUrl.searchParams.get("status") || "").trim();
    const search = (request.nextUrl.searchParams.get("search") || "")
      .trim()
      .slice(0, 120);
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

export async function DELETE(request: NextRequest) {
  try {
    const guard = await requireSuperAdminApi();
    if (guard.errorResponse) return guard.errorResponse;

    const rl = consumeRateLimit(
      `bulk-delete-certs:${guard.admin.id}`,
      10,
      60 * 1000,
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas exclusões em sequência. Aguarde instantes." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = DeleteCertificatesBulkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Parâmetros ou confirmação de exclusão inválidos.",
        },
        { status: 400 },
      );
    }

    const data = parsed.data;
    if (data.scope === "module") {
      const mod = await prisma.module.findUnique({
        where: { id: data.moduleId },
        select: { id: true, code: true },
      });
      if (!mod) {
        return NextResponse.json(
          { error: "Módulo não encontrado." },
          { status: 404 },
        );
      }

      await cancelActiveBatchesForScope(data.moduleId);

      const certs = await prisma.certificate.findMany({
        where: { enrollment: { moduleId: data.moduleId } },
        select: { pdfStorageKey: true },
      });
      const keys = certs.map((c) => c.pdfStorageKey);

      const result = await prisma.certificate.deleteMany({
        where: { enrollment: { moduleId: data.moduleId } },
      });
      await deleteStorageKeysBestEffort(keys);

      await recordAdminAudit({
        actorId: guard.admin.id,
        actorEmail: guard.admin.email,
        action: "CERTIFICATES_DELETED_BY_MODULE",
        targetType: "Module",
        targetId: data.moduleId,
        headers: request.headers,
        metadata: { moduleCode: mod.code, deletedCertificates: result.count },
      });

      return NextResponse.json({
        ok: true,
        deletedCertificates: result.count,
      });
    }

    await cancelActiveBatchesForScope();

    const certs = await prisma.certificate.findMany({
      select: { pdfStorageKey: true },
    });
    const keys = certs.map((c) => c.pdfStorageKey);

    const result = await prisma.certificate.deleteMany({});
    await deleteStorageKeysBestEffort(keys);

    await recordAdminAudit({
      actorId: guard.admin.id,
      actorEmail: guard.admin.email,
      action: "CERTIFICATES_DELETED_ALL",
      targetType: "Certificate",
      headers: request.headers,
      metadata: { deletedCertificates: result.count },
    });

    return NextResponse.json({
      ok: true,
      deletedCertificates: result.count,
    });
  } catch (err) {
    console.error("Erro ao excluir certificados em lote:", err);
    return NextResponse.json(
      { error: "Erro ao excluir certificados." },
      { status: 500 },
    );
  }
}
