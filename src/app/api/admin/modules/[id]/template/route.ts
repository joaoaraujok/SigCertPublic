import { NextResponse, type NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isAllowedTemplateImageKey } from "@/lib/security";
import { getAssetProxyUrl } from "@/lib/storage";
import {
  DEFAULT_LAYOUT_CONFIG,
  LayoutConfigSchema,
} from "@/lib/template-layout";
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
        syllabusItems: { orderBy: { order: "asc" } },
        template: true,
      },
    });

    if (!mod) {
      return NextResponse.json(
        { error: "Módulo não encontrado." },
        { status: 404 },
      );
    }

    const template = mod.template;
    const parsedLayout = template
      ? LayoutConfigSchema.safeParse(template.layoutConfig)
      : null;

    return NextResponse.json({
      module: {
        id: mod.id,
        code: mod.code,
        name: mod.name,
        periodLabel: mod.periodLabel,
        workloadHours: mod.workloadHours,
        validationPrefix: mod.validationPrefix,
        validationYear: mod.validationYear,
        syllabusItems: mod.syllabusItems,
      },
      template: template
        ? {
            id: template.id,
            frontImageKey: template.frontImageKey,
            backImageKey: template.backImageKey,
            frontImageUrl: getAssetProxyUrl(template.frontImageKey),
            backImageUrl: getAssetProxyUrl(template.backImageKey),
            layoutConfig:
              parsedLayout && parsedLayout.success
                ? parsedLayout.data
                : DEFAULT_LAYOUT_CONFIG,
            updatedAt: template.updatedAt,
          }
        : {
            id: null,
            frontImageKey: "",
            backImageKey: "",
            frontImageUrl: "",
            backImageUrl: "",
            layoutConfig: DEFAULT_LAYOUT_CONFIG,
            updatedAt: null,
          },
    });
  } catch (err) {
    console.error("Erro ao carregar template:", err);
    return NextResponse.json(
      { error: "Erro ao carregar configuração do certificado." },
      { status: 500 },
    );
  }
}

export async function PUT(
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

    const body = await request.json();
    const parsed = LayoutConfigSchema.safeParse(body.layoutConfig);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Configuração de layout fora dos limites permitidos.",
        },
        { status: 400 },
      );
    }

    const existing = await prisma.certificateTemplate.findUnique({
      where: { moduleId },
    });

    const frontImageKey =
      typeof body.frontImageKey === "string"
        ? body.frontImageKey.trim()
        : existing?.frontImageKey ?? "";
    const backImageKey =
      typeof body.backImageKey === "string"
        ? body.backImageKey.trim()
        : existing?.backImageKey ?? "";

    if (
      !isAllowedTemplateImageKey(moduleId, frontImageKey) ||
      !isAllowedTemplateImageKey(moduleId, backImageKey)
    ) {
      return NextResponse.json(
        { error: "Chave de imagem do template inválida para este módulo." },
        { status: 400 },
      );
    }

    const saved = await prisma.certificateTemplate.upsert({
      where: { moduleId },
      update: {
        frontImageKey,
        backImageKey,
        layoutConfig: parsed.data,
      },
      create: {
        moduleId,
        frontImageKey,
        backImageKey,
        layoutConfig: parsed.data,
      },
    });

    return NextResponse.json({
      template: {
        ...saved,
        frontImageUrl: getAssetProxyUrl(saved.frontImageKey),
        backImageUrl: getAssetProxyUrl(saved.backImageKey),
      },
    });
  } catch (err) {
    console.error("Erro ao salvar template:", err);
    return NextResponse.json(
      { error: "Erro ao salvar layout do certificado." },
      { status: 500 },
    );
  }
}
