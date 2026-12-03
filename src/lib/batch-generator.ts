import { AppUserError } from "@/lib/errors";
import {
  preparePdfResources,
  renderCertificatePdf,
  type PreparedPdfResources,
} from "@/lib/pdf/generate-pdf";
import { prisma } from "@/lib/prisma";
import { deleteFile, uploadFile } from "@/lib/storage";
import type { SyllabusItemInput } from "@/lib/syllabus";
import {
  generateUniqueValidationCode,
  validationCodeToStorageSafe,
} from "@/lib/validation-code";

export class BatchCancelledError extends Error {
  constructor(message = "Geração cancelada.") {
    super(message);
    this.name = "BatchCancelledError";
  }
}

export interface GenerateCertificateOptions {
  regenerateExisting?: boolean;
  preloadedModule?: PreloadedModuleBatchContext;
  batchId?: string;
  shouldAbort?: () => Promise<boolean> | boolean;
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
    throw new AppUserError("Módulo não encontrado.", 404);
  }

  if (!mod.template) {
    throw new AppUserError(
      `O módulo "${mod.name}" não possui layout de certificado configurado.`,
      400,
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

interface CertificateRenderSource {
  enrollmentId: string;
  moduleId: string;
  courseName: string;
  periodLabel: string;
  workloadHours: number;
  validationPrefix: string;
  validationYear: number;
  participantName: string;
  participantCpf: string;
  existingCertificate: { id: string; validationCode: string } | null;
  syllabusItems: SyllabusItemInput[];
  preloadedResources?: PreparedPdfResources;
  frontImageKey?: string;
  backImageKey?: string;
  layoutConfig?: unknown;
}

async function checkAbort(
  shouldAbort?: () => Promise<boolean> | boolean,
): Promise<void> {
  if (shouldAbort && (await shouldAbort())) {
    throw new BatchCancelledError();
  }
}

async function renderAndSaveCertificate(
  source: CertificateRenderSource,
  options: GenerateCertificateOptions,
): Promise<{ certificateId: string; validationCode: string }> {
  if (source.existingCertificate && !options.regenerateExisting) {
    return {
      certificateId: source.existingCertificate.id,
      validationCode: source.existingCertificate.validationCode,
    };
  }

  await checkAbort(options.shouldAbort);

  const validationCode = source.existingCertificate
    ? source.existingCertificate.validationCode
    : await generateUniqueValidationCode(
      source.validationPrefix,
      source.validationYear,
      async (candidate) => {
        const found = await prisma.certificate.findUnique({
          where: { validationCode: candidate },
          select: { id: true },
        });
        return Boolean(found);
      },
    );

  const pdfBuffer = await renderCertificatePdf({
    courseName: source.courseName,
    periodLabel: source.periodLabel,
    workloadHours: source.workloadHours,
    participantName: source.participantName,
    participantCpf: source.participantCpf,
    validationCode,
    syllabusItems: source.syllabusItems,
    preloadedResources: source.preloadedResources,
    frontImageKey: source.frontImageKey,
    backImageKey: source.backImageKey,
    layoutConfig: source.layoutConfig,
  });

  await checkAbort(options.shouldAbort);

  const safeCode = validationCodeToStorageSafe(validationCode);
  const pdfStorageKey = `certificates/${source.moduleId}/${safeCode}.pdf`;
  await uploadFile(pdfStorageKey, pdfBuffer, "application/pdf");

  const hadExistingCertificate = Boolean(source.existingCertificate);

  const saved = await prisma.certificate.upsert({
    where: { enrollmentId: source.enrollmentId },
    update: {
      pdfStorageKey,
      generatedAt: new Date(),
      ...(options.batchId ? { batchId: options.batchId } : {}),
    },
    create: {
      enrollmentId: source.enrollmentId,
      batchId: options.batchId ?? null,
      validationCode,
      pdfStorageKey,
      status: "VALID",
    },
  });

  // Verifica uma última vez caso o cancelamento tenha ocorrido durante upload/upsert
  if (options.shouldAbort && (await options.shouldAbort())) {
    if (!hadExistingCertificate) {
      await prisma.certificate.deleteMany({ where: { id: saved.id } });
      await deleteFile(pdfStorageKey).catch(() => { });
    }
    throw new BatchCancelledError();
  }

  return {
    certificateId: saved.id,
    validationCode: saved.validationCode,
  };
}

export async function generateSingleCertificate(
  enrollmentId: string,
  options: GenerateCertificateOptions = {},
): Promise<{ certificateId: string; validationCode: string }> {
  await checkAbort(options.shouldAbort);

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

    return renderAndSaveCertificate(
      {
        enrollmentId: enrollment.id,
        moduleId: ctx.moduleId,
        courseName: ctx.courseName,
        periodLabel: ctx.periodLabel,
        workloadHours: ctx.workloadHours,
        validationPrefix: ctx.validationPrefix,
        validationYear: ctx.validationYear,
        participantName: enrollment.participant.fullName,
        participantCpf: enrollment.participant.cpf,
        existingCertificate: enrollment.certificate,
        syllabusItems: ctx.syllabusItems,
        preloadedResources: ctx.resources,
      },
      options,
    );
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
    throw new AppUserError(
      `O módulo "${mod.name}" não possui layout de certificado configurado.`,
      400,
    );
  }

  return renderAndSaveCertificate(
    {
      enrollmentId: enrollment.id,
      moduleId: mod.id,
      courseName: mod.name,
      periodLabel: mod.periodLabel,
      workloadHours: mod.workloadHours,
      validationPrefix: mod.validationPrefix,
      validationYear: mod.validationYear,
      participantName: participant.fullName,
      participantCpf: participant.cpf,
      existingCertificate: existingCert,
      syllabusItems: mod.syllabusItems,
      frontImageKey: mod.template.frontImageKey,
      backImageKey: mod.template.backImageKey,
      layoutConfig: mod.template.layoutConfig,
    },
    options,
  );
}
