import { describe, expect, it } from "vitest";
import { getEmbeddedFontFaceCss } from "@/lib/pdf/fonts";
import { playwrightPool } from "@/lib/pdf/playwright-pool";
import { renderCertificateHtml } from "@/lib/pdf/render-certificate-html";
import { DEFAULT_LAYOUT_CONFIG } from "@/lib/template-layout";

describe("Certificate HTML & PDF renderer", () => {
  it("renders front and back HTML with custom table header/footer fonts, cell dimensions, rowspan and validation code", async () => {
    const layout = structuredClone(DEFAULT_LAYOUT_CONFIG);
    layout.front.participantName.fontFamily = "Great Vibes";
    layout.back.syllabusTable.colTypeWidth = 28;
    layout.back.syllabusTable.colHoursWidth = 18;
    layout.back.syllabusTable.headerRowHeight = 36;
    layout.back.syllabusTable.bodyRowHeight = 28;
    layout.back.syllabusTable.footerRowHeight = 32;
    layout.back.syllabusTable.headerFontFamily = "Poppins";
    layout.back.syllabusTable.headerFontSize = 12;
    layout.back.syllabusTable.bodyFontFamily = "Lora";
    layout.back.syllabusTable.footerFontFamily = "Montserrat";
    layout.back.syllabusTable.footerFontSize = 11;

    const fontFaceCss = await getEmbeddedFontFaceCss([
      "Great Vibes",
      "Poppins",
      "Lora",
      "Montserrat",
      "Inter",
    ]);

    expect(fontFaceCss).toContain("font-family: 'Great Vibes'");
    expect(fontFaceCss).toContain("font-family: 'Poppins'");

    const html = await renderCertificateHtml({
      courseName: "FORMAÇÃO CONTINUADA",
      periodLabel: "Fevereiro a Novembro de 2025",
      workloadHours: 48,
      participantName: "Maria Clara Oliveira",
      participantCpfFormatted: "529.982.247-25",
      validationCode: "ARAPIRACA2026/123456",
      validationUrl:
        "http://localhost:3000/validar?codigo=ARAPIRACA2026%2F123456",
      frontImageDataUri: null,
      backImageDataUri: null,
      layoutConfig: layout,
      syllabusItems: [
        {
          order: 1,
          contentType: "MÓDULO I",
          contentName: "Base Nacional",
          hours: 40,
        },
        {
          order: 2,
          contentType: "SEMINÁRIO",
          contentName: "Palestra 1",
          hours: 4,
        },
        {
          order: 3,
          contentType: "SEMINÁRIO",
          contentName: "Palestra 2",
          hours: 4,
        },
      ],
      fontFaceCss,
    });

    expect(html).toContain("Maria Clara Oliveira");
    expect(html).toContain("ARAPIRACA2026/123456");
    expect(html).toContain('rowspan="2"');
    expect(html).toContain("TOTAL");
    expect(html).toContain("48 h");
    expect(html).toContain("width:28%");
    expect(html).toContain("width:54%");
    expect(html).toContain("width:18%");
    expect(html).toContain("height:36px");
    expect(html).toContain("font-size: 12pt");
    expect(html).toContain("font-size: 11pt");
    expect(html).toContain("'Poppins', sans-serif");
    expect(html).toContain("'Lora', serif");
    expect(html).toContain("'Montserrat', sans-serif");
  });

  it("generates a real 2-page PDF buffer via Playwright with expanded fonts", async () => {
    const fontFaceCss = await getEmbeddedFontFaceCss([
      "Great Vibes",
      "Montserrat",
      "Inter",
    ]);
    const layout = structuredClone(DEFAULT_LAYOUT_CONFIG);
    layout.front.participantName.fontFamily = "Great Vibes";

    const html = await renderCertificateHtml({
      courseName: "CURSO TESTE SIGCERT",
      periodLabel: "Março de 2026",
      workloadHours: 20,
      participantName: "Fernanda Cristina Monteiro de Vasconcelos",
      participantCpfFormatted: "529.982.247-25",
      validationCode: "ARAPIRACA2026/123456",
      validationUrl:
        "http://localhost:3000/validar?codigo=ARAPIRACA2026%2F123456",
      frontImageDataUri: null,
      backImageDataUri: null,
      layoutConfig: layout,
      syllabusItems: [
        {
          order: 1,
          contentType: "MÓDULO I",
          contentName: "Introdução",
          hours: 20,
        },
      ],
      fontFaceCss,
    });

    const pdf = await playwrightPool.renderHtmlToPdf(html);
    await playwrightPool.close();

    expect(pdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(5000);
  });
});
