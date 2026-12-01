import { NextResponse } from "next/server";
import { getCurrentAdminFromDb } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentAdminFromDb();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  return NextResponse.json({ user });
}
