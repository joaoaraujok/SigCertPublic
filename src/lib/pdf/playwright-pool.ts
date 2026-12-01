import { chromium, type Browser, type Page } from "playwright";

class PlaywrightPagePool {
  private browser: Browser | null = null;
  private browserPromise: Promise<Browser> | null = null;
  private readonly maxConcurrent: number;
  private activeCount = 0;
  private waitQueue: Array<() => void> = [];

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

  async renderHtmlToPdf(html: string): Promise<Buffer> {
    await this.acquireSlot();
    let page: Page | null = null;

    try {
      const browser = await this.getBrowser();
      page = await browser.newPage({
        viewport: { width: 1123, height: 794 },
      });

      // Bloqueia SSRF: impede requisições externas ou à rede local pelo Chromium
      await page.route("**/*", (route) => {
        const url = route.request().url();
        if (url.startsWith("data:") || url.startsWith("about:")) {
          return route.continue();
        }
        return route.abort();
      });

      await page.setContent(html, { waitUntil: "load" });
      await page.evaluate(async () => {
        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready;
        }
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
    } finally {
      if (page) {
        await page.close().catch(() => {});
      }
      this.releaseSlot();
    }
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close().catch(() => {});
      this.browser = null;
      this.browserPromise = null;
    }
  }
}

const globalForPool = globalThis as unknown as {
  playwrightPool: PlaywrightPagePool | undefined;
};

export const playwrightPool =
  globalForPool.playwrightPool ?? new PlaywrightPagePool(4);

if (process.env.NODE_ENV !== "production") {
  globalForPool.playwrightPool = playwrightPool;
}
