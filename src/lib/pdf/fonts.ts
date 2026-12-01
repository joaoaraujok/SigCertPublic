import fs from "fs/promises";
import path from "path";
import { FONT_CATALOG } from "@/lib/fonts-catalog";

const fontBlockCache = new Map<string, string>();

/**
 * Carrega os arquivos .woff2 dos pacotes @fontsource em Data URI Base64
 * para renderização offline determinística no Playwright.
 * Quando `families` é informado, embute apenas as fontes usadas no certificado.
 */
export async function getEmbeddedFontFaceCss(
  families?: string[],
): Promise<string> {
  const familySet = families
    ? new Set(families.map((f) => f.trim()).filter(Boolean))
    : null;

  const targetEntries = familySet
    ? FONT_CATALOG.filter((entry) => familySet.has(entry.family))
    : FONT_CATALOG;

  const blocks: string[] = [];
  const nodeModulesDir = path.resolve(process.cwd(), "node_modules");

  for (const spec of targetEntries) {
    const slug = spec.pkg.replace("@fontsource/", "");
    for (const weight of spec.weights) {
      const cacheKey = `${slug}:${weight}`;
      const cached = fontBlockCache.get(cacheKey);
      if (cached !== undefined) {
        if (cached) blocks.push(cached);
        continue;
      }

      const filename = `${slug}-latin-${weight}-normal.woff2`;
      const filePath = path.join(nodeModulesDir, spec.pkg, "files", filename);
      try {
        const buffer = await fs.readFile(filePath);
        const base64 = buffer.toString("base64");
        const block = `@font-face {
  font-family: '${spec.family}';
  font-style: normal;
  font-weight: ${weight};
  font-display: block;
  src: url('data:font/woff2;base64,${base64}') format('woff2');
}`;
        fontBlockCache.set(cacheKey, block);
        blocks.push(block);
      } catch {
        fontBlockCache.set(cacheKey, "");
      }
    }
  }

  return blocks.join("\n");
}
