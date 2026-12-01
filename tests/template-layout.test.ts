import { describe, expect, it } from "vitest";
import {
  clampBoxCoordinates,
  DEFAULT_LAYOUT_CONFIG,
  FONT_FAMILIES,
  interpolateCertificationText,
  LayoutConfigSchema,
} from "@/lib/template-layout";

describe("Template layout & constraints", () => {
  it("validates default layout config with Zod and supports expanded font catalog", () => {
    const parsed = LayoutConfigSchema.safeParse(DEFAULT_LAYOUT_CONFIG);
    expect(parsed.success).toBe(true);
    expect(FONT_FAMILIES.length).toBe(23);

    const custom = structuredClone(DEFAULT_LAYOUT_CONFIG);
    custom.front.participantName.fontFamily = "Great Vibes";
    custom.front.courseName.fontFamily = "Cinzel";
    custom.back.syllabusTable.headerFontFamily = "Poppins";
    custom.back.syllabusTable.bodyFontFamily = "Roboto";
    custom.back.syllabusTable.footerFontFamily = "Playfair Display";
    expect(LayoutConfigSchema.safeParse(custom).success).toBe(true);
  });

  it("maintains backward compatibility when legacy syllabusTable config omits new fields", () => {
    const legacy = {
      front: DEFAULT_LAYOUT_CONFIG.front,
      back: {
        syllabusTable: {
          x: 8,
          y: 14,
          width: 84,
          height: 58,
          headerBgColor: "#1B4F9C",
          headerTextColor: "#FFFFFF",
          borderColor: "#111827",
          textColor: "#111827",
          fontSizeMin: 8,
          fontSizeMax: 11,
        },
        validationCode: DEFAULT_LAYOUT_CONFIG.back.validationCode,
      },
    };
    const parsed = LayoutConfigSchema.safeParse(legacy);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.back.syllabusTable.colTypeWidth).toBe(22);
      expect(parsed.data.back.syllabusTable.headerFontFamily).toBe("Inter");
      expect(parsed.data.back.syllabusTable.footerFontSize).toBe(10);
    }
  });

  it("rejects syllabusTable smaller than minimum 40% width, invalid column sums, or overflowing 100%", () => {
    const invalid = structuredClone(DEFAULT_LAYOUT_CONFIG);
    invalid.back.syllabusTable.width = 25;
    expect(LayoutConfigSchema.safeParse(invalid).success).toBe(false);

    const invalidCols = structuredClone(DEFAULT_LAYOUT_CONFIG);
    invalidCols.back.syllabusTable.colTypeWidth = 48;
    invalidCols.back.syllabusTable.colHoursWidth = 38; // 100 - 86 = 14% < 20%
    expect(LayoutConfigSchema.safeParse(invalidCols).success).toBe(false);

    const overflow = structuredClone(DEFAULT_LAYOUT_CONFIG);
    overflow.front.participantName.x = 70;
    overflow.front.participantName.width = 40;
    expect(LayoutConfigSchema.safeParse(overflow).success).toBe(false);
  });

  it("clamps box coordinates safely inside bounds", () => {
    const clamped = clampBoxCoordinates("syllabusTable", {
      x: 80,
      y: 90,
      width: 20,
      height: 10,
    });
    expect(clamped.width).toBe(40);
    expect(clamped.height).toBe(20);
    expect(clamped.x + clamped.width).toBeLessThanOrEqual(100);
    expect(clamped.y + clamped.height).toBeLessThanOrEqual(100);
  });

  it("interpolates template variables accurately", () => {
    const text = interpolateCertificationText(
      "Certificamos {{nome}} ({{cpf}}) no curso {{curso}} em {{periodo}} com {{carga_horaria}}h.",
      {
        nome: "Maria Clara Oliveira",
        cpf: "529.982.247-25",
        curso: "Formação Docente",
        periodo: "2025",
        carga_horaria: 48,
      },
    );
    expect(text).toBe(
      "Certificamos Maria Clara Oliveira (529.982.247-25) no curso Formação Docente em 2025 com 48h.",
    );
  });
});
