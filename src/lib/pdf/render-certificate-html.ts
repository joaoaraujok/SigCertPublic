import QRCode from "qrcode";
import { getFontCssFamily } from "@/lib/fonts-catalog";
import { isSafeVirtualAssetUrl } from "@/lib/pdf/playwright-pool";
import { isSafeImageDataUri, sanitizeHexColor } from "@/lib/security";
import { groupSyllabusItems, type SyllabusItemInput } from "@/lib/syllabus";
import {
  interpolateCertificationText,
  type LayoutConfig,
  type TextBoxConfig,
} from "@/lib/template-layout";

export interface CertificateRenderInput {
  courseName: string;
  periodLabel: string;
  workloadHours: number;
  participantName: string;
  participantCpfFormatted: string;
  validationCode: string;
  validationUrl: string;
  frontImageSrc?: string | null;
  backImageSrc?: string | null;
  frontImageDataUri?: string | null;
  backImageDataUri?: string | null;
  layoutConfig: LayoutConfig;
  syllabusItems: SyllabusItemInput[];
  fontFaceCss: string;
}

function resolveSafeCertificateImageSrc(
  src?: string | null,
  dataUri?: string | null,
): string | null {
  const candidate = src ?? dataUri;
  if (!candidate) return null;
  if (isSafeVirtualAssetUrl(candidate) || isSafeImageDataUri(candidate)) {
    return candidate;
  }
  return null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function boxPositionStyle(box: {
  x: number;
  y: number;
  width: number;
  height: number;
}): string {
  return `left:${box.x}%;top:${box.y}%;width:${box.width}%;height:${box.height}%;`;
}

function textStyle(box: TextBoxConfig): string {
  const justifyContent =
    box.align === "left"
      ? "flex-start"
      : box.align === "right"
        ? "flex-end"
        : "center";
  const safeColor = sanitizeHexColor(box.color, "#111827");
  return [
    `font-family:${getFontCssFamily(box.fontFamily)}`,
    `color:${safeColor}`,
    `text-align:${box.align}`,
    `font-weight:${box.bold ? "700" : "400"}`,
    `text-transform:${box.uppercase ? "uppercase" : "none"}`,
    `justify-content:${justifyContent}`,
  ].join(";");
}

export async function renderCertificateHtml(
  input: CertificateRenderInput,
): Promise<string> {
  const { layoutConfig } = input;
  const { front, back } = layoutConfig;
  const tbl = back.syllabusTable;

  const colTypeWidth = tbl.colTypeWidth;
  const colHoursWidth = tbl.colHoursWidth;
  const colNameWidth = Number((100 - colTypeWidth - colHoursWidth).toFixed(2));

  const certificationBody = interpolateCertificationText(
    front.certificationText.templateText,
    {
      nome: input.participantName,
      cpf: input.participantCpfFormatted,
      curso: input.courseName,
      periodo: input.periodLabel,
      carga_horaria: input.workloadHours,
    },
  );

  const grouped = groupSyllabusItems(input.syllabusItems);

  let qrCodeSvg = "";
  if (back.validationCode.showQrCode) {
    qrCodeSvg = await QRCode.toString(input.validationUrl, {
      type: "svg",
      margin: 1,
      width: 140,
      color: {
        dark: "#111827",
        light: "#FFFFFF",
      },
    });
  }

  const syllabusRowsHtml =
    grouped.rows.length > 0
      ? grouped.rows
          .map((row) => {
            const typeCell = row.isFirstInGroup
              ? `<td rowspan="${row.rowSpan}" class="col-type">${escapeHtml(row.contentType)}</td>`
              : "";
            return `<tr>
              ${typeCell}
              <td class="col-name">${escapeHtml(row.contentName)}</td>
              <td class="col-hours">${row.hours} h</td>
            </tr>`;
          })
          .join("\n")
      : `<tr><td colspan="3" style="text-align:center;padding:8px;">Nenhum conteúdo programático cadastrado.</td></tr>`;

  const totalHoursDisplay =
    grouped.totalHours > 0 ? grouped.totalHours : input.workloadHours;

  const resolvedFrontSrc = resolveSafeCertificateImageSrc(
    input.frontImageSrc,
    input.frontImageDataUri,
  );
  const resolvedBackSrc = resolveSafeCertificateImageSrc(
    input.backImageSrc,
    input.backImageDataUri,
  );

  const frontBgHtml = resolvedFrontSrc
    ? `<img src="${resolvedFrontSrc}" class="bg-image" alt="Frente do certificado" />`
    : `<div class="bg-placeholder">Frente — Imagem base não configurada</div>`;

  const backBgHtml = resolvedBackSrc
    ? `<img src="${resolvedBackSrc}" class="bg-image" alt="Verso do certificado" />`
    : `<div class="bg-placeholder">Verso — Imagem base não configurada</div>`;

  const headerRowHeightCss =
    tbl.headerRowHeight > 0 ? `height:${tbl.headerRowHeight}px;` : "";
  const bodyRowHeightCss =
    tbl.bodyRowHeight > 0 ? `height:${tbl.bodyRowHeight}px;` : "";
  const footerRowHeightCss =
    tbl.footerRowHeight > 0 ? `height:${tbl.footerRowHeight}px;` : "";

  const borderColor = sanitizeHexColor(tbl.borderColor, "#111827");
  const headerBgColor = sanitizeHexColor(tbl.headerBgColor, "#1B4F9C");
  const headerTextColor = sanitizeHexColor(tbl.headerTextColor, "#FFFFFF");
  const textColor = sanitizeHexColor(tbl.textColor, "#111827");
  const bodyBgColor = sanitizeHexColor(tbl.bodyBgColor, "#FFFFFF");
  const footerBgColor = sanitizeHexColor(tbl.footerBgColor, "#F1F5F9");
  const footerTextColor = sanitizeHexColor(tbl.footerTextColor, "#111827");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Certificado - ${escapeHtml(input.participantName)}</title>
  <style>
    ${input.fontFaceCss}

    @page {
      size: 297mm 210mm;
      margin: 0;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      font-family: 'Inter', sans-serif;
    }

    .page {
      position: relative;
      width: 297mm;
      height: 210mm;
      overflow: hidden;
      page-break-after: always;
      background: #ffffff;
    }

    .page:last-child {
      page-break-after: auto;
    }

    .bg-image {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: fill;
      z-index: 0;
      pointer-events: none;
    }

    .bg-placeholder {
      position: absolute;
      inset: 0;
      border: 2px dashed #cbd5e1;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #64748b;
      font-size: 16px;
      z-index: 0;
    }

    .box {
      position: absolute;
      z-index: 2;
      overflow: hidden;
      display: flex;
      align-items: center;
      padding: 2px 6px;
    }

    .autofit-text {
      width: 100%;
      line-height: 1.24;
      word-break: break-word;
      overflow-wrap: break-word;
    }

    .syllabus-wrapper {
      position: absolute;
      z-index: 2;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }

    table.syllabus-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      background: ${bodyBgColor};
    }

    table.syllabus-table th,
    table.syllabus-table td {
      border: ${tbl.borderWidth}px solid ${borderColor};
      padding: ${tbl.cellPaddingY}px ${tbl.cellPaddingX}px;
      vertical-align: middle;
      line-height: 1.25;
      word-break: break-word;
    }

    table.syllabus-table thead tr {
      ${headerRowHeightCss}
    }

    table.syllabus-table thead th {
      background: ${headerBgColor};
      color: ${headerTextColor};
      font-family: ${getFontCssFamily(tbl.headerFontFamily)};
      font-size: ${tbl.headerFontSize}pt;
      font-weight: ${tbl.headerBold ? "700" : "400"};
      text-transform: ${tbl.headerUppercase ? "uppercase" : "none"};
      text-align: center;
      letter-spacing: 0.02em;
    }

    table.syllabus-table tbody {
      font-family: ${getFontCssFamily(tbl.bodyFontFamily)};
      color: ${textColor};
      background: ${bodyBgColor};
    }

    table.syllabus-table tbody tr {
      ${bodyRowHeightCss}
    }

    table.syllabus-table tbody td {
      color: ${textColor};
    }

    table.syllabus-table td.col-type {
      width: ${colTypeWidth}%;
      font-weight: ${tbl.typeColumnBold ? "700" : "400"};
      text-align: center;
      text-transform: ${tbl.typeColumnUppercase ? "uppercase" : "none"};
    }

    table.syllabus-table td.col-name {
      width: ${colNameWidth}%;
      text-align: left;
    }

    table.syllabus-table td.col-hours {
      width: ${colHoursWidth}%;
      text-align: center;
      font-weight: 600;
      white-space: nowrap;
    }

    table.syllabus-table tfoot tr {
      ${footerRowHeightCss}
    }

    table.syllabus-table tfoot td {
      font-family: ${getFontCssFamily(tbl.footerFontFamily)};
      font-size: ${tbl.footerFontSize}pt;
      font-weight: ${tbl.footerBold ? "700" : "400"};
      text-transform: ${tbl.footerUppercase ? "uppercase" : "none"};
      background: ${footerBgColor};
      color: ${footerTextColor};
    }

    .validation-box {
      position: absolute;
      z-index: 2;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 2px 6px;
      overflow: hidden;
    }

    .validation-qr {
      flex-shrink: 0;
      background: #ffffff;
      padding: 3px;
      border-radius: 3px;
      display: flex;
      align-items: center;
      justify-content: center;
      height: 88%;
      aspect-ratio: 1 / 1;
    }

    .validation-qr svg {
      width: 100%;
      height: 100%;
      display: block;
    }
  </style>
</head>
<body>
  <!-- PÁGINA 1: FRENTE -->
  <section class="page" id="page-front">
    ${frontBgHtml}

    <div
      class="box"
      style="${boxPositionStyle(front.courseName)}${textStyle(front.courseName)}"
      data-autofit="true"
      data-min-font="${front.courseName.fontSizeMin}"
      data-max-font="${front.courseName.fontSizeMax}"
    >
      <div class="autofit-text">${escapeHtml(input.courseName)}</div>
    </div>

    <div
      class="box"
      style="${boxPositionStyle(front.participantName)}${textStyle(front.participantName)}"
      data-autofit="true"
      data-min-font="${front.participantName.fontSizeMin}"
      data-max-font="${front.participantName.fontSizeMax}"
    >
      <div class="autofit-text">${escapeHtml(input.participantName)}</div>
    </div>

    <div
      class="box"
      style="${boxPositionStyle(front.certificationText)}${textStyle(front.certificationText)};align-items:flex-start;"
      data-autofit="true"
      data-min-font="${front.certificationText.fontSizeMin}"
      data-max-font="${front.certificationText.fontSizeMax}"
    >
      <div class="autofit-text">${escapeHtml(certificationBody)}</div>
    </div>
  </section>

  <!-- PÁGINA 2: VERSO -->
  <section class="page" id="page-back">
    ${backBgHtml}

    <div
      class="syllabus-wrapper"
      style="${boxPositionStyle(back.syllabusTable)}"
      data-autofit-table="true"
      data-min-font="${tbl.fontSizeMin}"
      data-max-font="${tbl.fontSizeMax}"
    >
      <table class="syllabus-table">
        <thead>
          <tr>
            <th style="width:${colTypeWidth}%;">MÓDULOS</th>
            <th style="width:${colNameWidth}%;">TEMÁTICA</th>
            <th style="width:${colHoursWidth}%;">CARGA HORÁRIA</th>
          </tr>
        </thead>
        <tbody>
          ${syllabusRowsHtml}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="2" style="text-align:right;padding-right:10px;">TOTAL</td>
            <td style="text-align:center;">${totalHoursDisplay} h</td>
          </tr>
        </tfoot>
      </table>
    </div>

    <div
      class="validation-box"
      style="${boxPositionStyle(back.validationCode)}${textStyle(back.validationCode)}"
      data-autofit="true"
      data-min-font="${back.validationCode.fontSizeMin}"
      data-max-font="${back.validationCode.fontSizeMax}"
    >
      ${qrCodeSvg ? `<div class="validation-qr">${qrCodeSvg}</div>` : ""}
      <div class="autofit-text">${escapeHtml(input.validationCode)}</div>
    </div>
  </section>

  <script>
    window.__autoFitAll = function () {
      function binaryFit(minFont, maxFont, step, applyAndCheck) {
        var low = Math.round(minFont / step);
        var high = Math.round(maxFont / step);
        var best = low;
        while (low <= high) {
          var mid = (low + high) >> 1;
          var size = mid * step;
          if (applyAndCheck(size)) {
            best = mid;
            low = mid + 1;
          } else {
            high = mid - 1;
          }
        }
        applyAndCheck(best * step);
      }

      var boxes = document.querySelectorAll('[data-autofit="true"]');
      boxes.forEach(function (box) {
        var textEl = box.querySelector('.autofit-text');
        if (!textEl) return;
        var minFont = parseFloat(box.getAttribute('data-min-font') || '8');
        var maxFont = parseFloat(box.getAttribute('data-max-font') || '24');
        binaryFit(minFont, maxFont, 0.5, function (size) {
          textEl.style.fontSize = size + 'pt';
          return box.scrollHeight <= box.clientHeight + 1 && box.scrollWidth <= box.clientWidth + 1;
        });
      });

      var tables = document.querySelectorAll('[data-autofit-table="true"]');
      tables.forEach(function (wrapper) {
        var tbody = wrapper.querySelector('tbody');
        if (!tbody) return;
        var minFont = parseFloat(wrapper.getAttribute('data-min-font') || '7');
        var maxFont = parseFloat(wrapper.getAttribute('data-max-font') || '11');
        binaryFit(minFont, maxFont, 0.25, function (size) {
          tbody.style.fontSize = size + 'pt';
          return wrapper.scrollHeight <= wrapper.clientHeight + 1;
        });
      });
    };
    window.__autoFitAll();
  </script>
</body>
</html>`;
}
