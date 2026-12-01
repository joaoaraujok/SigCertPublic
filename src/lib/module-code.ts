import { prisma } from "@/lib/prisma";

export async function generateUniqueModuleCode(
  year: number = new Date().getFullYear(),
): Promise<string> {
  const prefix = `MOD-${year}-`;
  const existing = await prisma.module.findMany({
    where: { code: { startsWith: prefix } },
    select: { code: true },
  });

  let maxSeq = 0;
  for (const item of existing) {
    const suffix = item.code.slice(prefix.length);
    const num = Number.parseInt(suffix, 10);
    if (Number.isFinite(num) && num > maxSeq) {
      maxSeq = num;
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(3, "0")}`;
}
