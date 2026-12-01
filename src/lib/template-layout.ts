import { z } from "zod";
import { FONT_FAMILIES, type FontFamilyOption } from "@/lib/fonts-catalog";

export { FONT_FAMILIES, type FontFamilyOption };

export const FontFamilyOptionSchema = z.enum(FONT_FAMILIES);

export const TextAlignOptionSchema = z.enum([
  "left",
  "center",
  "right",
  "justify",
]);
export type TextAlignOption = z.infer<typeof TextAlignOptionSchema>;

export interface BoxConstraint {
  minWidth: number;
  maxWidth: number;
  minHeight: number;
  maxHeight: number;
  label: string;
}

export const BOX_CONSTRAINTS = {
  courseName: {
    minWidth: 15,
    maxWidth: 98,
    minHeight: 4,
    maxHeight: 28,
    label: "Nome do Curso",
  },
  participantName: {
    minWidth: 20,
    maxWidth: 98,
    minHeight: 5,
    maxHeight: 30,
    label: "Nome do Participante",
  },
  certificationText: {
    minWidth: 25,
    maxWidth: 98,
    minHeight: 10,
    maxHeight: 60,
    label: "Texto de Certificação",
  },
  syllabusTable: {
    minWidth: 40,
    maxWidth: 98,
    minHeight: 20,
    maxHeight: 92,
    label: "Conteúdo Programático",
  },
  validationCode: {
    minWidth: 14,
    maxWidth: 65,
    minHeight: 4,
    maxHeight: 28,
    label: "Código de Validação",
  },
} as const satisfies Record<string, BoxConstraint>;

export type BoxKey = keyof typeof BOX_CONSTRAINTS;

const BaseBoxSchema = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  width: z.number().min(1).max(100),
  height: z.number().min(1).max(100),
});

export const TextBoxConfigSchema = BaseBoxSchema.extend({
  fontFamily: FontFamilyOptionSchema,
  fontSizeMin: z.number().min(6).max(120),
  fontSizeMax: z.number().min(6).max(120),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Cor hexadecimal inválida"),
  align: TextAlignOptionSchema,
  uppercase: z.boolean().default(false),
  bold: z.boolean().default(false),
});

export const CertificationTextBoxConfigSchema = TextBoxConfigSchema.extend({
  templateText: z.string().min(1).max(2000),
});

export const SyllabusTableBoxConfigSchema = BaseBoxSchema.extend({
  // Dimensões de colunas (%) e células (px)
  colTypeWidth: z.number().min(10).max(50).default(22),
  colHoursWidth: z.number().min(8).max(40).default(15),
  headerRowHeight: z.number().min(0).max(80).default(0),
  bodyRowHeight: z.number().min(0).max(80).default(0),
  footerRowHeight: z.number().min(0).max(80).default(0),
  cellPaddingY: z.number().min(0).max(24).default(4),
  cellPaddingX: z.number().min(0).max(24).default(7),

  // Bordas
  borderColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#111827"),
  borderWidth: z.number().min(0.5).max(3).default(1.2),

  // Cabeçalho
  headerFontFamily: FontFamilyOptionSchema.default("Inter"),
  headerFontSize: z.number().min(6).max(28).default(10),
  headerBold: z.boolean().default(true),
  headerUppercase: z.boolean().default(true),
  headerBgColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#1B4F9C"),
  headerTextColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#FFFFFF"),

  // Corpo
  bodyFontFamily: FontFamilyOptionSchema.default("Inter"),
  fontSizeMin: z.number().min(6).max(24).default(8),
  fontSizeMax: z.number().min(6).max(24).default(11),
  textColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#111827"),
  bodyBgColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#FFFFFF"),
  typeColumnBold: z.boolean().default(true),
  typeColumnUppercase: z.boolean().default(true),

  // Rodapé (TOTAL)
  footerFontFamily: FontFamilyOptionSchema.default("Inter"),
  footerFontSize: z.number().min(6).max(28).default(10),
  footerBold: z.boolean().default(true),
  footerUppercase: z.boolean().default(true),
  footerBgColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#F1F5F9"),
  footerTextColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#111827"),
});

