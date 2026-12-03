import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { recordAdminAudit } from "@/lib/audit";
import { requireSuperAdminApi } from "@/lib/auth";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getDetailedReportData, type ReportPeriodKey } from "@/lib/report-data";
import { sanitizeSpreadsheetFormula } from "@/lib/security";
import { formatDateTimePtBr, isValidUuid } from "@/lib/utils";

export async function GET(request: NextRequest) {
  try {
    const guard = await requireSuperAdminApi();
    if (guard.errorResponse) return guard.errorResponse;

    const rl = consumeRateLimit(`report-export:${guard.admin.id}`, 15, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas exportações em sequência. Aguarde instantes." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        },
      );
    }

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

    const data = await getDetailedReportData(period, moduleId);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "SigCert";
    workbook.created = new Date();

    // Aba 1: Resumo Geral
    const summarySheet = workbook.addWorksheet("Resumo Geral");
    summarySheet.columns = [
      { header: "Indicador", key: "label", width: 42 },
      { header: "Valor", key: "value", width: 24 },
    ];
    summarySheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    summarySheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0F2D5C" },
    };

    const summaryRows = [
      ["Período do Relatório", period === "week" ? "Esta Semana" : period === "month" ? "Este Mês" : "Total Geral"],
      ["Módulos Cadastrados", data.overview.modulesCount],
      ["Participantes Únicos", data.overview.totalUniqueParticipants],
      ["Participantes com E-mail", data.overview.participantsWithEmail],
      ["Cobertura de E-mail (%)", `${data.overview.emailCoveragePercent}%`],
      ["Total de Matrículas", data.overview.totalEnrollments],
      ["Certificados Emitidos", data.overview.generatedCount],
      ["Certificados Revogados", data.overview.revokedCount],
      ["Certificados Pendentes", data.overview.pendingCount],
      ["Consultas Públicas (Período)", data.searches.filteredTotal],
      ["Consultas por CPF (Período)", data.searches.byCpf],
      ["Consultas por E-mail (Período)", data.searches.byEmail],
      ["Validações Válidas (Período)", data.validations.validCount],
      ["Validações Inválidas/Revogadas (Período)", data.validations.invalidCount],
      ["Downloads de PDF (Período)", data.downloads.filteredTotal],
    ];
    for (const [label, value] of summaryRows) {
      summarySheet.addRow({ label, value });
    }

    // Aba 2: Por Módulo
    const moduleSheet = workbook.addWorksheet("Por Módulo");
    moduleSheet.columns = [
      { header: "Código", key: "code", width: 16 },
      { header: "Módulo", key: "name", width: 40 },
      { header: "Período", key: "periodLabel", width: 28 },
      { header: "Carga (h)", key: "workloadHours", width: 12 },
      { header: "Inscritos", key: "participantsCount", width: 12 },
      { header: "Emitidos", key: "generatedCount", width: 12 },
      { header: "Revogados", key: "revokedCount", width: 12 },
      { header: "Pendentes", key: "pendingCount", width: 12 },
      { header: "Downloads", key: "downloadsCount", width: 12 },
      { header: "Taxa Retirada (%)", key: "withdrawalRate", width: 18 },
    ];
    moduleSheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    moduleSheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0F2D5C" },
    };
    for (const m of data.moduleBreakdown) {
      moduleSheet.addRow({
        ...m,
        code: sanitizeSpreadsheetFormula(m.code),
        name: sanitizeSpreadsheetFormula(m.name),
        periodLabel: sanitizeSpreadsheetFormula(m.periodLabel),
      });
    }

    // Aba 3: Eventos Recentes
    const eventsSheet = workbook.addWorksheet("Eventos Recentes");
    eventsSheet.columns = [
      { header: "Data/Hora", key: "createdAt", width: 20 },
      { header: "Tipo de Evento", key: "eventType", width: 24 },
      { header: "Módulo", key: "moduleCode", width: 16 },
      { header: "Código Certificado", key: "validationCode", width: 24 },
      { header: "Detalhes", key: "metadata", width: 38 },
    ];
    eventsSheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    eventsSheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0F2D5C" },
    };
    for (const ev of data.recentEvents) {
      eventsSheet.addRow({
        createdAt: formatDateTimePtBr(ev.createdAt),
        eventType: ev.eventType,
        moduleCode: sanitizeSpreadsheetFormula(ev.moduleCode ?? "—"),
        validationCode: sanitizeSpreadsheetFormula(ev.validationCode ?? "—"),
        metadata: sanitizeSpreadsheetFormula(
          ev.metadata ? JSON.stringify(ev.metadata) : "—",
        ),
      });
    }

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

    await recordAdminAudit({
      actorId: guard.admin.id,
      actorEmail: guard.admin.email,
      action: "REPORT_EXPORTED",
      targetType: "Report",
      targetId: moduleId ?? "all",
      headers: request.headers,
      metadata: { period, moduleId },
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="sigcert-relatorio-${period}.xlsx"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  } catch (err) {
    console.error("Erro ao exportar relatório:", err);
    return NextResponse.json(
      { error: "Erro ao exportar relatório." },
      { status: 500 },
    );
  }
}
