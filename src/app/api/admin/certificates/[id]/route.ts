import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth";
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
    const body = await request.json();
    const parsed = PatchStatusSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Status inválido. Utilize VALID ou REVOKED." },
        { status: 400 },
      );
    }

    const updated = await prisma.certificate.update({
      where: { id },
      data: { status: parsed.data.status },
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
