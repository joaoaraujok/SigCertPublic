import ExcelJS from "exceljs";
import { formatCpf, isValidCpf, normalizeCpf } from "@/lib/cpf";
import { AppUserError } from "@/lib/errors";
import {
  detectSpreadsheetContentSafety,
  sanitizeSpreadsheetFormula,
} from "@/lib/security";

const MAX_SPREADSHEET_ROWS = 10_000;

export interface ParsedParticipantRow {
  rowNumber: number;
  fullName: string;
  cpf: string;
  cpfFormatted: string;
  email: string | null;
}

export interface InvalidParticipantRow {
  rowNumber: number;
  fullName: string;
  rawCpf: string;
  email: string | null;
  reason: string;
}

export interface DuplicateParticipantRow {
  rowNumber: number;
  fullName: string;
  cpf: string;
  reason: string;
}

export interface SpreadsheetPreviewResult {
  totalRows: number;
  validRows: ParsedParticipantRow[];
  invalidRows: InvalidParticipantRow[];
  duplicateRows: DuplicateParticipantRow[];
}

function normalizeHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function extractCellString(cellValue: ExcelJS.CellValue): string {
  if (cellValue === null || cellValue === undefined) return "";
  if (typeof cellValue === "string") return cellValue.trim();
  if (typeof cellValue === "number") {
    return Number.isFinite(cellValue) ? Math.trunc(cellValue).toString() : "";
  }
  if (typeof cellValue === "boolean") return cellValue ? "true" : "false";
  if (cellValue instanceof Date) return cellValue.toISOString();
  if (typeof cellValue === "object") {
    if ("text" in cellValue && typeof cellValue.text === "string") {
      return cellValue.text.trim();
    }
    if ("richText" in cellValue && Array.isArray(cellValue.richText)) {
      return cellValue.richText
        .map((part) => part.text ?? "")
        .join("")
        .trim();
    }
    if ("result" in cellValue && cellValue.result !== undefined) {
      return extractCellString(cellValue.result as ExcelJS.CellValue);
    }
  }
  return String(cellValue).trim();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Lê CSV respeitando delimitadores ',' ou ';' e aspas, preservando strings de CPF.
 */
function parseCsvLines(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.split(/\r?\n/)[0] ?? "";
  const delimiter =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0)
      ? ";"
      : ",";

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (ch === "\n") {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
    } else if (ch !== "\r") {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell !== "")) {
      rows.push(currentRow);
    }
  }

  return rows;
}

