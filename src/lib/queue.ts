import { Queue } from "bullmq";
import IORedis from "ioredis";
import {
  generateSingleCertificate,
  loadModuleBatchContext,
} from "@/lib/batch-generator";
import { prisma } from "@/lib/prisma";

export const PDF_QUEUE_NAME = "sigcert-pdf-generation";

export class BatchConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BatchConflictError";
  }
}

export interface PdfJobPayload {
  batchId: string;
  enrollmentId: string;
  regenerateExisting: boolean;
}

const globalForQueue = globalThis as unknown as {
  redisConnection: IORedis | undefined;
  pdfQueue: Queue<PdfJobPayload> | undefined;
};

export function getRedisConnection(): IORedis {
  if (!globalForQueue.redisConnection) {
    const url = process.env.REDIS_URL || "redis://localhost:6379";
    globalForQueue.redisConnection = new IORedis(url, {
      maxRetriesPerRequest: null,
    });
  }
  return globalForQueue.redisConnection;
}

export function getPdfQueue(): Queue<PdfJobPayload> {
  if (!globalForQueue.pdfQueue) {
    globalForQueue.pdfQueue = new Queue<PdfJobPayload>(PDF_QUEUE_NAME, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: 2,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: 1000,
        removeOnFail: 1000,
      },
    });
  }
  return globalForQueue.pdfQueue;
}

export async function finalizeBatchIfDone(batchId: string): Promise<void> {
  const batch = await prisma.generationBatch.findUnique({
    where: { id: batchId },
  });
  if (!batch) return;

  if (batch.processedCount + batch.failedCount >= batch.totalCount) {
    const finalStatus =
      batch.failedCount > 0 && batch.processedCount === 0
        ? "FAILED"
        : "COMPLETED";
    await prisma.generationBatch.update({
      where: { id: batchId },
      data: { status: finalStatus },
    });
  }
}

async function runInlineBatch(
  batchId: string,
  moduleId: string,
  enrollmentIds: string[],
  regenerateExisting: boolean,
): Promise<void> {
  const concurrency = 4;
  let index = 0;
  const errors: Array<{ enrollmentId: string; message: string }> = [];

  await prisma.generationBatch.update({
    where: { id: batchId },
    data: { status: "PROCESSING" },
  });

  // Pré-carrega módulo, fontes e imagens base 1 única vez para todo o lote
  const preloadedModule = await loadModuleBatchContext(moduleId);

  async function worker() {
    while (index < enrollmentIds.length) {
      const currentIdx = index++;
      const enrollmentId = enrollmentIds[currentIdx];
      try {
        await generateSingleCertificate(enrollmentId, {
          regenerateExisting,
          preloadedModule,
        });
        await prisma.generationBatch.update({
          where: { id: batchId },
          data: { processedCount: { increment: 1 } },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Erro desconhecido";
        errors.push({ enrollmentId, message: msg });
        await prisma.generationBatch.update({
          where: { id: batchId },
          data: {
            failedCount: { increment: 1 },
            errorLog: errors.slice(-50),
          },
        });
      }
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, enrollmentIds.length) },
    () => worker(),
  );
  await Promise.all(workers);

  await finalizeBatchIfDone(batchId);
}

export async function enqueueModuleBatch(
  moduleId: string,
  regenerateExisting = false,
): Promise<{
  batchId: string;
  totalCount: number;
  driver: "inline" | "bullmq";
}> {
  const activeWindowStart = new Date(Date.now() - 30 * 60 * 1000);
  const existingRunning = await prisma.generationBatch.findFirst({
    where: {
      moduleId,
      status: { in: ["PENDING", "PROCESSING"] },
      createdAt: { gte: activeWindowStart },
    },
    select: { id: true },
  });

  if (existingRunning) {
    throw new BatchConflictError(
      "Já existe uma geração em lote em andamento para este módulo. Aguarde a conclusão.",
    );
  }

  const mod = await prisma.module.findUnique({
    where: { id: moduleId },
    include: {
      template: true,
      enrollments: {
        include: { certificate: { select: { id: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!mod) {
    throw new Error("Módulo não encontrado.");
  }

  if (!mod.template) {
    throw new Error(
      "Configure o layout do certificado (Frente e Verso) antes de gerar em lote.",
    );
  }

  const targets = regenerateExisting
    ? mod.enrollments
    : mod.enrollments.filter((e) => !e.certificate);

  const batch = await prisma.generationBatch.create({
    data: {
      moduleId,
      status: targets.length === 0 ? "COMPLETED" : "PENDING",
      totalCount: targets.length,
      processedCount: 0,
      failedCount: 0,
      regenerateExisting,
    },
  });

  if (targets.length === 0) {
    return {
      batchId: batch.id,
      totalCount: 0,
      driver: "inline",
    };
  }

  const queueDriver =
    (process.env.QUEUE_DRIVER || "inline").trim().toLowerCase() === "bullmq"
      ? "bullmq"
      : "inline";

  if (queueDriver === "bullmq") {
    const queue = getPdfQueue();
    await prisma.generationBatch.update({
      where: { id: batch.id },
      data: { status: "PROCESSING" },
    });

    await queue.addBulk(
      targets.map((enrollment) => ({
        name: "generate-certificate",
        data: {
          batchId: batch.id,
          enrollmentId: enrollment.id,
          regenerateExisting,
        },
      })),
    );

    return {
      batchId: batch.id,
      totalCount: targets.length,
      driver: "bullmq",
    };
  }

  // Execução assíncrona em background no processo (não bloqueia a resposta HTTP)
  const enrollmentIds = targets.map((t) => t.id);
  void runInlineBatch(batch.id, moduleId, enrollmentIds, regenerateExisting).catch(
    async (err) => {
      console.error("Erro fatal no lote inline:", err);
      await prisma.generationBatch.update({
        where: { id: batch.id },
        data: {
          status: "FAILED",
          errorLog: [
            {
              message:
                err instanceof Error ? err.message : "Erro fatal no lote",
            },
          ],
        },
      });
    },
  );

  return {
    batchId: batch.id,
    totalCount: targets.length,
    driver: "inline",
  };
}
