import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { AppUserError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { parseParticipantsSpreadsheet } from "@/lib/spreadsheet";
import { isValidUuid } from "@/lib/utils";

const MAX_SPREADSHEET_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = consumeRateLimit(`import-preview:${auth.admin.id}`, 20, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas validações de planilha em sequência. Aguarde instantes." },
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

    const mod = await prisma.module.findUnique({
      where: { id: moduleId },
      select: { id: true, name: true },
    });
    if (!mod) {
      return NextResponse.json(
        { error: "Módulo não encontrado." },
        { status: 404 },
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Envie um arquivo .xlsx ou .csv no campo 'file'." },
        { status: 400 },
      );
    }

    if (file.size === 0 || file.size > MAX_SPREADSHEET_BYTES) {
      return NextResponse.json(
        { error: "A planilha deve ter entre 1 byte e 10 MB." },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const parsed = await parseParticipantsSpreadsheet(buffer, file.name);

    const validCpfs = parsed.validRows.map((r) => r.cpf);
    const existingParticipants = await prisma.participant.findMany({
      where: { cpf: { in: validCpfs } },
      select: {
        id: true,
        cpf: true,
        fullName: true,
        enrollments: {
          where: { moduleId },
          select: { id: true },
        },
      },
    });

    const existingMap = new Map(existingParticipants.map((p) => [p.cpf, p]));

    const enrichedValidRows = parsed.validRows.map((row) => {
      const existing = existingMap.get(row.cpf);
      return {
        ...row,
        existsInDatabase: Boolean(existing),
        alreadyEnrolledInModule: Boolean(existing?.enrollments.length),
      };
    });

    return NextResponse.json({
      module: mod,
      summary: {
        totalRows: parsed.totalRows,
        validCount: enrichedValidRows.length,
        invalidCount: parsed.invalidRows.length,
        duplicateInFileCount: parsed.duplicateRows.length,
        newParticipantsCount: enrichedValidRows.filter(
          (r) => !r.existsInDatabase,
        ).length,
        reusedParticipantsCount: enrichedValidRows.filter(
          (r) => r.existsInDatabase,
        ).length,
        alreadyEnrolledCount: enrichedValidRows.filter(
          (r) => r.alreadyEnrolledInModule,
        ).length,
      },
      validRows: enrichedValidRows,
      invalidRows: parsed.invalidRows,
      duplicateRows: parsed.duplicateRows,
    });
  } catch (err) {
    if (err instanceof AppUserError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode },
      );
    }
    console.error("Erro na pré-validação da planilha:", err);
    return NextResponse.json(
      { error: "Não foi possível ler a planilha enviada. Verifique se o arquivo é válido." },
      { status: 400 },
    );
  }
}
