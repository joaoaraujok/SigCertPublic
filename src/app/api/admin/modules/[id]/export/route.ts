import { NextResponse, type NextRequest } from "next/server";
import { recordAdminAudit } from "@/lib/audit";
import { requireAdminApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { isValidHttpUrl } from "@/lib/security";
import { exportModuleSpreadsheet } from "@/lib/spreadsheet";
import { isValidUuid } from "@/lib/utils";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = consumeRateLimit(`module-export:${auth.admin.id}`, 15, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas exportações em sequência. Aguarde instantes." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        },
      );
    }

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

    const rawAppUrl = (process.env.APP_URL || "http://localhost:3000").replace(
      /\/+$/,
      "",
    );
    const appUrl = isValidHttpUrl(rawAppUrl) ? rawAppUrl : "http://localhost:3000";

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

    await recordAdminAudit({
      actorId: auth.admin.id,
      actorEmail: auth.admin.email,
      action: "MODULE_SPREADSHEET_EXPORTED",
      targetType: "Module",
      targetId: mod.id,
      headers: request.headers,
      metadata: { rowCount: rows.length, moduleCode: mod.code },
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex, nofollow",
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