export const ValidationCodeBoxConfigSchema = BaseBoxSchema.extend({
  fontFamily: FontFamilyOptionSchema.default("Inter"),
  fontSizeMin: z.number().min(6).max(36).default(9),
  fontSizeMax: z.number().min(6).max(36).default(13),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#FFFFFF"),
  align: TextAlignOptionSchema.default("center"),
  uppercase: z.boolean().default(true),
  bold: z.boolean().default(true),
  showQrCode: z.boolean().default(false),
  qrSizePercent: z.number().min(20).max(80).default(45),
});

function validateBounds(
  box: { x: number; y: number; width: number; height: number },
  constraint: BoxConstraint,
  ctx: z.RefinementCtx,
  path: string[],
) {
  if (box.width < constraint.minWidth || box.width > constraint.maxWidth) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [...path, "width"],
      message: `${constraint.label}: largura deve estar entre ${constraint.minWidth}% e ${constraint.maxWidth}%`,
    });
  }
  if (box.height < constraint.minHeight || box.height > constraint.maxHeight) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [...path, "height"],
      message: `${constraint.label}: altura deve estar entre ${constraint.minHeight}% e ${constraint.maxHeight}%`,
    });
  }
  if (box.x + box.width > 100.01) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [...path, "x"],
      message: `${constraint.label}: ultrapassa a borda direita (100%)`,
    });
  }
  if (box.y + box.height > 100.01) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [...path, "y"],
      message: `${constraint.label}: ultrapassa a borda inferior (100%)`,
    });
  }
}

export const LayoutConfigSchema = z
  .object({
    front: z.object({
      courseName: TextBoxConfigSchema,
      participantName: TextBoxConfigSchema,
      certificationText: CertificationTextBoxConfigSchema,
    }),
    back: z.object({
      syllabusTable: SyllabusTableBoxConfigSchema,
      validationCode: ValidationCodeBoxConfigSchema,
    }),
  })
  .superRefine((data, ctx) => {
    validateBounds(data.front.courseName, BOX_CONSTRAINTS.courseName, ctx, [
      "front",
      "courseName",
    ]);
    validateBounds(
      data.front.participantName,
      BOX_CONSTRAINTS.participantName,
      ctx,
      ["front", "participantName"],
    );
    validateBounds(
      data.front.certificationText,
      BOX_CONSTRAINTS.certificationText,
      ctx,
      ["front", "certificationText"],
    );
    validateBounds(
      data.back.syllabusTable,
      BOX_CONSTRAINTS.syllabusTable,
      ctx,
      ["back", "syllabusTable"],
    );
    validateBounds(
      data.back.validationCode,
      BOX_CONSTRAINTS.validationCode,
      ctx,
      ["back", "validationCode"],
    );

    const colNameWidth =
      100 -
      data.back.syllabusTable.colTypeWidth -
      data.back.syllabusTable.colHoursWidth;
    if (colNameWidth < 20) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["back", "syllabusTable", "colTypeWidth"],
        message:
          "A coluna Temática precisa ter ao menos 20% da largura total da tabela",
      });
    }

    const fontPairs: Array<{
      min: number;
      max: number;
      path: string[];
      label: string;
    }> = [
      {
        min: data.front.courseName.fontSizeMin,
        max: data.front.courseName.fontSizeMax,
        path: ["front", "courseName", "fontSizeMin"],
        label: "Nome do Curso",
      },
      {
        min: data.front.participantName.fontSizeMin,
        max: data.front.participantName.fontSizeMax,
        path: ["front", "participantName", "fontSizeMin"],
        label: "Nome do Participante",
      },
      {
        min: data.front.certificationText.fontSizeMin,
        max: data.front.certificationText.fontSizeMax,
        path: ["front", "certificationText", "fontSizeMin"],
        label: "Texto de Certificação",
      },
      {
        min: data.back.syllabusTable.fontSizeMin,
        max: data.back.syllabusTable.fontSizeMax,
        path: ["back", "syllabusTable", "fontSizeMin"],
        label: "Conteúdo Programático",
      },
      {
        min: data.back.validationCode.fontSizeMin,
        max: data.back.validationCode.fontSizeMax,
        path: ["back", "validationCode", "fontSizeMin"],
        label: "Código de Validação",
      },
    ];

    for (const pair of fontPairs) {
      if (pair.min > pair.max) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: pair.path,
          message: `${pair.label}: tamanho mínimo de fonte não pode exceder o máximo`,
        });
      }
    }
  });

export type LayoutConfig = z.infer<typeof LayoutConfigSchema>;
export type TextBoxConfig = z.infer<typeof TextBoxConfigSchema>;
export type CertificationTextBoxConfig = z.infer<
  typeof CertificationTextBoxConfigSchema
