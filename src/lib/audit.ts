import type { Prisma } from "@prisma/client";
import { maskCpf } from "@/lib/cpf";
import { prisma } from "@/lib/prisma";
import { getClientIpFromHeaders } from "@/lib/rate-limit";

const SENSITIVE_KEY_PATTERN =
  /(password|secret|token|authorization|cookie|hash|key)/i;

/**
 * Remove ou mascara campos sensíveis antes de persistir metadados em trilhas de auditoria.
 */
export function sanitizeAuditMetadata(input: unknown, depth = 0): unknown {
  if (depth > 4) return "[TRUNCATED]";
  if (input === null || input === undefined) return input;
  if (typeof input === "string") {
    return input.length > 500 ? `${input.slice(0, 500)}…` : input;
  }
  if (typeof input === "number" || typeof input === "boolean") {
    return input;
  }
  if (Array.isArray(input)) {
    return input.slice(0, 50).map((item) => sanitizeAuditMetadata(item, depth + 1));
  }
  if (typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = "[REDACTED]";
      } else if (/cpf/i.test(k) && typeof v === "string") {
        out[k] = maskCpf(v);
      } else {
        out[k] = sanitizeAuditMetadata(v, depth + 1);
      }
    }
    return out;
  }
  return String(input);
}

export interface RecordAdminAuditInput {
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  headers?: Headers;
  metadata?: Record<string, unknown>;
}

/**
 * Registra trilha imutável de auditoria administrativa sem vazar credenciais/segredos e sem quebrar a operação em falhas transitórias.
 */
export async function recordAdminAudit(
  input: RecordAdminAuditInput,
): Promise<void> {
  try {
    const ipAddress = input.headers
      ? getClientIpFromHeaders(input.headers)
      : null;
    const rawUa = input.headers?.get("user-agent") || null;
    const userAgent = rawUa ? rawUa.slice(0, 255) : null;
    const safeMetadata = input.metadata
      ? (sanitizeAuditMetadata(input.metadata) as Prisma.InputJsonValue)
      : undefined;

    await prisma.adminAuditLog.create({
      data: {
        actorId: input.actorId ?? null,
        actorEmail: input.actorEmail ?? null,
        action: input.action,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        ipAddress,
        userAgent,
        metadata: safeMetadata,
      },
    });
  } catch (err) {
    console.warn("[SigCert Audit] Falha ao registrar log de auditoria:", err);
  }
}
