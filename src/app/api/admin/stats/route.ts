import { NextResponse, type NextRequest } from "next/server";
import { requireSuperAdminApi } from "@/lib/auth";
import { getDetailedReportData, type ReportPeriodKey } from "@/lib/report-data";
import { isValidUuid } from "@/lib/utils";

export async function GET(request: NextRequest) {
  try {
    const guard = await requireSuperAdminApi();
    if (guard.errorResponse) return guard.errorResponse;

    const rawPeriod = (request.nextUrl.searchParams.get("period") || "all")
      .trim()
      .toLowerCase();
    const period: ReportPeriodKey =
      rawPeriod === "week" || rawPeriod === "month" ? rawPeriod : "all";
    const rawModuleId = (request.nextUrl.searchParams.get("moduleId") || "").trim();
    if (rawModuleId && !isValidUuid(rawModuleId)) {
      return NextResponse.json(
        { error: "Identificador de módulo inválido." },
        { status: 400 },
      );
    }
    const moduleId = rawModuleId || null;

    const report = await getDetailedReportData(period, moduleId);
    return NextResponse.json(report);
  } catch (err) {
    console.error("Erro ao gerar relatório detalhado:", err);
    return NextResponse.json(
      { error: "Erro ao calcular relatório detalhado." },
      { status: 500 },
    );
  }
}
