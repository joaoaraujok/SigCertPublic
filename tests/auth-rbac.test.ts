import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { getSecretKey, signAdminToken, verifyAdminToken } from "@/lib/session";

describe("Admin RBAC session JWT", () => {
  it("signs and verifies ADMIN and SUPERADMIN tokens preserving role and tokenVersion", async () => {
    const adminToken = await signAdminToken({
      sub: "user-1",
      email: "admin@sigcert.local",
      name: "Operador",
      role: "ADMIN",
      tv: 2,
    });
    const verifiedAdmin = await verifyAdminToken(adminToken);
    expect(verifiedAdmin).toEqual({
      sub: "user-1",
      email: "admin@sigcert.local",
      name: "Operador",
      role: "ADMIN",
      tv: 2,
    });

    const superToken = await signAdminToken({
      sub: "user-2",
      email: "super@sigcert.local",
      name: "Superadmin",
      role: "SUPERADMIN",
      tv: 5,
    });
    const verifiedSuper = await verifyAdminToken(superToken);
    expect(verifiedSuper).toEqual({
      sub: "user-2",
      email: "super@sigcert.local",
      name: "Superadmin",
      role: "SUPERADMIN",
      tv: 5,
    });
  });

  it("rejects tampered, malformed, or wrong issuer/audience/tv tokens", async () => {
    expect(await verifyAdminToken("invalid.token.value")).toBeNull();

    const wrongIssuer = await new SignJWT({
      email: "a@b.com",
      name: "Test",
      role: "SUPERADMIN",
      tv: 1,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("other-app")
      .setAudience("sigcert-admin")
      .setSubject("user-1")
      .setExpirationTime("1h")
      .sign(getSecretKey());

    expect(await verifyAdminToken(wrongIssuer)).toBeNull();

    const missingTv = await new SignJWT({
      email: "a@b.com",
      name: "Test",
      role: "SUPERADMIN",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("sigcert")
      .setAudience("sigcert-admin")
      .setSubject("user-1")
      .setExpirationTime("1h")
      .sign(getSecretKey());

    expect(await verifyAdminToken(missingTv)).toBeNull();
  });
});
