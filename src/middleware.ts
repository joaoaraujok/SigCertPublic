import { NextResponse, type NextRequest } from "next/server";
import { verifySameOriginRequest } from "@/lib/request-security";
import { SESSION_COOKIE_NAME, verifyAdminToken } from "@/lib/session";

const SUPERADMIN_PAGE_PREFIXES = ["/admin/relatorio", "/admin/administradores"];
const SUPERADMIN_API_PREFIXES = [
  "/api/admin/stats",
  "/api/admin/reports",
  "/api/admin/users",
];

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function withNoStoreHeaders(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("Pragma", "no-cache");
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isAdminPage = pathname.startsWith("/admin");
  const isAdminApi = pathname.startsWith("/api/admin");

  if (!isAdminPage && !isAdminApi) {
    return NextResponse.next();
  }

  // Proteção CSRF (Same-Origin / Sec-Fetch-Site) em todas as mutações de /api/admin/*
  if (isAdminApi) {
    const csrfCheck = verifySameOriginRequest(request);
    if (!csrfCheck.ok) {
      return withNoStoreHeaders(
        NextResponse.json(
          { error: csrfCheck.reason || "Requisição cross-site não permitida." },
          { status: 403 },
        ),
      );
    }
  }

  // Rotas públicas de autenticação
  if (
    pathname === "/admin/login" ||
    pathname === "/api/admin/auth/login" ||
    pathname === "/api/admin/auth/logout"
  ) {
    return withNoStoreHeaders(NextResponse.next());
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifyAdminToken(token) : null;

  if (!session) {
    if (isAdminApi) {
      return withNoStoreHeaders(
        NextResponse.json(
          { error: "Não autorizado. Faça login para continuar." },
          { status: 401 },
        ),
      );
    }

    const loginUrl = new URL("/admin/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return withNoStoreHeaders(NextResponse.redirect(loginUrl));
  }

  if (
    isAdminApi &&
    matchesPrefix(pathname, SUPERADMIN_API_PREFIXES) &&
    session.role !== "SUPERADMIN"
  ) {
    return withNoStoreHeaders(
      NextResponse.json(
        { error: "Acesso restrito ao Superadministrador." },
        { status: 403 },
      ),
    );
  }

  if (
    isAdminPage &&
    matchesPrefix(pathname, SUPERADMIN_PAGE_PREFIXES) &&
    session.role !== "SUPERADMIN"
  ) {
    const dashboardUrl = new URL("/admin/dashboard", request.url);
    dashboardUrl.searchParams.set("forbidden", "1");
    return withNoStoreHeaders(NextResponse.redirect(dashboardUrl));
  }

  return withNoStoreHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};
