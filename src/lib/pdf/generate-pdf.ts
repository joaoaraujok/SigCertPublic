import { createHash } from "crypto";
import { formatCpf } from "@/lib/cpf";
import { getEmbeddedFontFaceCss } from "@/lib/pdf/fonts";
import {
  buildVirtualAssetUrl,
  playwrightPool,
  type VirtualImageAsset,
} from "@/lib/pdf/playwright-pool";
import { renderCertificateHtml } from "@/lib/pdf/render-certificate-html";
import { detectImageTypeFromMagicBytes } from "@/lib/security";
import { getFileBuffer } from "@/lib/storage";
import type { SyllabusItemInput } from "@/lib/syllabus";
import {
  DEFAULT_LAYOUT_CONFIG,
  LayoutConfigSchema,
  type LayoutConfig,
} from "@/lib/template-layout";

const MAX_IMAGE_CACHE_SIZE = 20;
const imageAssetCache = new Map<string, VirtualImageAsset>();

function detectImageMime(key: string): string {
  const ext = key.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  return "image/png";
}

export async function storageKeyToAsset(
  key: string | null | undefined,
): Promise<VirtualImageAsset | null> {
  if (!key) return null;

  const cached = imageAssetCache.get(key);
  if (cached) {
    // Atualiza ordem LRU
    imageAssetCache.delete(key);
    imageAssetCache.set(key, cached);
    return cached;
  }

  try {
    const buffer = await getFileBuffer(key);
    const mime = detectImageTypeFromMagicBytes(buffer)?.mime ?? detectImageMime(key);
    const hash = createHash("sha256").update(buffer).digest("hex").slice(0, 24);
    const asset: VirtualImageAsset = { buffer, mime, hash };

    if (imageAssetCache.size >= MAX_IMAGE_CACHE_SIZE) {
      const oldest = imageAssetCache.keys().next().value;
      if (oldest) imageAssetCache.delete(oldest);
    }
    imageAssetCache.set(key, asset);
    return asset;
  } catch {
    return null;
  }
}

export interface PreparedPdfResources {
  layoutConfig: LayoutConfig;
  fontFaceCss: string;
  frontImageAsset: VirtualImageAsset | null;
  backImageAsset: VirtualImageAsset | null;
}

export async function preparePdfResources(params: {
  frontImageKey?: string | null;
  backImageKey?: string | null;
  layoutConfig?: unknown;
}): Promise<PreparedPdfResources> {
  const parsedLayout = LayoutConfigSchema.safeParse(params.layoutConfig);
  const layoutConfig: LayoutConfig = parsedLayout.success
    ? parsedLayout.data
    : DEFAULT_LAYOUT_CONFIG;

  const usedFamilies = [
    layoutConfig.front.courseName.fontFamily,
    layoutConfig.front.participantName.fontFamily,
    layoutConfig.front.certificationText.fontFamily,
    layoutConfig.back.syllabusTable.headerFontFamily,
    layoutConfig.back.syllabusTable.bodyFontFamily,
    layoutConfig.back.syllabusTable.footerFontFamily,
    layoutConfig.back.validationCode.fontFamily,
    "Inter",
  ];

  const [fontFaceCss, frontImageAsset, backImageAsset] = await Promise.all([
    getEmbeddedFontFaceCss(usedFamilies),
    storageKeyToAsset(params.frontImageKey),
    storageKeyToAsset(params.backImageKey),
  ]);

  return {
    layoutConfig,
    fontFaceCss,
    frontImageAsset,
    backImageAsset,
  };
}

export interface GeneratePdfParams {
  courseName: string;
  periodLabel: string;
  workloadHours: number;
  participantName: string;
  participantCpf: string;
  validationCode: string;
  frontImageKey?: string | null;
  backImageKey?: string | null;
  layoutConfig?: unknown;
  syllabusItems: SyllabusItemInput[];
  preloadedResources?: PreparedPdfResources;
}

export async function renderCertificatePdf(
  params: GeneratePdfParams,
): Promise<Buffer> {
  const resources =
    params.preloadedResources ??
    (await preparePdfResources({
      frontImageKey: params.frontImageKey,
      backImageKey: params.backImageKey,
      layoutConfig: params.layoutConfig,
    }));

  const appUrl = (process.env.APP_URL || "http://localhost:3000").replace(
    /\/+$/,
    "",
  );
  const validationUrl = `${appUrl}/validar?codigo=${encodeURIComponent(params.validationCode)}`;

  const virtualAssets: Record<string, VirtualImageAsset> = {};
  const frontUrl = resources.frontImageAsset
    ? buildVirtualAssetUrl("front", resources.frontImageAsset.hash)
    : null;
  const backUrl = resources.backImageAsset
    ? buildVirtualAssetUrl("back", resources.backImageAsset.hash)
    : null;

  if (frontUrl && resources.frontImageAsset) {
    virtualAssets[frontUrl] = resources.frontImageAsset;
  }
  if (backUrl && resources.backImageAsset) {
    virtualAssets[backUrl] = resources.backImageAsset;
  }

  const html = await renderCertificateHtml({
    courseName: params.courseName,
    periodLabel: params.periodLabel,
    workloadHours: params.workloadHours,
    participantName: params.participantName,
    participantCpfFormatted: formatCpf(params.participantCpf),
    validationCode: params.validationCode,
    validationUrl,
    frontImageSrc: frontUrl,
    backImageSrc: backUrl,
    layoutConfig: resources.layoutConfig,
    syllabusItems: params.syllabusItems,
    fontFaceCss: resources.fontFaceCss,
  });

  return playwrightPool.renderHtmlToPdf(html, virtualAssets);
}
