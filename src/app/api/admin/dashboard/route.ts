import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getDashboardData } from "@/lib/dashboard-data";

export async function GET() {
  try {
    const auth = await requireAdminApi();
    if (auth.errorResponse) return auth.errorResponse;

    const payload = await getDashboardData();
    return NextResponse.json(payload);
  } catch (err) {
    console.error("Erro ao carregar dashboard:", err);
    return NextResponse.json(
      { error: "Erro ao carregar dados do dashboard." },
      { status: 500 },
    );
  }
}
