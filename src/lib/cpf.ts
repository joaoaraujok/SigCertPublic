/**
 * Utilitários de validação, normalização, formatação e mascaramento (LGPD) de CPF.
 */

export function normalizeCpf(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";

  const raw =
    typeof value === "number"
      ? Number.isFinite(value)
        ? Math.trunc(value).toString()
        : ""
      : String(value);

  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";

  // Preserva zeros à esquerda perdidos por planilhas numéricas
  if (digits.length < 11) {
    return digits.padStart(11, "0");
  }

  return digits;
}

export function isValidCpf(value: string | number | null | undefined): boolean {
  const cpf = normalizeCpf(value);
  if (!/^\d{11}$/.test(cpf)) return false;

  // Rejeita sequências repetidas como 00000000000, 11111111111, etc.
  if (/^(\d)\1{10}$/.test(cpf)) return false;

  const digits = cpf.split("").map((d) => Number(d));

  // Primeiro dígito verificador
  let sum1 = 0;
  for (let i = 0; i < 9; i++) {
    sum1 += digits[i] * (10 - i);
  }
  const rem1 = (sum1 * 10) % 11;
  const check1 = rem1 === 10 ? 0 : rem1;
  if (check1 !== digits[9]) return false;

  // Segundo dígito verificador
  let sum2 = 0;
  for (let i = 0; i < 10; i++) {
    sum2 += digits[i] * (11 - i);
  }
  const rem2 = (sum2 * 10) % 11;
  const check2 = rem2 === 10 ? 0 : rem2;
  if (check2 !== digits[10]) return false;

  return true;
}

export function formatCpf(value: string): string {
  const cpf = normalizeCpf(value);
  if (cpf.length !== 11) return value;
  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9, 11)}`;
}

/**
 * Mascara o CPF conforme boas práticas da LGPD: ***.123.456-**
 */
export function maskCpf(value: string): string {
  const cpf = normalizeCpf(value);
  if (cpf.length !== 11) return "***.***.***-**";
  return `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**`;
}
