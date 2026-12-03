import { Queue } from "bullmq";
import IORedis from "ioredis";
import {
  BatchCancelledError,
  generateSingleCertificate,
  loadModuleBatchContext,
} from "@/lib/batch-generator";
import { deleteStorageKeysBestEffort } from "@/lib/cleanup";
import { AppUserError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

export const PDF_QUEUE_NAME = "sigcert-pdf-generation";

export class BatchConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BatchConflictError";
  }
}

export class BatchNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BatchNotFoundError";
  }
}

export class BatchStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BatchStateError";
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
  cancelledBatches: Set<string> | undefined;
  activeInlineBatches: Map<string, Promise<void>> | undefined;
  batchCancelCheckCache: Map<string, number> | undefined;
};

function getBatchCancelCheckCache(): Map<string, number> {
  if (!globalForQueue.batchCancelCheckCache) {
    globalForQueue.batchCancelCheckCache = new Map<string, number>();
  }
  return globalForQueue.batchCancelCheckCache;
}

function getCancelledBatchesSet(): Set<string> {
  if (!globalForQueue.cancelledBatches) {
    globalForQueue.cancelledBatches = new Set<string>();
  }
  return globalForQueue.cancelledBatches;
}

function getActiveInlineBatchesMap(): Map<string, Promise<void>> {
  if (!globalForQueue.activeInlineBatches) {
    globalForQueue.activeInlineBatches = new Map<string, Promise<void>>();
  }
  return globalForQueue.activeInlineBatches;
}

export function markBatchCancelledInMemory(batchId: string): void {
  getCancelledBatchesSet().add(batchId);
}

export function isBatchCancelledInMemory(batchId: string): boolean {
  return getCancelledBatchesSet().has(batchId);
}

export function clearBatchCancelledInMemory(batchId: string): void {
  getCancelledBatchesSet().delete(batchId);
  getBatchCancelCheckCache().delete(batchId);
}

const CANCEL_POLL_THROTTLE_MS = 750;

export async function isBatchCancelled(batchId: string): Promise<boolean> {
  if (isBatchCancelledInMemory(batchId)) {
    return true;
  }

  const checkCache = getBatchCancelCheckCache();
  const now = Date.now();
  const lastCheck = checkCache.get(batchId) ?? 0;
  if (now - lastCheck < CANCEL_POLL_THROTTLE_MS) {
    return false;
  }
  checkCache.set(batchId, now);

  const batch = await prisma.generationBatch.findUnique({
    where: { id: batchId },
    select: { status: true },
  });

  if (!batch || batch.status === "CANCELLED") {
    markBatchCancelledInMemory(batchId);
    return true;
  }

  return false;
}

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

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function removeBullMqBatchJobs(batchIds: string[]): Promise<void> {
  const queueDriver = (process.env.QUEUE_DRIVER || "inline").trim().toLowerCase();
  if (queueDriver !== "bullmq" || batchIds.length === 0) return;

  const targetIds = new Set(batchIds);
  try {
    const queue = getPdfQueue();
    const jobs = await queue.getJobs(["waiting", "delayed", "prioritized"]);
    await Promise.allSettled(
      jobs
        .filter((job) => job.data?.batchId && targetIds.has(job.data.batchId))
        .map((job) => job.remove()),
    );
  } catch (err) {
    console.warn("[SigCert Queue] Falha ao limpar jobs BullMQ:", err);
  }
}

