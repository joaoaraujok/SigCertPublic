import { afterEach, describe, expect, it, vi } from "vitest";
import { sanitizeAuditMetadata } from "@/lib/audit";
import { checkRateLimit, getClientIpFromHeaders, recordFailedAttempt, resetRateLimit } from "@/lib/rate-limit";
import { verifySameOriginRequest } from "@/lib/request-security";
import {
  detectSpreadsheetContentSafety,
  isSafeImageDataUri,
  sanitizeHexColor,
  sanitizeSpreadsheetFormula,
  validateStrongPassword,
} from "@/lib/security";
import { getSecretKey } from "@/lib/session";

describe("Security Hardening Suite", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("enforces strong password policy", () => {
    expect(validateStrongPassword("short").valid).toBe(false);
    expect(validateStrongPassword("onlylowercase1!").valid).toBe(false);
    expect(validateStrongPassword("ONLYUPPERCASE1!").valid).toBe(false);
    expect(validateStrongPassword("NoNumbersHere!!").valid).toBe(false);
    expect(validateStrongPassword("NoSpecialChar123").valid).toBe(false);
    expect(validateStrongPassword("Admin@123456").valid).toBe(false);
    expect(validateStrongPassword("F0rt3$SigCert#2026").valid).toBe(true);
  });

  it("blocks cross-site CSRF requests while allowing safe/same-origin requests", () => {
    const getReq = {
      method: "GET",
      url: "https://sigcert.gov.br/api/admin/modules",
      headers: new Headers({ origin: "https://evil.example" }),
    };
    expect(verifySameOriginRequest(getReq).ok).toBe(true);

    const crossSiteFetch = {
      method: "POST",
      url: "https://sigcert.gov.br/api/admin/modules",
      headers: new Headers({ "sec-fetch-site": "cross-site" }),
    };
    expect(verifySameOriginRequest(crossSiteFetch).ok).toBe(false);

    const badOrigin = {
      method: "DELETE",
      url: "https://sigcert.gov.br/api/admin/modules",
      headers: new Headers({
        host: "sigcert.gov.br",
        origin: "https://evil.example",
      }),
    };
    expect(verifySameOriginRequest(badOrigin).ok).toBe(false);

    const badReferer = {
      method: "POST",
      url: "https://sigcert.gov.br/api/admin/modules",
      headers: new Headers({
        host: "sigcert.gov.br",
        referer: "https://evil.example/attack.html",
      }),
    };
    expect(verifySameOriginRequest(badReferer).ok).toBe(false);

    const sameOrigin = {
      method: "POST",
      url: "https://sigcert.gov.br/api/admin/modules",
      headers: new Headers({
        host: "sigcert.gov.br",
        origin: "https://sigcert.gov.br",
        "sec-fetch-site": "same-origin",
      }),
    };
    expect(verifySameOriginRequest(sameOrigin).ok).toBe(true);
  });

  it("neutralizes leading-whitespace formula injection payloads", () => {
    expect(sanitizeSpreadsheetFormula(" =1+1")).toBe("' =1+1");
    expect(sanitizeSpreadsheetFormula("\n=CMD")).toBe("'\n=CMD");
    expect(sanitizeSpreadsheetFormula("\t@SUM(A1)")).toBe("'\t@SUM(A1)");
    expect(sanitizeSpreadsheetFormula("José da Silva")).toBe("José da Silva");
  });

  it("validates spreadsheet file magic bytes and rejects binary CSVs", () => {
    const fakeXlsx = Buffer.from("<html><script>alert(1)</script></html>");
    expect(detectSpreadsheetContentSafety(fakeXlsx, "xlsx").valid).toBe(false);

    const validZipHeader = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    expect(detectSpreadsheetContentSafety(validZipHeader, "xlsx").valid).toBe(true);

    const binaryCsv = Buffer.from([0x41, 0x42, 0x00, 0x43]);
    expect(detectSpreadsheetContentSafety(binaryCsv, "csv").valid).toBe(false);

    const normalCsv = Buffer.from("Nome completo;CPF\nAna Maria;12345678909");
    expect(detectSpreadsheetContentSafety(normalCsv, "csv").valid).toBe(true);
  });

  it("sanitizes hex colors and data URIs for PDF HTML rendering", () => {
    expect(sanitizeHexColor("#4880FF", "#111827")).toBe("#4880FF");
    expect(sanitizeHexColor("red;}</style><script>alert(1)</script>", "#111827")).toBe("#111827");

    expect(isSafeImageDataUri("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
    expect(isSafeImageDataUri("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isSafeImageDataUri('"><script>alert(1)</script>')).toBe(false);
  });

  it("ignores X-Forwarded-For spoofing when TRUST_PROXY is not enabled", () => {
    vi.stubEnv("TRUST_PROXY", "false");
    const h = new Headers({ "x-forwarded-for": "1.2.3.4" });
    expect(getClientIpFromHeaders(h)).toBe("direct-client");

    vi.stubEnv("TRUST_PROXY", "true");
    expect(getClientIpFromHeaders(h)).toBe("1.2.3.4");
  });

  it("redacts secrets and masks CPFs inside audit metadata", () => {
    const clean = sanitizeAuditMetadata({
      password: "SuperSecretPassword!",
      nested: { token: "jwt-123", apiKey: "key-abc" },
      cpf: "12345678901",
      moduleCode: "MOD-2026-001",
    }) as Record<string, unknown>;

    expect(clean.password).toBe("[REDACTED]");
    expect((clean.nested as Record<string, unknown>).token).toBe("[REDACTED]");
    expect((clean.nested as Record<string, unknown>).apiKey).toBe("[REDACTED]");
    expect(clean.cpf).toContain("**");
    expect(clean.moduleCode).toBe("MOD-2026-001");
  });

  it("rejects default or short AUTH_SECRET when NODE_ENV is production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_SECRET", "sigcert-dev-secret-change-in-production-min-32-chars");
    expect(() => getSecretKey()).toThrow();

    vi.stubEnv("AUTH_SECRET", "short-secret");
    expect(() => getSecretKey()).toThrow();

    vi.stubEnv("AUTH_SECRET", "9f4b2a7d1e8c50a63b9f12e47c8a6d0e3b5a7c9e1f2d4b6a");
    expect(getSecretKey().byteLength).toBeGreaterThanOrEqual(32);
  });

  it("tracks failed login attempts separately until reset", () => {
    const key = `login-test-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    recordFailedAttempt(key, 60_000);
    recordFailedAttempt(key, 60_000);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(false);
    resetRateLimit(key);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
  });
});
