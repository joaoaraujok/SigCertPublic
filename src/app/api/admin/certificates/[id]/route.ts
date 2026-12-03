import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAdminAudit } from "@/lib/audit";
import { requireSuperAdminApi } from "@/lib/auth";
import { deleteStorageKeysBestEffort } from "@/lib/cleanup";
import { prisma } from "@/lib/prisma";
import { isValidUuid } from "@/lib/utils";

const PatchStatusSchema = z.object({
  status: z.enum(["VALID", "REVOKED"]),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const guard = await requireSuperAdminApi();
    if (guard.errorResponse) return guard.errorResponse;

    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Identificador de certificado inválido." },
        { status: 400 },
      );
    }
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Corpo da requisição JSON inválido." },
        { status: 400 },
      );
    }
    const parsed = PatchStatusSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Status inválido. Utilize VALID ou REVOKED." },
        { status: 400 },
      );
    }

    const existing = await prisma.certificate.findUnique({
      where: { id },
      select: { id: true, validationCode: true, status: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Certificado não encontrado." },
        { status: 404 },
      );
    }

    const updated = await prisma.certificate.update({
      where: { id },
      data: { status: parsed.data.status },
    });

    await recordAdminAudit({
      actorId: guard.admin.id,
      actorEmail: guard.admin.email,
      action:
        parsed.data.status === "REVOKED"
          ? "CERTIFICATE_REVOKED"
          : "CERTIFICATE_REACTIVATED",
      targetType: "Certificate",
      targetId: id,
      headers: request.headers,
      metadata: {
        validationCode: existing.validationCode,
        previousStatus: existing.status,
        newStatus: parsed.data.status,
      },
    });

    return NextResponse.json({ certificate: updated });
  } catch (err) {
    console.error("Erro ao atualizar status do certificado:", err);
    return NextResponse.json(
      { error: "Erro ao atualizar status do certificado." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const guard = await requireSuperAdminApi();
    if (guard.errorResponse) return guard.errorResponse;

    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Identificador de certificado inválido." },
        { status: 400 },
      );
    }

    const cert = await prisma.certificate.findUnique({
      where: { id },
      select: { id: true, validationCode: true, pdfStorageKey: true },
    });
    if (!cert) {
      return NextResponse.json(
        { error: "Certificado não encontrado." },
        { status: 404 },
      );
    }

    await prisma.certificate.delete({ where: { id } });
    await deleteStorageKeysBestEffort([cert.pdfStorageKey]);

    await recordAdminAudit({
      actorId: guard.admin.id,
      actorEmail: guard.admin.email,
      action: "CERTIFICATE_DELETED",
      targetType: "Certificate",
      targetId: id,
      headers: request.headers,
      metadata: { validationCode: cert.validationCode },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Erro ao excluir certificado:", err);
    return NextResponse.json(
      { error: "Erro ao excluir certificado." },
      { status: 500 },
    );
  }
}