export async function finalizeBatchIfDone(batchId: string): Promise<void> {
  if (isBatchCancelledInMemory(batchId)) return;

  const batch = await prisma.generationBatch.findUnique({
    where: { id: batchId },
  });
  if (!batch || batch.status === "CANCELLED") return;

  if (batch.processedCount + batch.failedCount >= batch.totalCount) {
    const finalStatus =
      batch.failedCount > 0 && batch.processedCount === 0
        ? "FAILED"
        : "COMPLETED";
    await prisma.generationBatch.updateMany({
      where: {
        id: batchId,
        status: { in: ["PENDING", "PROCESSING"] },
      },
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
  if (await isBatchCancelled(batchId)) return;

  const concurrency = 4;
  let index = 0;
  const errors: Array<{ enrollmentId: string; message: string }> = [];

  const started = await prisma.generationBatch.updateMany({
    where: { id: batchId, status: { in: ["PENDING", "PROCESSING"] } },
    data: { status: "PROCESSING" },
  });
  if (started.count === 0) return;

  // Pré-carrega módulo, fontes e imagens base 1 única vez para todo o lote
  const preloadedModule = await loadModuleBatchContext(moduleId);

  if (await isBatchCancelled(batchId)) return;

  let pendingProcessed = 0;
  let pendingFailed = 0;
  let lastFlushAt = Date.now();
  let flushChain: Promise<void> = Promise.resolve();

  function scheduleFlush(force = false): Promise<void> {
    if (!force && pendingProcessed + pendingFailed < 5 && Date.now() - lastFlushAt < 500) {
      return flushChain;
    }
    const incProcessed = pendingProcessed;
    const incFailed = pendingFailed;
    if (incProcessed === 0 && incFailed === 0) {
      return flushChain;
    }
    pendingProcessed = 0;
    pendingFailed = 0;
    lastFlushAt = Date.now();
    const errorSnapshot = incFailed > 0 ? errors.slice(-50) : undefined;

    flushChain = flushChain.then(async () => {
      await prisma.generationBatch.updateMany({
        where: { id: batchId, status: { in: ["PENDING", "PROCESSING"] } },
        data: {
          ...(incProcessed > 0 ? { processedCount: { increment: incProcessed } } : {}),
          ...(incFailed > 0 ? { failedCount: { increment: incFailed } } : {}),
          ...(errorSnapshot ? { errorLog: errorSnapshot } : {}),
        },
      });
    });

    return flushChain;
  }

  async function worker() {
    while (true) {
      if (await isBatchCancelled(batchId)) break;

      const currentIdx = index++;
      if (currentIdx >= enrollmentIds.length) break;

      const enrollmentId = enrollmentIds[currentIdx];
      try {
        await generateSingleCertificate(enrollmentId, {
          regenerateExisting,
          preloadedModule,
          batchId,
          shouldAbort: () => isBatchCancelled(batchId),
        });
        pendingProcessed += 1;
        await scheduleFlush(false);
      } catch (err) {
        if (err instanceof BatchCancelledError) {
          break;
        }
        const msg = err instanceof Error ? err.message : "Erro desconhecido";
        errors.push({ enrollmentId, message: msg });
        pendingFailed += 1;
        await scheduleFlush(false);
      }
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, enrollmentIds.length) },
    () => worker(),
  );
  await Promise.all(workers);
  await scheduleFlush(true);

  await finalizeBatchIfDone(batchId);
}

/**
 * Cancela e aguarda drenagem de lotes ativos (opcionalmente restrito a um módulo) antes de exclusões em massa.
 */
export async function cancelActiveBatchesForScope(
  moduleId?: string,
): Promise<string[]> {
  const activeBatches = await prisma.generationBatch.findMany({
    where: {
      ...(moduleId ? { moduleId } : {}),
      status: { in: ["PENDING", "PROCESSING"] },
    },
    select: { id: true },
  });

  const batchIds = activeBatches.map((b) => b.id);
  for (const id of batchIds) {
    markBatchCancelledInMemory(id);
  }

  if (batchIds.length > 0) {
    await prisma.generationBatch.updateMany({
      where: {
        id: { in: batchIds },
        status: { in: ["PENDING", "PROCESSING"] },
      },
      data: { status: "CANCELLED" },
    });
  }

  await removeBullMqBatchJobs(batchIds);

  const activeMap = getActiveInlineBatchesMap();
  const runningPromises = batchIds
    .map((id) => activeMap.get(id))
    .filter((p): p is Promise<void> => Boolean(p));

  if (runningPromises.length > 0) {
    await Promise.race([Promise.allSettled(runningPromises), delay(15000)]);
  }

  return batchIds;
}

export async function cancelModuleGenerationBatch(
  moduleId: string,
  options: { batchId?: string; deleteGenerated: boolean },
): Promise<{
  batchId: string;
  deletedCertificates: number;
  deletedBatch: boolean;
}> {
  const batch = options.batchId
    ? await prisma.generationBatch.findFirst({
      where: { id: options.batchId, moduleId },
    })
    : await prisma.generationBatch.findFirst({
      where: {
        moduleId,
        status: { in: ["PENDING", "PROCESSING"] },
      },
      orderBy: { createdAt: "desc" },
    });

  if (!batch) {
    throw new BatchNotFoundError(
      "Nenhum lote de geração encontrado para cancelamento.",
    );
  }

  const isRunning = batch.status === "PENDING" || batch.status === "PROCESSING";
  if (!options.deleteGenerated && !isRunning) {
    throw new BatchStateError("Este lote já foi finalizado ou cancelado.");
  }

  markBatchCancelledInMemory(batch.id);
  await prisma.generationBatch.updateMany({
    where: {
      id: batch.id,
      status: { in: ["PENDING", "PROCESSING"] },
    },
    data: { status: "CANCELLED" },
  });

  await removeBullMqBatchJobs([batch.id]);

  const activePromise = getActiveInlineBatchesMap().get(batch.id);
  if (activePromise) {
    await Promise.race([activePromise, delay(15000)]);
  }

  if (options.deleteGenerated) {
    const certs = await prisma.certificate.findMany({
      where: { batchId: batch.id },
      select: { id: true, pdfStorageKey: true },
    });

    await prisma.certificate.deleteMany({
      where: { batchId: batch.id },
    });
    await prisma.generationBatch.deleteMany({
      where: { id: batch.id },
    });
    await deleteStorageKeysBestEffort(certs.map((c) => c.pdfStorageKey));

    return {
      batchId: batch.id,
      deletedCertificates: certs.length,
      deletedBatch: true,
    };
  }

  return {
    batchId: batch.id,
    deletedCertificates: 0,
    deletedBatch: false,
  };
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
      "Já existe uma geração em lote em andamento para este módulo. Aguarde a conclusão ou cancele o lote atual.",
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
    throw new AppUserError("Módulo não encontrado.", 404);
  }

  if (!mod.template) {
    throw new AppUserError(
      "Configure o layout do certificado (Frente e Verso) antes de gerar em lote.",
      400,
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
  const activeMap = getActiveInlineBatchesMap();
  const batchPromise = runInlineBatch(
    batch.id,
    moduleId,
    enrollmentIds,
    regenerateExisting,
  )
    .catch(async (err) => {
      console.error("Erro fatal no lote inline:", err);
      await prisma.generationBatch.updateMany({
        where: { id: batch.id, status: { in: ["PENDING", "PROCESSING"] } },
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
    })
    .finally(() => {
      activeMap.delete(batch.id);
      const timer = setTimeout(() => {
        clearBatchCancelledInMemory(batch.id);
      }, 5000);
      timer.unref?.();
    });

  activeMap.set(batch.id, batchPromise);

  return {
    batchId: batch.id,
    totalCount: targets.length,
    driver: "inline",
  };
}
