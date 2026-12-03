import { NextResponse, type NextRequest } from "next/server";
import { isValidCpf, maskCpf, normalizeCpf } from "@/lib/cpf";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  try {
    const ip = getClientIpFromHeaders(request.headers);
    const rl = consumeRateLimit(`public-search:${ip}`, 30, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error:
            "Limite de consultas atingido. Aguarde alguns instantes e tente novamente.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        },
      );
    }

    const by = (request.nextUrl.searchParams.get("by") || "cpf")
      .trim()
      .toLowerCase();
    const rawQuery = (request.nextUrl.searchParams.get("q") || "")
      .trim()
      .slice(0, 160);

    if (!rawQuery) {
      return NextResponse.json(
        { error: "Informe um CPF ou e-mail para consultar." },
        { status: 400 },
      );
    }

    if (by !== "cpf" && by !== "email") {
      return NextResponse.json(
        { error: "Parâmetro de busca inválido. Use 'cpf' ou 'email'." },
        { status: 400 },
      );
    }

    let participant = null;

    if (by === "cpf") {
      const normalized = normalizeCpf(rawQuery);
      if (!isValidCpf(normalized)) {
        return NextResponse.json(
          { error: "CPF inválido. Verifique os 11 dígitos informados." },
          { status: 400 },
        );
      }

      participant = await prisma.participant.findUnique({
        where: { cpf: normalized },
        include: {
          enrollments: {
            include: {
              module: true,
              certificate: true,
            },
            orderBy: { createdAt: "desc" },
          },
        },
      });
    } else {
      const email = rawQuery.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json(
          { error: "E-mail inválido. Verifique o endereço informado." },
          { status: 400 },
        );
      }

      participant = await prisma.participant.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
        include: {
          enrollments: {
            include: {
              module: true,
              certificate: true,
            },
            orderBy: { createdAt: "desc" },
          },
        },
      });
    }

    await prisma.accessEvent.create({
      data: {
        eventType: "PUBLIC_SEARCH",
        metadata: {
          searchBy: by === "cpf" ? "CPF" : "EMAIL",
          found: Boolean(participant),
        },
      },
    });

    if (!participant) {
      return NextResponse.json(
        {
          found: false,
          participant: null,
          certificates: [],
        },
        {
          headers: {
            "Cache-Control": "no-store",
            "X-Robots-Tag": "noindex, nofollow",
          },
        },
      );
    }

    const certificates = participant.enrollments
      .filter((enr) => enr.certificate && enr.certificate.status === "VALID")
      .map((enr) => ({
        certificateId: enr.certificate!.id,
        validationCode: enr.certificate!.validationCode,
        generatedAt: enr.certificate!.generatedAt,
        moduleId: enr.module.id,
        moduleCode: enr.module.code,
        moduleName: enr.module.name,
        periodLabel: enr.module.periodLabel,
        workloadHours: enr.module.workloadHours,
        downloadUrl: `/api/certificados/${enr.certificate!.id}/download`,
        validateUrl: `/validar?codigo=${encodeURIComponent(enr.certificate!.validationCode)}`,
      }));

    return NextResponse.json(
      {
        found: true,
        participant: {
          fullName: participant.fullName,
          maskedCpf: maskCpf(participant.cpf),
        },
        certificates,
      },
      {
        headers: {
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
        },
      },
    );
  } catch (err) {
    console.error("Erro na consulta pública:", err);
    return NextResponse.json(
      { error: "Erro interno ao consultar certificados." },
      { status: 500 },
    );
  }
}
