import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { setAdminSessionCookie, verifyPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  recordFailedAttempt,
  resetRateLimit,
} from "@/lib/rate-limit";

const LoginSchema = z.object({
  email: z.string().email("E-mail inválido"),
  password: z.string().min(1, "Informe a senha"),
});

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dados inválidos." },
        { status: 400 },
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const ip = getClientIp(request);
    const rateKey = `login:${ip}:${email}`;

    const limit = checkRateLimit(rateKey, 5, 15 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Muitas tentativas de login. Aguarde ${Math.ceil(limit.retryAfterSeconds / 60)} minutos e tente novamente.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        },
      );
    }

    const admin = await prisma.adminUser.findUnique({
      where: { email },
    });

    if (!admin || !(await verifyPassword(parsed.data.password, admin.passwordHash))) {
      recordFailedAttempt(rateKey, 15 * 60 * 1000);
      return NextResponse.json(
        { error: "E-mail ou senha incorretos." },
        { status: 401 },
      );
    }

    resetRateLimit(rateKey);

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
