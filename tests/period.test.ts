import { describe, expect, it } from "vitest";
import {
  formatPeriodLabel,
  isValidPeriodRange,
  parsePeriodLabel,
} from "@/lib/period";

describe("Period formatting & validation", () => {
  it("formats single month, same-year range, and cross-year range", () => {
    expect(
      formatPeriodLabel({
        startMonth: 3,
        startYear: 2026,
        endMonth: 3,
        endYear: 2026,
      }),
    ).toBe("Março de 2026");

    expect(
      formatPeriodLabel({
        startMonth: 2,
        startYear: 2025,
        endMonth: 11,
        endYear: 2025,
      }),
    ).toBe("Fevereiro a Novembro de 2025");

    expect(
      formatPeriodLabel({
        startMonth: 11,
        startYear: 2025,
        endMonth: 2,
        endYear: 2026,
      }),
    ).toBe("Novembro de 2025 a Fevereiro de 2026");
  });

  it("rejects end date earlier than start date", () => {
    expect(isValidPeriodRange(5, 2026, 3, 2026)).toBe(false);
    expect(isValidPeriodRange(1, 2026, 12, 2025)).toBe(false);
    expect(isValidPeriodRange(2, 2025, 11, 2025)).toBe(true);
  });

  it("parses formatted period labels back into numeric ranges", () => {
    expect(parsePeriodLabel("Fevereiro a Novembro de 2025")).toEqual({
      startMonth: 2,
      startYear: 2025,
      endMonth: 11,
      endYear: 2025,
    });
    expect(parsePeriodLabel("Novembro de 2025 a Fevereiro de 2026")).toEqual({
      startMonth: 11,
      startYear: 2025,
      endMonth: 2,
      endYear: 2026,
    });
    expect(parsePeriodLabel("Março de 2026")).toEqual({
      startMonth: 3,
      startYear: 2026,
      endMonth: 3,
      endYear: 2026,
    });
  });
});
