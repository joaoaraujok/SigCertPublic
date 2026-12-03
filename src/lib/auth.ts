import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  signAdminToken,
  verifyAdminToken,
  type AdminRole,
  type AdminSessionPayload,
} from "@/lib/session";

export interface AuthenticatedAdmin {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
}

// Hash bcrypt cost 12 válido usado apenas para equalização de tempo quando usuário não existe
export const DUMMY_BCRYPT_HASH =
  "$2b$12$JBGuVt9Dl4yOsOM47kf.MuQV7Qta9QPtsiuewUuZhNB8wAqLaL1km";

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

/**
 * Busca a sessão e confirma no banco se o usuário existe, qual é sua role atual
 * e se a versão do token (tv) não foi revogada.
 */
export async function getCurrentAdminFromDb(): Promise<AuthenticatedAdmin | null> {
  const session = await getAdminSession();
  if (!session) return null;

  const user = await prisma.adminUser.findUnique({
    where: { id: session.sub },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      tokenVersion: true,
    },
  });

  if (!user || user.tokenVersion !== session.tv) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

/**
 * Incrementa tokenVersion no banco, invalidando imediatamente todos os JWTs anteriores desse administrador.
 */
export async function invalidateAdminSessions(adminId: string): Promise<void> {
  await prisma.adminUser.updateMany({
    where: { id: adminId },
    data: { tokenVersion: { increment: 1 } },
  });
}

export async function requireAdminApi(): Promise<
  | { admin: AuthenticatedAdmin; errorResponse?: never }
  | { admin?: never; errorResponse: NextResponse }
> {
  const admin = await getCurrentAdminFromDb();
  if (!admin) {
    return {
      errorResponse: NextResponse.json(
        { error: "Não autorizado. Faça login para continuar." },
        { status: 401 },
      ),
    };
  }
  return { admin };
}

export async function requireSuperAdminApi(): Promise<
  | { admin: AuthenticatedAdmin; errorResponse?: never }
  | { admin?: never; errorResponse: NextResponse }
> {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth;

  if (auth.admin.role !== "SUPERADMIN") {
    return {
      errorResponse: NextResponse.json(
        {
          error:
            "Acesso negado. Esta operação é exclusiva do Superadministrador.",
        },
        { status: 403 },
      ),
    };
  }

  return { admin: auth.admin };
}

export async function setAdminSessionCookie(
  response: NextResponse,
  payload: AdminSessionPayload,
): Promise<void> {
  const token = await signAdminToken(payload);
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearAdminSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
