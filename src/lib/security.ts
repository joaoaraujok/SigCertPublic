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
 * Neutraliza Excel Formula Injection (CSV/XLSX) prefixando valores perigosos com apóstrofo,
 * mesmo após espaços iniciais ou quebras de linha.
 */
export function sanitizeSpreadsheetFormula(value: string): string {
  if (!value) return value;
  const trimmed = value.trimStart();
  const first = trimmed.charAt(0);
  if (
    first === "=" ||
    first === "+" ||
    first === "-" ||
    first === "@" ||
    value.charAt(0) === "\t" ||
    value.charAt(0) === "\r" ||
    value.charAt(0) === "\n"
  ) {
    return `'${value}`;
  }
  return value;
}

const COMMON_WEAK_PASSWORDS = new Set([
  "1234567890",
  "123456789012",
  "admin@123456",
  "admin123456",
  "password123",
  "password@123",
  "qwerty12345",
  "sigcert12345",
  "changeme123!",
]);

/**
 * Política mínima de senha forte (OWASP ASVS L2): >=10 chars com maiúscula, minúscula, dígito e símbolo.
 */
export function validateStrongPassword(password: string): {
  valid: boolean;
  reason?: string;
} {
  if (password.length < 10) {
    return {
      valid: false,
      reason: "A senha deve conter no mínimo 10 caracteres.",
    };
  }
  if (password.length > 128) {
    return {
      valid: false,
      reason: "A senha deve conter no máximo 128 caracteres.",
    };
  }
  if (
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/[0-9]/.test(password) ||
    !/[^A-Za-z0-9]/.test(password)
  ) {
    return {
      valid: false,
      reason:
        "A senha deve combinar letras maiúsculas, minúsculas, números e ao menos um caractere especial.",
    };
  }
  if (COMMON_WEAK_PASSWORDS.has(password.trim().toLowerCase())) {
    return {
      valid: false,
      reason: "A senha informada é muito comum. Escolha uma combinação única.",
    };
  }
  return { valid: true };
}

/**
 * Valida magic bytes de XLSX (assinatura ZIP) e rejeita bytes binários NUL em CSV.
 */
export function detectSpreadsheetContentSafety(
  buffer: Buffer,
  ext: "xlsx" | "csv",
): { valid: boolean; reason?: string } {
  if (buffer.length === 0) {
    return { valid: false, reason: "Arquivo de planilha vazio." };
  }

  if (ext === "xlsx") {
    const isZipHeader =
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      ((buffer[2] === 0x03 && buffer[3] === 0x04) ||
        (buffer[2] === 0x05 && buffer[3] === 0x06));
    if (!isZipHeader) {
      return {
        valid: false,
        reason: "O conteúdo do arquivo não corresponde a um .xlsx válido.",
      };
    }
    return { valid: true };
  }

  // Para CSV, rejeita NUL bytes nos primeiros 8 KB (arquivos binários disfarçados)
  const sample = buffer.subarray(0, 8192);
  if (sample.includes(0x00)) {
    return {
      valid: false,
      reason: "Arquivo .csv contém bytes binários inválidos.",
    };
  }
  return { valid: true };
}

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export function sanitizeHexColor(color: string, fallback: string): string {
  const safeFallback = HEX_COLOR_REGEX.test(fallback) ? fallback : "#111827";
  if (typeof color !== "string") return safeFallback;
  const trimmed = color.trim();
  return HEX_COLOR_REGEX.test(trimmed) ? trimmed : safeFallback;
}

const SAFE_IMAGE_DATA_URI_REGEX =
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export function isSafeImageDataUri(
  uri: string | null | undefined,
): uri is string {
  if (!uri || typeof uri !== "string") return false;
  return SAFE_IMAGE_DATA_URI_REGEX.test(uri);
}

export function isValidHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}
