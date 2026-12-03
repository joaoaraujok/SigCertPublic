import { z } from "zod";
import { deleteFile } from "@/lib/storage";

export const DeleteAllModulesSchema = z.object({
  confirm: z.literal("EXCLUIR_TODOS_MODULOS"),
});

export const DeleteAllParticipantsSchema = z.object({
  confirm: z.literal("EXCLUIR_TODAS_PESSOAS"),
});

export const DeleteCertificatesBulkSchema = z.discriminatedUnion("scope", [
  z.object({
    scope: z.literal("module"),
    moduleId: z.string().uuid("Módulo inválido."),
    confirm: z.literal("EXCLUIR_CERTIFICADOS_MODULO"),
  }),
  z.object({
    scope: z.literal("all"),
    confirm: z.literal("EXCLUIR_TODOS_CERTIFICADOS"),
  }),
]);

export const CancelGenerationSchema = z.object({
  batchId: z.string().uuid("Lote inválido.").optional(),
  deleteGenerated: z.boolean().optional().default(false),
});

function isNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: string; name?: string }).code;
  const name = (err as { code?: string; name?: string }).name;
  return (
    code === "ENOENT" ||
    code === "NoSuchKey" ||
    name === "NoSuchKey" ||
    name === "NotFound"
  );
}

/**
 * Remove arquivos do storage em lotes de concorrência limitada, sem abortar a operação caso algum arquivo já não exista.
 */
export async function deleteStorageKeysBestEffort(
  keys: Array<string | null | undefined>,
): Promise<{ deleted: number; failed: number }> {
  const uniqueKeys = Array.from(
    new Set(
      keys
        .filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        .map((k) => k.trim()),
    ),
  );

  let deleted = 0;
  let failed = 0;
  const batchSize = 10;

  for (let i = 0; i < uniqueKeys.length; i += batchSize) {
    const chunk = uniqueKeys.slice(i, i + batchSize);
    const results = await Promise.allSettled(chunk.map((key) => deleteFile(key)));

    for (let j = 0; j < results.length; j++) {
      const res = results[j];
      if (res.status === "fulfilled") {
        deleted += 1;
      } else if (isNotFoundError(res.reason)) {
        deleted += 1;
      } else {
        failed += 1;
        console.warn(
          `[SigCert Cleanup] Falha ao remover arquivo do storage (${chunk[j]}):`,
          res.reason,
        );
      }
    }
  }

  return { deleted, failed };
}

