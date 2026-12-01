import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { exportModuleSpreadsheet } from "@/lib/spreadsheet";
import { isValidUuid } from "@/lib/utils";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const { id: moduleId } = await context.params;
    if (!isValidUuid(moduleId)) {
      return NextResponse.json(
        { error: "Identificador de módulo inválido." },
        { status: 400 },
      );
    }
    const mod = await prisma.module.findUnique({
      where: { id: moduleId },
      include: {
        enrollments: {
          include: {
            participant: true,
            certificate: true,
          },
          orderBy: { participant: { fullName: "asc" } },
        },
      },
    });

    if (!mod) {
      return NextResponse.json(
        { error: "Módulo não encontrado." },
        { status: 404 },
      );
    }

    const appUrl = (process.env.APP_URL || "http://localhost:3000").replace(
      /\/+$/,
      "",
    );

    const rows = mod.enrollments.map((enr) => {
      const cert = enr.certificate;
      const code = cert?.validationCode ?? "";
      return {
        fullName: enr.participant.fullName,
        cpf: enr.participant.cpf,
        email: enr.participant.email,
        certificateStatus: cert
          ? cert.status === "VALID"
            ? "Emitido"
            : "Revogado"
          : "Pendente",
        validationCode: code,
        validationLink: code
          ? `${appUrl}/validar?codigo=${encodeURIComponent(code)}`
          : "",
        downloadLink: cert
          ? `${appUrl}/api/certificados/${cert.id}/download`
          : "",
      };
    });

    const buffer = await exportModuleSpreadsheet(mod.name, rows);
    const filename = `sigcert-${mod.code.toLowerCase()}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("Erro ao exportar planilha:", err);
    return NextResponse.json(
      { error: "Erro ao exportar planilha do módulo." },
      { status: 500 },
    );
  }
}
