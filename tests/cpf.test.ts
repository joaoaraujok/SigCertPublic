import { describe, expect, it } from "vitest";
import { formatCpf, isValidCpf, maskCpf, normalizeCpf } from "@/lib/cpf";

describe("CPF utilities", () => {
  it("preserves leading zeros from numeric spreadsheet values", () => {
    expect(normalizeCpf(1234567890)).toBe("01234567890");
    expect(normalizeCpf("1234567890")).toBe("01234567890");
    expect(normalizeCpf("012.345.678-90")).toBe("01234567890");
  });

  it("validates check digits and rejects repeated sequences", () => {
    expect(isValidCpf("52998224725")).toBe(true);
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("01234567899")).toBe(false);
    expect(isValidCpf("11111111111")).toBe(false);
    expect(isValidCpf("00000000000")).toBe(false);
  });

  it("formats and masks CPF for LGPD compliance", () => {
    expect(formatCpf("52998224725")).toBe("529.982.247-25");
    expect(maskCpf("52998224725")).toBe("***.982.247-**");
  });
});
