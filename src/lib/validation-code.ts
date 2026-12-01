import { randomInt } from "crypto";

const VALIDATION_CODE_REGEX = /^[A-Z0-9_-]+[0-9]{4}\/[0-9]{6}$/;

export function sanitizeValidationPrefix(prefix: string): string {
  const cleaned = prefix
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "");
  return cleaned || "ARAPIRACA";
}

/**
 * Gera candidato no padrão oficial: [PREFIXO][ANO]/[6_DIGITOS_ALEATORIOS]
 * Ex.: ARAPIRACA2026/123456 usando CSPRNG (crypto.randomInt).
 */
export function generateValidationCodeCandidate(
  prefix = "ARAPIRACA",
  year: number = new Date().getFullYear(),
): string {
  const cleanPrefix = sanitizeValidationPrefix(prefix);
  const normalizedYear = Math.trunc(year);
  const randomDigits = randomInt(0, 1_000_000).toString().padStart(6, "0");
  return `${cleanPrefix}${normalizedYear}/${randomDigits}`;
}

export async function generateUniqueValidationCode(
  prefix: string,
  year: number,
  existsFn: (code: string) => Promise<boolean>,
  maxAttempts = 25,
): Promise<string> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const candidate = generateValidationCodeCandidate(prefix, year);
    const exists = await existsFn(candidate);
    if (!exists) {
      return candidate;
    }
  }
  throw new Error(
    "Não foi possível gerar um código de validação único após múltiplas tentativas.",
  );
}

export function normalizeValidationCode(raw: string): string {
  return raw
    .trim()
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s+/g, "")
    .toUpperCase();
}

export function isValidValidationCodeFormat(code: string): boolean {
  return VALIDATION_CODE_REGEX.test(normalizeValidationCode(code));
}

export function validationCodeToStorageSafe(code: string): string {
  return normalizeValidationCode(code).replace(/[^A-Z0-9_-]/g, "_");
}
