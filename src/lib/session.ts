import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "sigcert_admin_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 horas
export const JWT_ISSUER = "sigcert";
export const JWT_AUDIENCE = "sigcert-admin";

const KNOWN_WEAK_SECRETS = new Set([
  "sigcert-dev-secret-change-in-production-min-32-chars",
  "sigcert-fallback-dev-secret-change-in-production-2026",
  "change-me-in-production",
  "secret",
]);

export type AdminRole = "ADMIN" | "SUPERADMIN";

export interface AdminSessionPayload {
  sub: string;
  email: string;
  name: string;
  role: AdminRole;
  tv: number;
}

export function getSecretKey(): Uint8Array {
  const secret = (process.env.AUTH_SECRET || "").trim();
  if (process.env.NODE_ENV === "production") {
    if (!secret || secret.length < 32 || KNOWN_WEAK_SECRETS.has(secret)) {
      throw new Error(
        "AUTH_SECRET inválido para produção. Configure uma chave aleatória forte com no mínimo 32 caracteres diferente dos exemplos padrão.",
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
  const tokenVersion =
    typeof payload.tv === "number" &&
    Number.isInteger(payload.tv) &&
    payload.tv >= 1
      ? payload.tv
      : 1;

  return new SignJWT({
    email: payload.email,
    name: payload.name,
    role: payload.role,
    tv: tokenVersion,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getSecretKey());
}

export async function verifyAdminToken(
  token: string,
): Promise<AdminSessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    if (
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      (payload.role !== "ADMIN" && payload.role !== "SUPERADMIN") ||
      typeof payload.tv !== "number" ||
      !Number.isInteger(payload.tv) ||
      payload.tv < 1
    ) {
      return null;
    }
    return {
      sub: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      tv: payload.tv,
    };
  } catch {
    return null;
  }
}
