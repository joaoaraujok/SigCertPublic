import { formatCpf } from "@/lib/cpf";
import { getEmbeddedFontFaceCss } from "@/lib/pdf/fonts";
import { playwrightPool } from "@/lib/pdf/playwright-pool";
import { renderCertificateHtml } from "@/lib/pdf/render-certificate-html";
import { getFileBuffer } from "@/lib/storage";
import type { SyllabusItemInput } from "@/lib/syllabus";
import {
  DEFAULT_LAYOUT_CONFIG,
  LayoutConfigSchema,
  type LayoutConfig,
} from "@/lib/template-layout";

const MAX_IMAGE_CACHE_SIZE = 20;
const imageDataUriCache = new Map<string, string>();

function detectImageMime(key: string): string {
  const ext = key.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  return "image/png";
}

export async function storageKeyToDataUri(
  key: string | null | undefined,
): Promise<string | null> {
  if (!key) return null;

  const cached = imageDataUriCache.get(key);
  if (cached) {
    // Atualiza ordem LRU
    imageDataUriCache.delete(key);
    imageDataUriCache.set(key, cached);
    return cached;
  }

  try {
    const buffer = await getFileBuffer(key);
    const mime = detectImageMime(key);
    const uri = `data:${mime};base64,${buffer.toString("base64")}`;

    if (imageDataUriCache.size >= MAX_IMAGE_CACHE_SIZE) {
      const oldest = imageDataUriCache.keys().next().value;
      if (oldest) imageDataUriCache.delete(oldest);
    }
    imageDataUriCache.set(key, uri);
    return uri;
  } catch {
    return null;
  }
}

export interface PreparedPdfResources {
  layoutConfig: LayoutConfig;
  fontFaceCss: string;
  frontImageDataUri: string | null;
  backImageDataUri: string | null;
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

  const [fontFaceCss, frontImageDataUri, backImageDataUri] = await Promise.all([
    getEmbeddedFontFaceCss(usedFamilies),
    storageKeyToDataUri(params.frontImageKey),
    storageKeyToDataUri(params.backImageKey),
  ]);

  return {
    layoutConfig,
    fontFaceCss,
    frontImageDataUri,
    backImageDataUri,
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

  const html = await renderCertificateHtml({
    courseName: params.courseName,
    periodLabel: params.periodLabel,
    workloadHours: params.workloadHours,
    participantName: params.participantName,
    participantCpfFormatted: formatCpf(params.participantCpf),
    validationCode: params.validationCode,
    validationUrl,
    frontImageDataUri: resources.frontImageDataUri,
    backImageDataUri: resources.backImageDataUri,
    layoutConfig: resources.layoutConfig,
    syllabusItems: params.syllabusItems,
    fontFaceCss: resources.fontFaceCss,
  });

  return playwrightPool.renderHtmlToPdf(html);
}
