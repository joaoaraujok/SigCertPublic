export interface DetectedImageInfo {
  mime: "image/png" | "image/jpeg" | "image/webp";
  ext: "png" | "jpg" | "webp";
}

/**
 * Verifica os magic bytes reais do arquivo para impedir upload com MIME falsificado.
 */
export function detectImageTypeFromMagicBytes(
  buffer: Buffer,
): DetectedImageInfo | null {
  if (buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  // WEBP: "RIFF" + 4 bytes + "WEBP"
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mime: "image/webp", ext: "webp" };
  }

  return null;
}

/**
 * Garante que chaves de imagem de template pertencem exclusivamente ao módulo informado.
 */
export function isAllowedTemplateImageKey(
  moduleId: string,
  key: string,
): boolean {
  if (key === "") return true;
  const escapedModuleId = moduleId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(
    `^templates\\/${escapedModuleId}\\/[a-zA-Z0-9._-]+\\.(png|jpg|jpeg|webp)$`,
  );
  return regex.test(key) && !key.includes("..");
}

/**
 * Neutraliza Excel Formula Injection (CSV/XLSX) prefixando valores perigosos com apóstrofo.
 */
export function sanitizeSpreadsheetFormula(value: string): string {
  if (!value) return value;
  const first = value.charAt(0);
  if (
    first === "=" ||
    first === "+" ||
    first === "-" ||
    first === "@" ||
    first === "\t" ||
    first === "\r"
  ) {
    return `'${value}`;
  }
  return value;
}
