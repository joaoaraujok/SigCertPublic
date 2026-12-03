import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAdminAudit } from "@/lib/audit";
import {
  DUMMY_BCRYPT_HASH,
  setAdminSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  getClientIpFromHeaders,
  recordFailedAttempt,
  resetRateLimit,
} from "@/lib/rate-limit";

const LoginSchema = z.object({
  email: z.string().trim().email("E-mail inválido").max(255),
  password: z.string().min(1, "Informe a senha").max(128),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Corpo da requisição JSON inválido." },
        { status: 400 },
      );
    }

    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dados inválidos." },
        { status: 400 },
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const ip = getClientIpFromHeaders(request.headers);

    const ipEmailKey = `login:ip-email:${ip}:${email}`;
    const emailOnlyKey = `login:email:${email}`;
    const ipOnlyKey = `login:ip:${ip}`;

    const limits = [
      checkRateLimit(ipEmailKey, 5, 15 * 60 * 1000),
      checkRateLimit(emailOnlyKey, 10, 15 * 60 * 1000),
      checkRateLimit(ipOnlyKey, 20, 15 * 60 * 1000),
    ];
    const blocked = limits.find((l) => !l.allowed);
    if (blocked) {
      return NextResponse.json(
        {
          error: `Muitas tentativas de login. Aguarde ${Math.ceil(blocked.retryAfterSeconds / 60)} minutos e tente novamente.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(blocked.retryAfterSeconds) },
        },
      );
    }

    const admin = await prisma.adminUser.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        passwordHash: true,
        tokenVersion: true,
      },
    });

    // Equalização de timing: executa bcrypt.compare mesmo quando usuário não existe
    const passwordMatches = await verifyPassword(
      parsed.data.password,
      admin?.passwordHash ?? DUMMY_BCRYPT_HASH,
    );

    if (!admin || !passwordMatches) {
      recordFailedAttempt(ipEmailKey, 15 * 60 * 1000);
      recordFailedAttempt(emailOnlyKey, 15 * 60 * 1000);
      recordFailedAttempt(ipOnlyKey, 15 * 60 * 1000);

      await recordAdminAudit({
        actorId: admin?.id ?? null,
        actorEmail: email,
        action: "AUTH_LOGIN_FAILED",
        targetType: "AdminUser",
        targetId: admin?.id,
        headers: request.headers,
        metadata: { userFound: Boolean(admin) },
      });

      return NextResponse.json(
        { error: "E-mail ou senha incorretos." },
        { status: 401 },
      );
    }

    resetRateLimit(ipEmailKey);
    resetRateLimit(emailOnlyKey);

    const response = NextResponse.json({
      user: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
      },
    });

    await setAdminSessionCookie(response, {
      sub: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
      tv: admin.tokenVersion,
    });

    await recordAdminAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: "AUTH_LOGIN_SUCCESS",
      targetType: "AdminUser",
      targetId: admin.id,
      headers: request.headers,
    });

    return response;
  } catch (err) {
    console.error("Erro no login:", err);
    return NextResponse.json(
      { error: "Erro ao processar login." },
      { status: 500 },
    );
  }
}
