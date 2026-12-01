import { describe, expect, it } from "vitest";
import {
  generateUniqueValidationCode,
  generateValidationCodeCandidate,
  isValidValidationCodeFormat,
  normalizeValidationCode,
} from "@/lib/validation-code";

describe("Validation code service", () => {
  it("generates codes matching ARAPIRACA2026/123456 format", () => {
    const code = generateValidationCodeCandidate("ARAPIRACA", 2026);
    expect(code).toMatch(/^ARAPIRACA2026\/\d{6}$/);
    expect(isValidValidationCodeFormat(code)).toBe(true);
  });

  it("normalizes whitespace and casing around slash", () => {
    expect(normalizeValidationCode("  arapiraca2026 / 123456  ")).toBe(
      "ARAPIRACA2026/123456",
    );
    expect(isValidValidationCodeFormat("ARAPIRACA2026/123456")).toBe(true);
  });

  it("retries when a collision is reported by existsFn", async () => {
    let calls = 0;
    const code = await generateUniqueValidationCode(
      "ARAPIRACA",
      2026,
      async () => {
        calls++;
        return calls <= 2;
      },
      10,
    );
    expect(calls).toBe(3);
    expect(code).toMatch(/^ARAPIRACA2026\/\d{6}$/);
  });
});
