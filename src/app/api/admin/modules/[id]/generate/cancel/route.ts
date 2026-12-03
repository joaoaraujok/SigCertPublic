import { NextResponse, type NextRequest } from "next/server";
import { recordAdminAudit } from "@/lib/audit";
import { requireAdminApi, requireSuperAdminApi } from "@/lib/auth";
import { CancelGenerationSchema } from "@/lib/cleanup";
import {
  BatchNotFoundError,
  BatchStateError,
  cancelModuleGenerationBatch,
} from "@/lib/queue";
import { consumeRateLimit } from "@/lib/rate-limit";
import { isValidUuid } from "@/lib/utils";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: moduleId } = await context.params;
    if (!isValidUuid(moduleId)) {
      return NextResponse.json(
        { error: "Identificador de módulo inválido." },
        { status: 400 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = CancelGenerationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Parâmetros inválidos." },
        { status: 400 },
      );
    }

    const actor = parsed.data.deleteGenerated
      ? await requireSuperAdminApi()
      : await requireAdminApi();
    if (actor.errorResponse) return actor.errorResponse;

    const rl = consumeRateLimit(`batch-cancel:${actor.admin.id}`, 10, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitos cancelamentos em sequência. Aguarde instantes." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }

    const result = await cancelModuleGenerationBatch(moduleId, parsed.data);

    await recordAdminAudit({
      actorId: actor.admin.id,
      actorEmail: actor.admin.email,
      action: parsed.data.deleteGenerated
        ? "BATCH_GENERATION_CANCELLED_AND_DELETED"
        : "BATCH_GENERATION_CANCELLED",
      targetType: "GenerationBatch",
      targetId: result.batchId,
      headers: request.headers,
      metadata: {
        moduleId,
        deletedCertificates: result.deletedCertificates,
        deletedBatch: result.deletedBatch,
      },
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof BatchNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    if (err instanceof BatchStateError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    console.error("Erro ao cancelar geração em lote:", err);
    return NextResponse.json(
      { error: "Erro ao cancelar geração em lote." },
      { status: 500 },
    );
  }
}
