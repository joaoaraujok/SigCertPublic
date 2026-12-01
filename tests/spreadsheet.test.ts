import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  exportModuleSpreadsheet,
  parseParticipantsSpreadsheet,
} from "@/lib/spreadsheet";

describe("Spreadsheet import/export", () => {
  it("parses xlsx preserving leading zero CPFs, detecting invalid rows and duplicates", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Participantes");
    ws.addRow(["Nome completo", "CPF", "E-mail"]);
    // CPF inválido com zero à esquerda (dígito verificador incorreto)
    ws.addRow(["Ana Inválida", "01234567899", "ana@example.com"]);
    // CPF válido numérico (52998224725)
    ws.addRow(["Maria Eduarda", 52998224725, "maria@example.com"]);
    // Duplicado de Maria Eduarda
    ws.addRow(["Maria Eduarda Dup", "529.982.247-25", ""]);
    // CPF inválido (sequência repetida)
    ws.addRow(["João Inválido", "11111111111", "joao@example.com"]);
    // Outro CPF válido com zero à esquerda passado como número (00000000191)
    ws.addRow(["Carlos Zero Esquerda", 191, "carlos@example.com"]);

    const arrayBuf = await wb.xlsx.writeBuffer();
    const result = await parseParticipantsSpreadsheet(
      Buffer.from(arrayBuf),
      "participantes.xlsx",
    );

    expect(result.validRows.map((r) => r.cpf)).toEqual([
      "52998224725",
      "00000000191",
    ]);
    expect(result.duplicateRows).toHaveLength(1);
    expect(result.invalidRows).toHaveLength(2); // 01234567899 e 11111111111 são inválidos
  });

  it("exports xlsx with validation codes and links", async () => {
    const buffer = await exportModuleSpreadsheet("Formação Teste", [
      {
        fullName: "Maria Clara Oliveira",
        cpf: "00000000191",
        email: "maria@example.com",
        certificateStatus: "Emitido",
        validationCode: "ARAPIRACA2026/123456",
        validationLink:
          "http://localhost:3000/validar?codigo=ARAPIRACA2026%2F123456",
        downloadLink: "http://localhost:3000/api/certificados/123/download",
      },
    ]);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    expect(ws.getRow(2).getCell(1).value).toBe("Maria Clara Oliveira");
    expect(ws.getRow(2).getCell(2).value).toBe("000.000.001-91");
    expect(ws.getRow(2).getCell(5).value).toBe("ARAPIRACA2026/123456");
  });
});
