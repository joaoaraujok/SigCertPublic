import { describe, expect, it } from "vitest";
import { signAdminToken, verifyAdminToken } from "@/lib/session";

describe("Admin RBAC session JWT", () => {
  it("signs and verifies ADMIN and SUPERADMIN tokens preserving role", async () => {
    const adminToken = await signAdminToken({
      sub: "user-1",
      email: "admin@sigcert.local",
      name: "Operador",
      role: "ADMIN",
    });
    const verifiedAdmin = await verifyAdminToken(adminToken);
    expect(verifiedAdmin).toEqual({
      sub: "user-1",
      email: "admin@sigcert.local",
      name: "Operador",
      role: "ADMIN",
    });

    const superToken = await signAdminToken({
      sub: "user-2",
      email: "super@sigcert.local",
      name: "Superadmin",
      role: "SUPERADMIN",
    });
    const verifiedSuper = await verifyAdminToken(superToken);
    expect(verifiedSuper).toEqual({
      sub: "user-2",
      email: "super@sigcert.local",
      name: "Superadmin",
      role: "SUPERADMIN",
    });
  });

  it("rejects tampered or malformed tokens", async () => {
    expect(await verifyAdminToken("invalid.token.value")).toBeNull();
  });
});
