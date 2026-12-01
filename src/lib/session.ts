import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "sigcert_admin_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 horas

export type AdminRole = "ADMIN" | "SUPERADMIN";

export interface AdminSessionPayload {
  sub: string;
  email: string;
  name: string;
  role: AdminRole;
}

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (process.env.NODE_ENV === "production") {
    if (!secret || secret.length < 32) {
      throw new Error(
        "AUTH_SECRET deve estar configurado com no mínimo 32 caracteres em produção.",
      );
    }
    return new TextEncoder().encode(secret);
  }
  return new TextEncoder().encode(
    secret && secret.length >= 32
      ? secret
      : "sigcert-fallback-dev-secret-change-in-production-2026",
  );
}

export async function signAdminToken(
  payload: AdminSessionPayload,
): Promise<string> {
  return new SignJWT({
    email: payload.email,
    name: payload.name,
    role: payload.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getSecretKey());
}

export async function verifyAdminToken(
  token: string,
): Promise<AdminSessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      (payload.role !== "ADMIN" && payload.role !== "SUPERADMIN")
    ) {
      return null;
    }
    return {
      sub: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role,
    };
  } catch {
    return null;
  }
}
