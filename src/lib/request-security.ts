const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export interface SameOriginRequestInput {
  method: string;
  headers: Headers;
  url: string;
  nextUrl?: { origin: string };
}

function collectAllowedOrigins(request: SameOriginRequestInput): Set<string> {
  const allowed = new Set<string>();

  if (request.nextUrl?.origin) {
    allowed.add(request.nextUrl.origin);
  }
  try {
    allowed.add(new URL(request.url).origin);
  } catch {
    // ignora URL inválida
  }

  const host = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .split(",")[0]
    .trim();

  if (host && /^[a-zA-Z0-9.:-]+$/.test(host)) {
    const proto = (request.headers.get("x-forwarded-proto") || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    if (proto === "http" || proto === "https") {
      allowed.add(`${proto}://${host}`);
    } else {
      allowed.add(`http://${host}`);
      allowed.add(`https://${host}`);
    }
  }

  const appUrl = (process.env.APP_URL || "").trim();
  if (appUrl) {
    try {
      allowed.add(new URL(appUrl).origin);
    } catch {
      // ignora APP_URL malformada
    }
  }

  return allowed;
}

/**
 * Defesa em profundidade contra CSRF em métodos mutáveis: verifica Sec-Fetch-Site, Origin e Referer.
 */
export function verifySameOriginRequest(request: SameOriginRequestInput): {
  ok: boolean;
  reason?: string;
} {
  if (SAFE_METHODS.has(request.method.toUpperCase())) {
    return { ok: true };
  }

  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    return { ok: false, reason: "Requisição cross-site bloqueada." };
  }

  const allowedOrigins = collectAllowedOrigins(request);
  const originHeader = request.headers.get("origin")?.trim();

  if (originHeader) {
    if (originHeader === "null" || !allowedOrigins.has(originHeader)) {
      return { ok: false, reason: "Origem não autorizada (CSRF)." };
    }
    return { ok: true };
  }

  const refererHeader = request.headers.get("referer")?.trim();
  if (refererHeader) {
    try {
      const refOrigin = new URL(refererHeader).origin;
      if (!allowedOrigins.has(refOrigin)) {
        return { ok: false, reason: "Referer externo bloqueado (CSRF)." };
      }
      return { ok: true };
    } catch {
      return { ok: false, reason: "Cabeçalho Referer inválido." };
    }
  }

  return { ok: true };
}