export async function parseParticipantsSpreadsheet(
  buffer: Buffer,
  filename: string,
): Promise<SpreadsheetPreviewResult> {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  let matrix: Array<{ rowNumber: number; cells: string[] }> = [];

  if (ext === "csv") {
    const safety = detectSpreadsheetContentSafety(buffer, "csv");
    if (!safety.valid) {
      throw new AppUserError(safety.reason || "Arquivo CSV inválido.");
    }
    const text = buffer.toString("utf-8");
    const csvRows = parseCsvLines(text);
    matrix = csvRows.map((cells, idx) => ({ rowNumber: idx + 1, cells }));
  } else if (ext === "xlsx") {
    const safety = detectSpreadsheetContentSafety(buffer, "xlsx");
    if (!safety.valid) {
      throw new AppUserError(safety.reason || "Arquivo XLSX inválido.");
    }
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw new AppUserError("A planilha não possui abas válidas.");
    }
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const cells: string[] = [];
      const maxCol = Math.max(row.cellCount, 5);
      for (let col = 1; col <= maxCol; col++) {
        cells.push(extractCellString(row.getCell(col).value));
      }
      if (cells.some((c) => c !== "")) {
        matrix.push({ rowNumber, cells });
      }
    });
  } else {
    throw new AppUserError(
      "Formato não suportado. Envie um arquivo .xlsx ou .csv.",
    );
  }

  if (matrix.length < 2) {
    throw new AppUserError(
      "A planilha precisa conter uma linha de cabeçalho e ao menos uma linha de dados.",
    );
  }

  if (matrix.length - 1 > MAX_SPREADSHEET_ROWS) {
    throw new AppUserError(
      `A planilha excede o limite de ${MAX_SPREADSHEET_ROWS} linhas por importação.`,
    );
  }

  const headerCells = matrix[0].cells.map(normalizeHeader);
  const nameIdx = headerCells.findIndex((h) =>
    ["nomecompleto", "nome", "participante", "fullname", "aluno"].includes(h),
  );
  const cpfIdx = headerCells.findIndex((h) =>
    ["cpf", "documento", "cpfcnpj"].includes(h),
  );
  const emailIdx = headerCells.findIndex((h) =>
    ["email", "e-mail".replace("-", ""), "correio"].includes(h),
  );

  if (nameIdx === -1 || cpfIdx === -1) {
    throw new AppUserError(
      'Cabeçalho obrigatório não encontrado. Certifique-se de que existem as colunas "Nome completo" e "CPF".',
    );
  }

  const validRows: ParsedParticipantRow[] = [];
  const invalidRows: InvalidParticipantRow[] = [];
  const duplicateRows: DuplicateParticipantRow[] = [];
  const seenCpfs = new Set<string>();

  for (let i = 1; i < matrix.length; i++) {
    const { rowNumber, cells } = matrix[i];
    const fullName = (cells[nameIdx] ?? "").replace(/\s+/g, " ").trim();
    const rawCpf = (cells[cpfIdx] ?? "").trim();
    const rawEmail =
      emailIdx !== -1 ? (cells[emailIdx] ?? "").trim().toLowerCase() : "";
    const email = rawEmail || null;

    if (!fullName && !rawCpf && !rawEmail) continue;

    if (fullName.length < 3) {
      invalidRows.push({
        rowNumber,
        fullName,
        rawCpf,
        email,
        reason: "Nome completo ausente ou muito curto",
      });
      continue;
    }

    const cpf = normalizeCpf(rawCpf);
    if (!isValidCpf(cpf)) {
      invalidRows.push({
        rowNumber,
        fullName,
        rawCpf,
        email,
        reason: "CPF inválido",
      });
      continue;
    }

    if (email && !isValidEmail(email)) {
      invalidRows.push({
        rowNumber,
        fullName,
        rawCpf,
        email,
        reason: "E-mail em formato inválido",
      });
      continue;
    }

    if (seenCpfs.has(cpf)) {
      duplicateRows.push({
        rowNumber,
        fullName,
        cpf,
        reason: "CPF duplicado nesta mesma planilha",
      });
      continue;
    }

    seenCpfs.add(cpf);
    validRows.push({
      rowNumber,
      fullName,
      cpf,
      cpfFormatted: formatCpf(cpf),
      email,
    });
  }

  return {
    totalRows: validRows.length + invalidRows.length + duplicateRows.length,
    validRows,
    invalidRows,
    duplicateRows,
  };
}

export interface ModuleExportRow {
  fullName: string;
  cpf: string;
  email: string | null;
  certificateStatus: string;
  validationCode: string;
  validationLink: string;
  downloadLink: string;
}

export async function exportModuleSpreadsheet(
  moduleName: string,
  rows: ModuleExportRow[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SigCert";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Certificados");

  sheet.columns = [
    { header: "Nome completo", key: "fullName", width: 38 },
    { header: "CPF", key: "cpf", width: 18 },
    { header: "E-mail", key: "email", width: 32 },
    { header: "Status", key: "certificateStatus", width: 16 },
    { header: "Código de Validação", key: "validationCode", width: 24 },
    { header: "Link de Validação", key: "validationLink", width: 48 },
    { header: "Link do Certificado", key: "downloadLink", width: 48 },
  ];

  // Estilo do cabeçalho
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0F2D5C" },
  };
  headerRow.alignment = { vertical: "middle", horizontal: "left" };
  headerRow.height = 24;

  // Força coluna CPF como texto para preservar zeros à esquerda
  sheet.getColumn("cpf").numFmt = "@";

  for (const row of rows) {
    const added = sheet.addRow({
      fullName: sanitizeSpreadsheetFormula(row.fullName),
      cpf: formatCpf(row.cpf),
      email: sanitizeSpreadsheetFormula(row.email ?? ""),
      certificateStatus: sanitizeSpreadsheetFormula(row.certificateStatus),
      validationCode: sanitizeSpreadsheetFormula(row.validationCode),
      validationLink: row.validationLink,
      downloadLink: row.downloadLink,
    });
    added.getCell("cpf").numFmt = "@";
  }

  sheet.autoFilter = {
    from: "A1",
    to: "G1",
  };

  sheet.addRow([]);
  sheet.addRow([`Módulo: ${sanitizeSpreadsheetFormula(moduleName)}`]);

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
