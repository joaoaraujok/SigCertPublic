import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { deleteStorageKeysBestEffort } from "@/lib/cleanup";
import { prisma } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { detectImageTypeFromMagicBytes } from "@/lib/security";
import { getAssetProxyUrl, uploadFile } from "@/lib/storage";
import { DEFAULT_LAYOUT_CONFIG } from "@/lib/template-layout";
import { isValidUuid } from "@/lib/utils";

const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15 MB

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const rl = consumeRateLimit(`template-upload:${auth.admin.id}`, 20, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitos uploads em sequência. Aguarde instantes." },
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
      select: { id: true },
    });
    if (!mod) {
      return NextResponse.json(
        { error: "Módulo não encontrado." },
        { status: 404 },
      );
    }

    const formData = await request.formData();
    const side = String(formData.get("side") || "").trim().toLowerCase();
    const file = formData.get("file");

    if (side !== "front" && side !== "back") {
      return NextResponse.json(
        { error: "Parâmetro 'side' deve ser 'front' ou 'back'." },
        { status: 400 },
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Envie uma imagem PNG, JPG ou WEBP." },
        { status: 400 },
      );
    }

    if (file.size === 0 || file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "A imagem deve ter entre 1 byte e 15 MB." },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detected = detectImageTypeFromMagicBytes(buffer);
    if (!detected) {
      return NextResponse.json(
        {
          error:
            "Arquivo inválido. O conteúdo real precisa ser uma imagem PNG, JPG ou WEBP válida.",
        },
        { status: 400 },
      );
    }

    const storageKey = `templates/${moduleId}/${side}-${Date.now()}.${detected.ext}`;
    await uploadFile(storageKey, buffer, detected.mime);

    const existing = await prisma.certificateTemplate.findUnique({
      where: { moduleId },
    });

    const saved = await prisma.certificateTemplate.upsert({
      where: { moduleId },
      update:
        side === "front"
          ? { frontImageKey: storageKey }
          : { backImageKey: storageKey },
      create: {
        moduleId,
        frontImageKey: side === "front" ? storageKey : "",
        backImageKey: side === "back" ? storageKey : "",
        layoutConfig: existing?.layoutConfig ?? DEFAULT_LAYOUT_CONFIG,
      },
    });

    const replacedKey =
      side === "front" ? existing?.frontImageKey : existing?.backImageKey;
    if (replacedKey && replacedKey !== storageKey) {
      await deleteStorageKeysBestEffort([replacedKey]);
    }

    return NextResponse.json({
      side,
      key: storageKey,
      url: getAssetProxyUrl(storageKey),
      template: saved,
    });
  } catch (err) {
    console.error("Erro no upload de imagem do template:", err);
    return NextResponse.json(
      { error: "Erro ao enviar imagem base do certificado." },
      { status: 500 },
    );
  }
}
