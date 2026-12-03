import { chromium, type Browser, type Page } from "playwright";

export interface VirtualImageAsset {
  buffer: Buffer;
  mime: string;
  hash: string;
}

export const VIRTUAL_ASSET_ORIGIN = "https://sigcert.local";
const VIRTUAL_ASSET_URL_RE =
  /^https:\/\/sigcert\.local\/asset\/(front|back)\/[a-f0-9]{16,64}$/;

export function buildVirtualAssetUrl(
  side: "front" | "back",
  hash: string,
): string {
  return `${VIRTUAL_ASSET_ORIGIN}/asset/${side}/${hash}`;
}

export function isSafeVirtualAssetUrl(url: string): boolean {
  return VIRTUAL_ASSET_URL_RE.test(url);
}

class PlaywrightPagePool {
  private browser: Browser | null = null;
  private browserPromise: Promise<Browser> | null = null;
  private readonly maxConcurrent: number;
  private activeCount = 0;
  private waitQueue: Array<() => void> = [];
  private idlePages: Page[] = [];
  private readonly pageAssets = new WeakMap<Page, Map<string, VirtualImageAsset>>();

  constructor(maxConcurrent = 4) {
    this.maxConcurrent = maxConcurrent;
  }

  private async launchBrowser(): Promise<Browser> {
    try {
      return await chromium.launch({
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
      });
    } catch (primaryErr) {
      // Fallback para Edge/Chrome instalados no sistema Windows caso o binário do Playwright não esteja baixado
      for (const channel of ["msedge", "chrome"] as const) {
        try {
          return await chromium.launch({
            channel,
            headless: true,
            args: ["--no-sandbox", "--disable-setuid-sandbox"],
          });
        } catch {
          // tenta o próximo canal
        }
      }
      throw primaryErr;
    }
  }

  private async getBrowser(): Promise<Browser> {
    if (this.browser && this.browser.isConnected()) {
      return this.browser;
    }

    if (!this.browserPromise) {
      this.browserPromise = this.launchBrowser()
        .then((b) => {
          this.browser = b;
          b.on("disconnected", () => {
            this.browser = null;
            this.browserPromise = null;
            this.idlePages = [];
          });
          return b;
        })
        .catch((err) => {
          this.browserPromise = null;
          throw err;
        });
    }

    return this.browserPromise;
  }

  private async acquireSlot(): Promise<void> {
    if (this.activeCount < this.maxConcurrent) {
      this.activeCount++;
      return;
    }
    await new Promise<void>((resolve) => {
      this.waitQueue.push(resolve);
    });
    this.activeCount++;
  }

  private releaseSlot(): void {
    this.activeCount = Math.max(0, this.activeCount - 1);
    const next = this.waitQueue.shift();
    if (next) next();
  }

  private async acquirePage(browser: Browser): Promise<Page> {
    while (this.idlePages.length > 0) {
      const reused = this.idlePages.pop();
      if (reused && !reused.isClosed()) {
        return reused;
      }
    }

    const page = await browser.newPage({
      viewport: { width: 1123, height: 794 },
    });
    page.setDefaultTimeout(25_000);

    // Bloqueia SSRF e serve assets binários de fundo diretamente da memória sem Base64 inline
    await page.route("**/*", (route) => {
      const url = route.request().url();
      const assets = this.pageAssets.get(page);
      if (assets) {
        const asset = assets.get(url);
        if (asset) {
          return route.fulfill({
            status: 200,
            contentType: asset.mime,
            headers: {
              "Cache-Control": "public, max-age=31536000, immutable",
              "Access-Control-Allow-Origin": "*",
            },
            body: asset.buffer,
          });
        }
      }
      if (
        url === "about:blank" ||
        url.startsWith("data:image/png;base64,") ||
        url.startsWith("data:image/jpeg;base64,") ||
        url.startsWith("data:image/webp;base64,") ||
        url.startsWith("data:font/")
      ) {
        return route.continue();
      }
      return route.abort();
    });

    return page;
  }

  async renderHtmlToPdf(
    html: string,
    virtualAssets?: Record<string, VirtualImageAsset>,
  ): Promise<Buffer> {
    await this.acquireSlot();
    let page: Page | null = null;
    let hadError = false;

    try {
      const browser = await this.getBrowser();
      page = await this.acquirePage(browser);

      if (virtualAssets) {
        this.pageAssets.set(page, new Map(Object.entries(virtualAssets)));
      } else {
        this.pageAssets.delete(page);
      }

      await page.setContent(html, { waitUntil: "load", timeout: 25_000 });
      await page.evaluate(async () => {
        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready;
        }
        const imgs = Array.from(document.querySelectorAll("img"));
        await Promise.all(
          imgs.map(async (img) => {
            if (!img.complete) {
              await new Promise<void>((resolve) => {
                img.addEventListener("load", () => resolve(), { once: true });
                img.addEventListener("error", () => resolve(), { once: true });
              });
            }
            if (typeof img.decode === "function") {
              await img.decode().catch(() => {});
            }
          }),
        );
        const win = window as unknown as { __autoFitAll?: () => void };
        if (typeof win.__autoFitAll === "function") {
          win.__autoFitAll();
        }
      });

      const pdfBytes = await page.pdf({
        width: "297mm",
        height: "210mm",
        landscape: false,
        printBackground: true,
        preferCSSPageSize: true,
        margin: { top: "0", right: "0", bottom: "0", left: "0" },
      });

      return Buffer.from(pdfBytes);
    } catch (err) {
      hadError = true;
      throw err;
    } finally {
      if (page) {
        this.pageAssets.delete(page);
        if (hadError || page.isClosed() || this.idlePages.length >= this.maxConcurrent) {
          await page.close().catch(() => {});
        } else {
          try {
            await page.setContent("<html></html>", {
              waitUntil: "domcontentloaded",
              timeout: 5_000,
            });
            this.idlePages.push(page);
          } catch {
            await page.close().catch(() => {});
          }
        }
      }
      this.releaseSlot();
    }
  }

  async close(): Promise<void> {
    const pages = this.idlePages.splice(0, this.idlePages.length);
    await Promise.allSettled(pages.map((p) => p.close().catch(() => {})));
    if (this.browser) {
      await this.browser.close().catch(() => {});
      this.browser = null;
      this.browserPromise = null;
    }
  }
}

const globalForPool = globalThis as unknown as {
  playwrightPool?: PlaywrightPagePool;
  __sigcertPlaywrightPool_v2?: PlaywrightPagePool;
};

if (globalForPool.playwrightPool) {
  globalForPool.playwrightPool.close?.().catch(() => {});
  delete globalForPool.playwrightPool;
}

export const playwrightPool =
  globalForPool.__sigcertPlaywrightPool_v2 ?? new PlaywrightPagePool(4);

if (process.env.NODE_ENV !== "production") {
  globalForPool.__sigcertPlaywrightPool_v2 = playwrightPool;
}
