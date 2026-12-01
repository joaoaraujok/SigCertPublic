export interface SyllabusItemInput {
  id?: string;
  order: number;
  contentType: string;
  contentName: string;
  hours: number;
}

export interface GroupedSyllabusRow {
  id?: string;
  order: number;
  contentType: string;
  contentName: string;
  hours: number;
  isFirstInGroup: boolean;
  rowSpan: number;
}

export interface GroupedSyllabusResult {
  rows: GroupedSyllabusRow[];
  totalHours: number;
}

/**
 * Agrupa itens consecutivos com o mesmo Tipo de Conteúdo (ex.: SEMINÁRIO)
 * para renderizar rowspan automático na tabela do verso e no portal de validação.
 */
export function groupSyllabusItems(
  items: SyllabusItemInput[],
): GroupedSyllabusResult {
  const sorted = [...items].sort((a, b) => a.order - b.order);
  const rows: GroupedSyllabusRow[] = sorted.map((item) => ({
    id: item.id,
    order: item.order,
    contentType: item.contentType.trim(),
    contentName: item.contentName.trim(),
    hours: item.hours,
    isFirstInGroup: true,
    rowSpan: 1,
  }));

  let totalHours = 0;
  let groupStartIdx = 0;

  for (let i = 0; i < rows.length; i++) {
    totalHours += rows[i].hours;
    if (i === 0) continue;

    const prevKey = rows[groupStartIdx].contentType.toUpperCase();
    const currKey = rows[i].contentType.toUpperCase();

    if (prevKey === currKey && currKey !== "") {
      rows[groupStartIdx].rowSpan += 1;
      rows[i].isFirstInGroup = false;
      rows[i].rowSpan = 0;
    } else {
      groupStartIdx = i;
    }
  }

  return { rows, totalHours };
}
