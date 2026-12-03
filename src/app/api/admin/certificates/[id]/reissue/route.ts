import { NextResponse, type NextRequest } from "next/server";
import { recordAdminAudit } from "@/lib/audit";
import { requireAdminApi } from "@/lib/auth";
import { generateSingleCertificate } from "@/lib/batch-generator";
import { AppUserError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { isValidUuid } from "@/lib/utils";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = consumeRateLimit(`cert-reissue:${auth.admin.id}`, 30, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas reemissões em sequência. Aguarde instantes." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }

    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Identificador de certificado inválido." },
        { status: 400 },
      );
    }

    const cert = await prisma.certificate.findUnique({
      where: { id },
      select: { enrollmentId: true, validationCode: true },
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

    await recordAdminAudit({
      actorId: auth.admin.id,
      actorEmail: auth.admin.email,
      action: "CERTIFICATE_REISSUED",
      targetType: "Certificate",
      targetId: id,
      headers: request.headers,
      metadata: { validationCode: result.validationCode },
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof AppUserError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode },
      );
    }
    console.error("Erro ao reemitir certificado:", err);
    return NextResponse.json(
      { error: "Erro ao reemitir PDF do certificado." },
      { status: 500 },
    );
  }
}
