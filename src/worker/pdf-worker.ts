import { Worker, type Job } from "bullmq";
import {
  BatchCancelledError,
  generateSingleCertificate,
} from "@/lib/batch-generator";
import { playwrightPool } from "@/lib/pdf/playwright-pool";
import { prisma } from "@/lib/prisma";
import {
  finalizeBatchIfDone,
  getRedisConnection,
  isBatchCancelled,
  PDF_QUEUE_NAME,
  type PdfJobPayload,
} from "@/lib/queue";

const worker = new Worker<PdfJobPayload>(
  PDF_QUEUE_NAME,
  async (job: Job<PdfJobPayload>) => {
    const { batchId, enrollmentId, regenerateExisting } = job.data;

    if (await isBatchCancelled(batchId)) {
      return;
    }

    try {
      await generateSingleCertificate(enrollmentId, {
        regenerateExisting,
        batchId,
        shouldAbort: () => isBatchCancelled(batchId),
      });
      await prisma.generationBatch.updateMany({
        where: { id: batchId, status: { in: ["PENDING", "PROCESSING"] } },
        data: { processedCount: { increment: 1 } },
      });
    } catch (err) {
      if (err instanceof BatchCancelledError) {
        return;
      }
      const msg = err instanceof Error ? err.message : "Erro desconhecido";
      const batch = await prisma.generationBatch.findUnique({
        where: { id: batchId },
        select: { errorLog: true, status: true },
      });
      if (!batch || batch.status === "CANCELLED") {
        return;
      }
      const currentErrors = Array.isArray(batch.errorLog)
        ? (batch.errorLog as Array<{ enrollmentId?: string; message?: string }>)
        : [];
      await prisma.generationBatch.updateMany({
        where: { id: batchId, status: { in: ["PENDING", "PROCESSING"] } },
        data: {
          failedCount: { increment: 1 },
          errorLog: [...currentErrors.slice(-49), { enrollmentId, message: msg }],
        },
      });
      throw err;
    } finally {
      await finalizeBatchIfDone(batchId);
    }
  },
  {
    connection: getRedisConnection(),
    concurrency: 4,
  },
);

worker.on("ready", () => {
  console.log("[SigCert Worker] Aguardando jobs na fila", PDF_QUEUE_NAME);
});

worker.on("failed", (job, err) => {
  console.error(
    `[SigCert Worker] Job ${job?.id ?? "unknown"} falhou:`,
    err.message,
  );
});

async function shutdown() {
  console.log("[SigCert Worker] Encerrando...");
  await worker.close();
  await playwrightPool.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