>;
export type SyllabusTableBoxConfig = z.infer<typeof SyllabusTableBoxConfigSchema>;
export type ValidationCodeBoxConfig = z.infer<
  typeof ValidationCodeBoxConfigSchema
>;

export const DEFAULT_LAYOUT_CONFIG: LayoutConfig = {
  front: {
    courseName: {
      x: 10,
      y: 14,
      width: 80,
      height: 8,
      fontFamily: "Montserrat",
      fontSizeMin: 12,
      fontSizeMax: 20,
      color: "#FFFFFF",
      align: "center",
      uppercase: true,
      bold: true,
    },
    participantName: {
      x: 10,
      y: 35,
      width: 80,
      height: 12,
      fontFamily: "Alex Brush",
      fontSizeMin: 26,
      fontSizeMax: 52,
      color: "#111827",
      align: "center",
      uppercase: false,
      bold: false,
    },
    certificationText: {
      x: 10,
      y: 50,
      width: 80,
      height: 18,
      fontFamily: "Inter",
      fontSizeMin: 10,
      fontSizeMax: 15,
      color: "#111827",
      align: "justify",
      uppercase: true,
      bold: true,
      templateText:
        "CONCLUIU COM APROVEITAMENTO O CURSO {{curso}}, REALIZADO NO PERÍODO DE {{periodo}}, COM CARGA HORÁRIA TOTAL DE {{carga_horaria}} HORAS.",
    },
  },
  back: {
    syllabusTable: {
      x: 8,
      y: 14,
      width: 84,
      height: 58,
      colTypeWidth: 22,
      colHoursWidth: 15,
      headerRowHeight: 0,
      bodyRowHeight: 0,
      footerRowHeight: 0,
      cellPaddingY: 4,
      cellPaddingX: 7,
      borderColor: "#111827",
      borderWidth: 1.2,
      headerFontFamily: "Inter",
      headerFontSize: 10,
      headerBold: true,
      headerUppercase: true,
      headerBgColor: "#1B4F9C",
      headerTextColor: "#FFFFFF",
      bodyFontFamily: "Inter",
      fontSizeMin: 8,
      fontSizeMax: 11,
      textColor: "#111827",
      bodyBgColor: "#FFFFFF",
      typeColumnBold: true,
      typeColumnUppercase: true,
      footerFontFamily: "Inter",
      footerFontSize: 10,
      footerBold: true,
      footerUppercase: true,
      footerBgColor: "#F1F5F9",
      footerTextColor: "#111827",
    },
    validationCode: {
      x: 6,
      y: 83,
      width: 34,
      height: 8,
      fontFamily: "Inter",
      fontSizeMin: 9,
      fontSizeMax: 13,
      color: "#FFFFFF",
      align: "center",
      uppercase: true,
      bold: true,
      showQrCode: false,
      qrSizePercent: 45,
    },
  },
};

export function clampBoxCoordinates<
  T extends { x: number; y: number; width: number; height: number },
>(boxKey: BoxKey, box: T): T {
  const c = BOX_CONSTRAINTS[boxKey];
  const width = Math.min(c.maxWidth, Math.max(c.minWidth, Number(box.width)));
  const height = Math.min(
    c.maxHeight,
    Math.max(c.minHeight, Number(box.height)),
  );
  const x = Math.min(100 - width, Math.max(0, Number(box.x)));
  const y = Math.min(100 - height, Math.max(0, Number(box.y)));

  return {
    ...box,
    x: Number(x.toFixed(2)),
    y: Number(y.toFixed(2)),
    width: Number(width.toFixed(2)),
    height: Number(height.toFixed(2)),
  };
}

export interface CertificationTemplateVars {
  nome: string;
  cpf: string;
  curso: string;
  periodo: string;
  carga_horaria: string | number;
}

export function interpolateCertificationText(
  templateText: string,
  vars: CertificationTemplateVars,
): string {
  const map: Record<string, string> = {
    nome: vars.nome,
    cpf: vars.cpf,
    curso: vars.curso,
    periodo: vars.periodo,
    carga_horaria: String(vars.carga_horaria),
  };

  return templateText.replace(
    /\{\{\s*(nome|cpf|curso|periodo|carga_horaria)\s*\}\}/gi,
    (_, key: string) => {
      return map[key.toLowerCase()] ?? "";
    },
  );
}
