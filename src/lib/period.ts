export const MONTHS_PT_BR = [
  { value: 1, label: "Janeiro" },
  { value: 2, label: "Fevereiro" },
  { value: 3, label: "Março" },
  { value: 4, label: "Abril" },
  { value: 5, label: "Maio" },
  { value: 6, label: "Junho" },
  { value: 7, label: "Julho" },
  { value: 8, label: "Agosto" },
  { value: 9, label: "Setembro" },
  { value: 10, label: "Outubro" },
  { value: 11, label: "Novembro" },
  { value: 12, label: "Dezembro" },
] as const;

export interface PeriodRange {
  startMonth: number;
  startYear: number;
  endMonth: number;
  endYear: number;
}

export function getYearOptions(
  start = 2015,
  end = new Date().getFullYear() + 5,
): number[] {
  const years: number[] = [];
  for (let y = end; y >= start; y--) {
    years.push(y);
  }
  return years;
}

export function isValidPeriodRange(
  startMonth: number,
  startYear: number,
  endMonth: number,
  endYear: number,
): boolean {
  if (
    startMonth < 1 ||
    startMonth > 12 ||
    endMonth < 1 ||
    endMonth > 12 ||
    startYear < 1990 ||
    endYear < 1990
  ) {
    return false;
  }
  if (endYear < startYear) return false;
  if (endYear === startYear && endMonth < startMonth) return false;
  return true;
}

export function getMonthNamePtBr(month: number): string {
  return MONTHS_PT_BR.find((m) => m.value === month)?.label ?? "Janeiro";
}

/**
 * Formata o período em texto oficial para o certificado e portal público:
 * - Mesmo mês e ano: "Março de 2026"
 * - Mesmo ano: "Fevereiro a Novembro de 2025"
 * - Anos diferentes: "Novembro de 2025 a Fevereiro de 2026"
 */
export function formatPeriodLabel(range: PeriodRange): string {
  const startMonthName = getMonthNamePtBr(range.startMonth);
  const endMonthName = getMonthNamePtBr(range.endMonth);

  if (range.startYear === range.endYear && range.startMonth === range.endMonth) {
    return `${startMonthName} de ${range.startYear}`;
  }

  if (range.startYear === range.endYear) {
    return `${startMonthName} a ${endMonthName} de ${range.startYear}`;
  }

  return `${startMonthName} de ${range.startYear} a ${endMonthName} de ${range.endYear}`;
}

function findMonthByName(raw: string): number | null {
  const norm = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  for (const m of MONTHS_PT_BR) {
    const mNorm = m.label
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (mNorm === norm) return m.value;
  }
  return null;
}

/**
 * Tenta inferir mês/ano inicial e final a partir de um periodLabel legado.
 */
export function parsePeriodLabel(label: string): PeriodRange {
  const currentYear = new Date().getFullYear();
  const fallback: PeriodRange = {
    startMonth: 1,
    startYear: currentYear,
    endMonth: 12,
    endYear: currentYear,
  };

  if (!label) return fallback;
  const cleaned = label.trim();

  // Ex.: "Novembro de 2025 a Fevereiro de 2026"
  const crossYearMatch = cleaned.match(
    /^([A-Za-zÀ-ÿçÇ]+)\s+de\s+(\d{4})\s+a\s+([A-Za-zÀ-ÿçÇ]+)\s+de\s+(\d{4})$/i,
  );
  if (crossYearMatch) {
    const sm = findMonthByName(crossYearMatch[1]);
    const sy = Number.parseInt(crossYearMatch[2], 10);
    const em = findMonthByName(crossYearMatch[3]);
    const ey = Number.parseInt(crossYearMatch[4], 10);
    if (sm && em && isValidPeriodRange(sm, sy, em, ey)) {
      return { startMonth: sm, startYear: sy, endMonth: em, endYear: ey };
    }
  }

  // Ex.: "Fevereiro a Novembro de 2025"
  const sameYearMatch = cleaned.match(
    /^([A-Za-zÀ-ÿçÇ]+)\s+a\s+([A-Za-zÀ-ÿçÇ]+)\s+de\s+(\d{4})$/i,
  );
  if (sameYearMatch) {
    const sm = findMonthByName(sameYearMatch[1]);
    const em = findMonthByName(sameYearMatch[2]);
    const y = Number.parseInt(sameYearMatch[3], 10);
    if (sm && em && isValidPeriodRange(sm, y, em, y)) {
      return { startMonth: sm, startYear: y, endMonth: em, endYear: y };
    }
  }

  // Ex.: "Março de 2026"
  const singleMonthMatch = cleaned.match(
    /^([A-Za-zÀ-ÿçÇ]+)\s+de\s+(\d{4})$/i,
  );
  if (singleMonthMatch) {
    const m = findMonthByName(singleMonthMatch[1]);
    const y = Number.parseInt(singleMonthMatch[2], 10);
    if (m) {
      return { startMonth: m, startYear: y, endMonth: m, endYear: y };
    }
  }

  return fallback;
}
