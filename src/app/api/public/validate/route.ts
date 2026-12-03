import { NextResponse, type NextRequest } from "next/server";
import { maskCpf } from "@/lib/cpf";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";
import { groupSyllabusItems } from "@/lib/syllabus";
import { normalizeValidationCode } from "@/lib/validation-code";

export async function GET(request: NextRequest) {
  try {
    const ip = getClientIpFromHeaders(request.headers);
    const rl = consumeRateLimit(`public-validate:${ip}`, 40, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error:
            "Muitas solicitações de validação. Aguarde alguns instantes e tente novamente.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        },
      );
    }

    const rawCode = request.nextUrl.searchParams.get("codigo") || "";
    const code = normalizeValidationCode(rawCode);

    if (!code || code.length > 64) {
      return NextResponse.json(
        { error: "Informe um código de validação válido." },
        { status: 400 },
      );
    }

    const cert = await prisma.certificate.findFirst({
      where: {
        validationCode: { equals: code, mode: "insensitive" },
      },
      include: {
        enrollment: {
          include: {
            participant: true,
            module: {
              include: {
                syllabusItems: { orderBy: { order: "asc" } },
              },
            },
          },
        },
      },
    });

    if (!cert || cert.status === "REVOKED") {
      await prisma.accessEvent.create({
        data: {
          eventType: "VALIDATION_FAILED",
          moduleId: cert?.enrollment.moduleId ?? null,
          certificateId: cert?.id ?? null,
          metadata: {
            reason: cert ? "REVOKED" : "NOT_FOUND",
            code: code.slice(0, 64),
          },
        },
      });

      return NextResponse.json(
        {
          valid: false,
          status: cert ? "REVOKED" : "NOT_FOUND",
          message: cert
            ? "Este certificado foi revogado pela instituição emissora."
            : "Nenhum certificado encontrado para o código informado.",
        },
        {
          status: cert ? 200 : 404,
          headers: {
            "Cache-Control": "no-store",
            "X-Robots-Tag": "noindex, nofollow",
          },
        },
      );
    }

    await prisma.accessEvent.create({
      data: {
        eventType: "VALIDATION_SUCCESS",
        moduleId: cert.enrollment.moduleId,
        certificateId: cert.id,
        metadata: { code: cert.validationCode },
      },
    });

    const grouped = groupSyllabusItems(cert.enrollment.module.syllabusItems);

    return NextResponse.json(
      {
        valid: true,
        status: cert.status,
        certificate: {
          id: cert.id,
          validationCode: cert.validationCode,
          generatedAt: cert.generatedAt,
          participantName: cert.enrollment.participant.fullName,
          maskedCpf: maskCpf(cert.enrollment.participant.cpf),
          moduleName: cert.enrollment.module.name,
          moduleCode: cert.enrollment.module.code,
          periodLabel: cert.enrollment.module.periodLabel,
          workloadHours: cert.enrollment.module.workloadHours,
          syllabusRows: grouped.rows,
          totalHours:
            grouped.totalHours > 0
              ? grouped.totalHours
              : cert.enrollment.module.workloadHours,
          downloadUrl: `/api/certificados/${cert.id}/download`,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
        },
      },
    );
  } catch (err) {
    console.error("Erro na validação pública:", err);
    return NextResponse.json(
      { error: "Erro interno ao validar código." },
      { status: 500 },
    );
  }
}
