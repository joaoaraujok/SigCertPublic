import { NextResponse, type NextRequest } from "next/server";
import { recordAdminAudit } from "@/lib/audit";
import {
  clearAdminSessionCookie,
  getAdminSession,
  invalidateAdminSessions,
} from "@/lib/auth";

export async function POST(request: NextRequest) {
  const session = await getAdminSession();
  if (session) {
    await invalidateAdminSessions(session.sub).catch(() => {});
    await recordAdminAudit({
      actorId: session.sub,
      actorEmail: session.email,
      action: "AUTH_LOGOUT",
      targetType: "AdminUser",
      targetId: session.sub,
      headers: request.headers,
    });
  }

  const response = NextResponse.json({ ok: true });
  clearAdminSessionCookie(response);
  return response;
}
