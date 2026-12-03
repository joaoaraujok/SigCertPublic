import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";
import { getFileBuffer } from "@/lib/storage";
import { isValidUuid } from "@/lib/utils";
import { validationCodeToStorageSafe } from "@/lib/validation-code";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ip = getClientIpFromHeaders(request.headers);
    const rl = consumeRateLimit(`public-download:${ip}`, 30, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas solicitações de download. Aguarde alguns instantes." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        },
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
      include: {
        enrollment: {
          include: {
            participant: true,
            module: true,
          },
        },
      },
    });

    if (!cert) {
      return NextResponse.json(
        { error: "Certificado não encontrado." },
        { status: 404 },
      );
    }

    if (cert.status === "REVOKED") {
      return NextResponse.json(
        {
          error:
            "Este certificado foi revogado e não está disponível para download.",
        },
        { status: 403 },
      );
    }

    let pdfBuffer: Buffer;
    try {
      pdfBuffer = await getFileBuffer(cert.pdfStorageKey);
    } catch {
      return NextResponse.json(
        { error: "Arquivo PDF não encontrado no armazenamento." },
        { status: 404 },
      );
    }

    await prisma.accessEvent.create({
      data: {
        eventType: "CERTIFICATE_DOWNLOAD",
        moduleId: cert.enrollment.moduleId,
        certificateId: cert.id,
      },
    });

    const safeFileName = `certificado-${validationCodeToStorageSafe(cert.validationCode)}.pdf`;

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeFileName}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  } catch (err) {
    console.error("Erro no download do certificado:", err);
    return NextResponse.json(
      { error: "Erro interno ao processar download do certificado." },
      { status: 500 },
    );
  }
}
