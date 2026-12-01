import { describe, expect, it } from "vitest";
import { consumeRateLimit, resetRateLimit } from "@/lib/rate-limit";
import {
  detectImageTypeFromMagicBytes,
  isAllowedTemplateImageKey,
  sanitizeSpreadsheetFormula,
} from "@/lib/security";
import { isValidUuid, sanitizeAdminRedirect } from "@/lib/utils";

describe("Security utilities", () => {
  it("validates image magic bytes and rejects spoofed files", () => {
    const png = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    expect(detectImageTypeFromMagicBytes(png)).toEqual({
      mime: "image/png",
      ext: "png",
    });

    const jpg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    expect(detectImageTypeFromMagicBytes(jpg)).toEqual({
      mime: "image/jpeg",
      ext: "jpg",
    });

    const webp = Buffer.concat([
      Buffer.from("RIFF", "ascii"),
      Buffer.from([0x00, 0x00, 0x00, 0x00]),
      Buffer.from("WEBP", "ascii"),
    ]);
    expect(detectImageTypeFromMagicBytes(webp)).toEqual({
      mime: "image/webp",
      ext: "webp",
    });

    const spoofedHtml = Buffer.from("<html><script>alert(1)</script></html>");
    expect(detectImageTypeFromMagicBytes(spoofedHtml)).toBeNull();
  });

  it("neutralizes Excel formula injection payloads", () => {
    expect(sanitizeSpreadsheetFormula("=CMD|' /C calc'!A0")).toBe(
      "'=CMD|' /C calc'!A0",
    );
    expect(sanitizeSpreadsheetFormula("+SUM(A1:A2)")).toBe("'+SUM(A1:A2)");
    expect(sanitizeSpreadsheetFormula("-1+1")).toBe("'-1+1");
    expect(sanitizeSpreadsheetFormula("@SUM(1,2)")).toBe("'@SUM(1,2)");
    expect(sanitizeSpreadsheetFormula("Maria Clara Oliveira")).toBe(
      "Maria Clara Oliveira",
    );
  });

  it("enforces sliding-window rate limits", () => {
    const key = `test-rl-${Date.now()}`;
    expect(consumeRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(consumeRateLimit(key, 2, 60_000).allowed).toBe(true);
    const blocked = consumeRateLimit(key, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    resetRateLimit(key);
  });

  it("validates UUIDs and blocks Open Redirects on admin login", () => {
    expect(isValidUuid("5470d6c0-25d0-4ffb-8e51-3ccf94998fee")).toBe(true);
    expect(isValidUuid("not-a-uuid")).toBe(false);

    expect(sanitizeAdminRedirect("/admin/modulos")).toBe("/admin/modulos");
    expect(sanitizeAdminRedirect("//evil.com")).toBe("/admin/dashboard");
    expect(sanitizeAdminRedirect("https://evil.com/admin")).toBe(
      "/admin/dashboard",
    );
    expect(sanitizeAdminRedirect("/admin/../secret")).toBe("/admin/dashboard");
    expect(sanitizeAdminRedirect("/admin\\evil")).toBe("/admin/dashboard");
  });

  it("isolates template image keys to their own moduleId", () => {
    const modA = "5470d6c0-25d0-4ffb-8e51-3ccf94998fee";
    const modB = "11111111-1111-4111-8111-111111111111";

    expect(
      isAllowedTemplateImageKey(modA, `templates/${modA}/front-123.png`),
    ).toBe(true);
    expect(
      isAllowedTemplateImageKey(modA, `templates/${modB}/front-123.png`),
    ).toBe(false);
    expect(
      isAllowedTemplateImageKey(modA, "certificates/secret/cert.pdf"),
    ).toBe(false);
    expect(isAllowedTemplateImageKey(modA, "")).toBe(true);
  });
});
