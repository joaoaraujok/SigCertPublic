import fs from "fs/promises";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import {
  CancelGenerationSchema,
  DeleteAllModulesSchema,
  DeleteAllParticipantsSchema,
  DeleteCertificatesBulkSchema,
  deleteStorageKeysBestEffort,
} from "@/lib/cleanup";
import {
  clearBatchCancelledInMemory,
  isBatchCancelledInMemory,
  markBatchCancelledInMemory,
} from "@/lib/queue";
import { uploadFile } from "@/lib/storage";

const TEMP_STORAGE_PREFIX = "__vitest_cleanup__";

describe("Deletion & Cancellation Schemas", () => {
  it("validates DeleteAllModulesSchema strictly", () => {
    expect(
      DeleteAllModulesSchema.safeParse({ confirm: "EXCLUIR_TODOS_MODULOS" })
        .success,
    ).toBe(true);
    expect(
      DeleteAllModulesSchema.safeParse({ confirm: "WRONG" }).success,
    ).toBe(false);
    expect(DeleteAllModulesSchema.safeParse({}).success).toBe(false);
  });

  it("validates DeleteAllParticipantsSchema strictly", () => {
    expect(
      DeleteAllParticipantsSchema.safeParse({
        confirm: "EXCLUIR_TODAS_PESSOAS",
      }).success,
    ).toBe(true);
    expect(
      DeleteAllParticipantsSchema.safeParse({ confirm: "EXCLUIR" }).success,
    ).toBe(false);
  });

  it("validates DeleteCertificatesBulkSchema for module and all scopes", () => {
    const validUuid = "11111111-1111-4111-8111-111111111111";

    expect(
      DeleteCertificatesBulkSchema.safeParse({
        scope: "module",
        moduleId: validUuid,
        confirm: "EXCLUIR_CERTIFICADOS_MODULO",
      }).success,
    ).toBe(true);

    expect(
      DeleteCertificatesBulkSchema.safeParse({
        scope: "module",
        moduleId: "not-a-uuid",
        confirm: "EXCLUIR_CERTIFICADOS_MODULO",
      }).success,
    ).toBe(false);

    expect(
      DeleteCertificatesBulkSchema.safeParse({
        scope: "all",
        confirm: "EXCLUIR_TODOS_CERTIFICADOS",
      }).success,
    ).toBe(true);

    expect(
      DeleteCertificatesBulkSchema.safeParse({
        scope: "all",
        confirm: "EXCLUIR_CERTIFICADOS_MODULO",
      }).success,
    ).toBe(false);
  });

  it("validates CancelGenerationSchema defaults and UUIDs", () => {
    const parsedDefault = CancelGenerationSchema.safeParse({});
    expect(parsedDefault.success).toBe(true);
    if (parsedDefault.success) {
      expect(parsedDefault.data.deleteGenerated).toBe(false);
      expect(parsedDefault.data.batchId).toBeUndefined();
    }

    const validUuid = "22222222-2222-4222-8222-222222222222";
    const parsedWithBatch = CancelGenerationSchema.safeParse({
      batchId: validUuid,
      deleteGenerated: true,
    });
    expect(parsedWithBatch.success).toBe(true);

    expect(
      CancelGenerationSchema.safeParse({ batchId: "invalid-id" }).success,
    ).toBe(false);
  });
});

describe("Storage best-effort cleanup", () => {
  afterEach(async () => {
    await fs.rm(path.resolve(process.cwd(), "storage", TEMP_STORAGE_PREFIX), {
      recursive: true,
      force: true,
    });
  });

  it("deletes unique valid storage keys and ignores missing/empty keys", async () => {
    const keyA = `${TEMP_STORAGE_PREFIX}/a.pdf`;
    const keyB = `${TEMP_STORAGE_PREFIX}/b.png`;

    await uploadFile(keyA, Buffer.from("pdf-a"), "application/pdf");
    await uploadFile(keyB, Buffer.from("img-b"), "image/png");

    const res = await deleteStorageKeysBestEffort([
      keyA,
      keyA,
      keyB,
      `${TEMP_STORAGE_PREFIX}/non-existent.pdf`,
      "",
      null,
      undefined,
    ]);

    expect(res.deleted).toBe(3);
    expect(res.failed).toBe(0);

    await expect(
      fs.access(path.resolve(process.cwd(), "storage", keyA)),
    ).rejects.toThrow();
    await expect(
      fs.access(path.resolve(process.cwd(), "storage", keyB)),
    ).rejects.toThrow();
  });
});

describe("In-memory batch cancellation registry", () => {
  it("marks, checks, and clears cancelled batch IDs", () => {
    const batchId = "33333333-3333-4333-8333-333333333333";
    clearBatchCancelledInMemory(batchId);
    expect(isBatchCancelledInMemory(batchId)).toBe(false);

    markBatchCancelledInMemory(batchId);
    expect(isBatchCancelledInMemory(batchId)).toBe(true);

    clearBatchCancelledInMemory(batchId);
    expect(isBatchCancelledInMemory(batchId)).toBe(false);
  });
});

