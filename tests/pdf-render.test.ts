import { createHash } from "crypto";
import { afterAll, describe, expect, it } from "vitest";
import { getEmbeddedFontFaceCss } from "@/lib/pdf/fonts";
import {
  buildVirtualAssetUrl,
  playwrightPool,
} from "@/lib/pdf/playwright-pool";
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

    expect(pdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(5000);
  });

  it("embeds front and back background images across reused pool pages and blocks arbitrary URLs", async () => {
    const png1 = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    const png2 = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mNk+M9QzwAEjDAGACcRAw+6u67XAAAAAElFTkSuQmCC",
      "base64",
    );

    const hash1 = createHash("sha256").update(png1).digest("hex").slice(0, 24);
    const hash2 = createHash("sha256").update(png2).digest("hex").slice(0, 24);
    expect(hash1).not.toBe(hash2);

    const url1Front = buildVirtualAssetUrl("front", hash1);
    const url1Back = buildVirtualAssetUrl("back", hash1);
    const url2Front = buildVirtualAssetUrl("front", hash2);
    const url2Back = buildVirtualAssetUrl("back", hash2);

    const fontFaceCss = await getEmbeddedFontFaceCss(["Inter"]);
    const layout = structuredClone(DEFAULT_LAYOUT_CONFIG);

    // SSRF guard: rejeita URLs arbitrárias e URL virtual sem hash válido
    const blockedHtml = await renderCertificateHtml({
      courseName: "CURSO TESTE SSRF",
      periodLabel: "Março de 2026",
      workloadHours: 10,
      participantName: "Participante Teste",
      participantCpfFormatted: "529.982.247-25",
      validationCode: "ARAPIRACA2026/000001",
      validationUrl: "http://localhost:3000/validar?codigo=ARAPIRACA2026%2F000001",
      frontImageSrc: "https://evil.example/bg.png",
      backImageSrc: "https://sigcert.local/asset/front",
      layoutConfig: layout,
      syllabusItems: [],
      fontFaceCss,
    });
    expect(blockedHtml).not.toContain("https://evil.example/bg.png");
    expect(blockedHtml).not.toContain("https://sigcert.local/asset/front");
    expect(blockedHtml).toContain("bg-placeholder");

    // Render 1 com PNG 1 (1x1)
    const html1 = await renderCertificateHtml({
      courseName: "CURSO TESTE IMAGEM 1",
      periodLabel: "Março de 2026",
      workloadHours: 10,
      participantName: "Fernanda Cristina Monteiro de Vasconcelos",
      participantCpfFormatted: "529.982.247-25",
      validationCode: "ARAPIRACA2026/000002",
      validationUrl: "http://localhost:3000/validar?codigo=ARAPIRACA2026%2F000002",
      frontImageSrc: url1Front,
      backImageSrc: url1Back,
      layoutConfig: layout,
      syllabusItems: [],
      fontFaceCss,
    });

    const pdf1 = await playwrightPool.renderHtmlToPdf(html1, {
      [url1Front]: { buffer: png1, mime: "image/png", hash: hash1 },
      [url1Back]: { buffer: png1, mime: "image/png", hash: hash1 },
    });

    expect(pdf1.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdf1.includes(Buffer.from("/Image"))).toBe(true);

    // Render 2 logo em seguida reutilizando Page do pool, com PNG 2 (2x2 distinto)
    const html2 = await renderCertificateHtml({
      courseName: "CURSO TESTE IMAGEM 2",
      periodLabel: "Março de 2026",
      workloadHours: 10,
      participantName: "Fernanda Cristina Monteiro de Vasconcelos",
      participantCpfFormatted: "529.982.247-25",
      validationCode: "ARAPIRACA2026/000002",
      validationUrl: "http://localhost:3000/validar?codigo=ARAPIRACA2026%2F000002",
      frontImageSrc: url2Front,
      backImageSrc: url2Back,
      layoutConfig: layout,
      syllabusItems: [],
      fontFaceCss,
    });

    const pdf2 = await playwrightPool.renderHtmlToPdf(html2, {
      [url2Front]: { buffer: png2, mime: "image/png", hash: hash2 },
      [url2Back]: { buffer: png2, mime: "image/png", hash: hash2 },
    });

    expect(pdf2.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdf2.includes(Buffer.from("/Image"))).toBe(true);
    expect(pdf2.equals(pdf1)).toBe(false);
  });

  afterAll(async () => {
    await playwrightPool.close();
  });
});
