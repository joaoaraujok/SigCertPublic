import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { generateSingleCertificate } from "@/lib/batch-generator";
import { prisma } from "@/lib/prisma";
import { isValidUuid } from "@/lib/utils";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Identificador de certificado inválido." },
        { status: 400 },
      );
    }

    const cert = await prisma.certificate.findUnique({
      where: { id },
      select: { enrollmentId: true },
    });

    if (!cert) {
      return NextResponse.json(
        { error: "Certificado não encontrado." },
        { status: 404 },
      );
    }

    const result = await generateSingleCertificate(cert.enrollmentId, {
      regenerateExisting: true,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("Erro ao reemitir certificado:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao reemitir PDF do certificado.",
      },
      { status: 500 },
    );
  }
}
