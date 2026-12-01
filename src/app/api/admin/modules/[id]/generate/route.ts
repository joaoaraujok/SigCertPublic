import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminApi, requireSuperAdminApi } from "@/lib/auth";
import { BatchConflictError, enqueueModuleBatch } from "@/lib/queue";
import { isValidUuid } from "@/lib/utils";

const GenerateRequestSchema = z.object({
  regenerateExisting: z.boolean().optional().default(false),
});

export async function POST(
  request: NextRequest,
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

    const body = await request.json().catch(() => ({}));
    const parsed = GenerateRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Parâmetros inválidos." },
        { status: 400 },
      );
    }

    if (parsed.data.regenerateExisting) {
      const guard = await requireSuperAdminApi();
      if (guard.errorResponse) return guard.errorResponse;
    }

    const result = await enqueueModuleBatch(
      moduleId,
      parsed.data.regenerateExisting,
    );

    return NextResponse.json(result, { status: 202 });
  } catch (err) {
    if (err instanceof BatchConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    console.error("Erro ao iniciar geração em lote:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao iniciar geração em lote.",
      },
      { status: 400 },
    );
  }
}
