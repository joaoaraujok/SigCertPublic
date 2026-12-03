import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { AppUserError } from "@/lib/errors";
import { renderCertificatePdf } from "@/lib/pdf/generate-pdf";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { LayoutConfigSchema } from "@/lib/template-layout";
import { isValidUuid } from "@/lib/utils";
import { generateValidationCodeCandidate } from "@/lib/validation-code";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = consumeRateLimit(`preview-pdf:${auth.admin.id}`, 20, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas pré-visualizações em sequência. Aguarde instantes." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }

    const { id: moduleId } = await context.params;
    if (!isValidUuid(moduleId)) {
      return NextResponse.json(
        { error: "Identificador de módulo inválido." },
        { status: 400 },
      );
    }

    const [mod, longestRows] = await Promise.all([
      prisma.module.findUnique({
        where: { id: moduleId },
        include: {
          syllabusItems: { orderBy: { order: "asc" } },
          template: true,
        },
      }),
      prisma.$queryRaw<Array<{ fullName: string; cpf: string }>>`
        SELECT p."fullName", p."cpf"
        FROM "Enrollment" e
        INNER JOIN "Participant" p ON p."id" = e."participantId"
        WHERE e."moduleId" = ${moduleId}
        ORDER BY LENGTH(p."fullName") DESC
        LIMIT 1
      `,
    ]);

    if (!mod) {
      return NextResponse.json(
        { error: "Módulo não encontrado." },
        { status: 404 },
      );
    }

    const body = await request.json().catch(() => ({}));
    let layoutConfig = mod.template?.layoutConfig;
    if (body && typeof body === "object" && "layoutConfig" in body && body.layoutConfig) {
      const parsed = LayoutConfigSchema.safeParse(body.layoutConfig);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error:
              parsed.error.issues[0]?.message ||
              "Configuração de layout inválida para preview.",
          },
          { status: 400 },
        );
      }
      layoutConfig = parsed.data;
    }

    const sampleName =
      longestRows[0]?.fullName || "Fernanda Cristina Monteiro de Vasconcelos";
    const sampleCpf = longestRows[0]?.cpf || "00012345678";

    const sampleCode = generateValidationCodeCandidate(
      mod.validationPrefix,
      mod.validationYear,
    );

    const pdfBuffer = await renderCertificatePdf({
      courseName: mod.name,
      periodLabel: mod.periodLabel,
      workloadHours: mod.workloadHours,
      participantName: sampleName,
      participantCpf: sampleCpf,
      validationCode: sampleCode,
      frontImageKey: mod.template?.frontImageKey,
      backImageKey: mod.template?.backImageKey,
      layoutConfig,
      syllabusItems: mod.syllabusItems,
    });

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="amostra-${mod.code.toLowerCase()}.pdf"`,
        "Cache-Control": "no-store",
        "X-Sample-Participant": encodeURIComponent(sampleName),
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof AppUserError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode },
      );
    }
    console.error("Erro ao gerar PDF de amostra:", err);
    return NextResponse.json(
      { error: "Erro interno ao gerar PDF de amostra." },
      { status: 500 },
    );
  }
}
