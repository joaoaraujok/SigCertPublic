import {
  preparePdfResources,
  renderCertificatePdf,
  type PreparedPdfResources,
} from "@/lib/pdf/generate-pdf";
import { prisma } from "@/lib/prisma";
import { uploadFile } from "@/lib/storage";
import type { SyllabusItemInput } from "@/lib/syllabus";
import {
  generateUniqueValidationCode,
  validationCodeToStorageSafe,
} from "@/lib/validation-code";

export interface GenerateCertificateOptions {
  regenerateExisting?: boolean;
  preloadedModule?: PreloadedModuleBatchContext;
}

export interface PreloadedModuleBatchContext {
  moduleId: string;
  courseName: string;
  periodLabel: string;
  workloadHours: number;
  validationPrefix: string;
  validationYear: number;
  syllabusItems: SyllabusItemInput[];
  resources: PreparedPdfResources;
}

export async function loadModuleBatchContext(
  moduleId: string,
): Promise<PreloadedModuleBatchContext> {
  const mod = await prisma.module.findUnique({
    where: { id: moduleId },
    include: {
      syllabusItems: { orderBy: { order: "asc" } },
      template: true,
    },
  });

  if (!mod) {
    throw new Error(`Módulo não encontrado: ${moduleId}`);
  }

  if (!mod.template) {
    throw new Error(
      `O módulo "${mod.name}" não possui layout de certificado configurado.`,
    );
  }

  const resources = await preparePdfResources({
    frontImageKey: mod.template.frontImageKey,
    backImageKey: mod.template.backImageKey,
    layoutConfig: mod.template.layoutConfig,
  });

  return {
    moduleId: mod.id,
    courseName: mod.name,
    periodLabel: mod.periodLabel,
    workloadHours: mod.workloadHours,
    validationPrefix: mod.validationPrefix,
    validationYear: mod.validationYear,
    syllabusItems: mod.syllabusItems,
    resources,
  };
}

export async function generateSingleCertificate(
  enrollmentId: string,
  options: GenerateCertificateOptions = {},
): Promise<{ certificateId: string; validationCode: string }> {
  if (options.preloadedModule) {
    const ctx = options.preloadedModule;
    const enrollment = await prisma.enrollment.findUnique({
      where: { id: enrollmentId },
      include: {
        participant: true,
        certificate: true,
      },
    });

    if (!enrollment) {
      throw new Error(`Matrícula não encontrada: ${enrollmentId}`);
    }

    if (enrollment.certificate && !options.regenerateExisting) {
      return {
        certificateId: enrollment.certificate.id,
        validationCode: enrollment.certificate.validationCode,
      };
    }

    const validationCode = enrollment.certificate
      ? enrollment.certificate.validationCode
      : await generateUniqueValidationCode(
          ctx.validationPrefix,
          ctx.validationYear,
          async (candidate) => {
            const found = await prisma.certificate.findUnique({
              where: { validationCode: candidate },
              select: { id: true },
            });
            return Boolean(found);
          },
        );

    const pdfBuffer = await renderCertificatePdf({
      courseName: ctx.courseName,
      periodLabel: ctx.periodLabel,
      workloadHours: ctx.workloadHours,
      participantName: enrollment.participant.fullName,
      participantCpf: enrollment.participant.cpf,
      validationCode,
      syllabusItems: ctx.syllabusItems,
      preloadedResources: ctx.resources,
    });

    const safeCode = validationCodeToStorageSafe(validationCode);
    const pdfStorageKey = `certificates/${ctx.moduleId}/${safeCode}.pdf`;
    await uploadFile(pdfStorageKey, pdfBuffer, "application/pdf");

    const saved = await prisma.certificate.upsert({
      where: { enrollmentId: enrollment.id },
      update: {
        pdfStorageKey,
        generatedAt: new Date(),
      },
      create: {
        enrollmentId: enrollment.id,
        validationCode,
        pdfStorageKey,
        status: "VALID",
      },
    });

    return {
      certificateId: saved.id,
      validationCode: saved.validationCode,
    };
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      participant: true,
      certificate: true,
      module: {
        include: {
          syllabusItems: { orderBy: { order: "asc" } },
          template: true,
        },
      },
    },
  });

  if (!enrollment) {
    throw new Error(`Matrícula não encontrada: ${enrollmentId}`);
  }

  const { module: mod, participant, certificate: existingCert } = enrollment;

  if (!mod.template) {
    throw new Error(
      `O módulo "${mod.name}" não possui layout de certificado configurado.`,
    );
  }

  if (existingCert && !options.regenerateExisting) {
    return {
      certificateId: existingCert.id,
      validationCode: existingCert.validationCode,
    };
  }

  const validationCode = existingCert
    ? existingCert.validationCode
    : await generateUniqueValidationCode(
        mod.validationPrefix,
        mod.validationYear,
        async (candidate) => {
          const found = await prisma.certificate.findUnique({
            where: { validationCode: candidate },
            select: { id: true },
          });
          return Boolean(found);
        },
      );

  const pdfBuffer = await renderCertificatePdf({
    courseName: mod.name,
    periodLabel: mod.periodLabel,
    workloadHours: mod.workloadHours,
    participantName: participant.fullName,
    participantCpf: participant.cpf,
    validationCode,
    frontImageKey: mod.template.frontImageKey,
    backImageKey: mod.template.backImageKey,
    layoutConfig: mod.template.layoutConfig,
    syllabusItems: mod.syllabusItems,
  });

  const safeCode = validationCodeToStorageSafe(validationCode);
  const pdfStorageKey = `certificates/${mod.id}/${safeCode}.pdf`;
  await uploadFile(pdfStorageKey, pdfBuffer, "application/pdf");

  const saved = await prisma.certificate.upsert({
    where: { enrollmentId: enrollment.id },
    update: {
      pdfStorageKey,
      generatedAt: new Date(),
    },
    create: {
      enrollmentId: enrollment.id,
      validationCode,
      pdfStorageKey,
      status: "VALID",
    },
  });

  return {
    certificateId: saved.id,
    validationCode: saved.validationCode,
  };
}
