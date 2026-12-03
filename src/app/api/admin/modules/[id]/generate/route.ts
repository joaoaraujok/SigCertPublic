import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAdminAudit } from "@/lib/audit";
import { requireAdminApi, requireSuperAdminApi } from "@/lib/auth";
import { AppUserError } from "@/lib/errors";
import { BatchConflictError, enqueueModuleBatch } from "@/lib/queue";
import { consumeRateLimit } from "@/lib/rate-limit";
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

    const rl = consumeRateLimit(`batch-generate:${auth.admin.id}`, 10, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas solicitações de geração em sequência. Aguarde instantes." },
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

    await recordAdminAudit({
      actorId: auth.admin.id,
      actorEmail: auth.admin.email,
      action: "BATCH_GENERATION_STARTED",
      targetType: "GenerationBatch",
      targetId: result.batchId,
      headers: request.headers,
      metadata: {
        moduleId,
        totalCount: result.totalCount,
        regenerateExisting: parsed.data.regenerateExisting,
        driver: result.driver,
      },
    });

    return NextResponse.json(result, { status: 202 });
  } catch (err) {
    if (err instanceof BatchConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    if (err instanceof AppUserError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode },
      );
    }
    console.error("Erro ao iniciar geração em lote:", err);
    return NextResponse.json(
      { error: "Erro ao iniciar geração em lote." },
      { status: 500 },
    );
  }
}
