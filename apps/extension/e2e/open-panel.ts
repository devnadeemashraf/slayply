import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type BrowserContext, chromium, type Page } from "playwright-core";
import { fakeClaude } from "./fake-claude.js";
import { fakeGemini } from "./fake-gemini.js";

const BUILD = fileURLToPath(new URL("../.output/chrome-mv3", import.meta.url));
export const JOB_URL = "https://jobs.example.com/tidewater/senior-backend-engineer";

export type Panel = {
  context: BrowserContext;
  panel: Page;
  job: Page;
  claude: ReturnType<typeof fakeClaude>;
  gemini: ReturnType<typeof fakeGemini>;
  /** What a click on the toolbar icon does, which automation cannot perform itself. */
  clickIcon(url?: string): Promise<void>;
  close(): Promise<void>;
};

/**
 * Runs the built extension in Chromium against a made-up job page and stand-ins for the AI. The
 * copy under test is granted its sites up front, in place of the toolbar click and the permission
 * question that only a person can answer.
 */
export async function openPanel(options: { delayMs?: number } = {}): Promise<Panel> {
  const folder = mkdtempSync(join(tmpdir(), "slayply-e2e-"));
  const extension = join(folder, "extension");
  cpSync(BUILD, extension, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(extension, "manifest.json"), "utf8"));
  manifest.host_permissions = [
    "http://127.0.0.1/*",
    "https://jobs.example.com/*",
    "https://www.linkedin.com/*",
    "https://api.anthropic.com/*",
    "https://generativelanguage.googleapis.com/*",
  ];
  writeFileSync(join(extension, "manifest.json"), JSON.stringify(manifest));

  const context = await chromium.launchPersistentContext(join(folder, "profile"), {
    headless: false,
    viewport: null,
    args: [
      "--headless=new",
      "--window-size=1400,900",
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  });
  // A control that never appears should fail in seconds, not at the end of the test.
  context.setDefaultTimeout(8000);
  const claude = fakeClaude(options);
  const gemini = fakeGemini();
  await context.route("https://api.anthropic.com/**", claude.handle);
  await context.route("https://generativelanguage.googleapis.com/**", gemini.handle);
  await context.route("https://jobs.example.com/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: readFileSync(new URL("./forms/application.html", import.meta.url)),
    }),
  );
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const id = new URL(worker.url()).host;

  const job = await context.newPage();
  await job.goto(JOB_URL);
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 380, height: 760 });
  await panel.goto(`chrome-extension://${id}/sidepanel.html`);
  return {
    context,
    panel,
    job,
    claude,
    gemini,
    async clickIcon(target = JOB_URL) {
      await panel.evaluate(async (url) => {
        const [tab] = await chrome.tabs.query({ url });
        if (tab?.id === undefined) throw new Error("The job tab is not open");
        await chrome.storage.session.set({
          "slayply:click": { tabId: tab.id, windowId: tab.windowId, at: Date.now() },
        });
      }, target);
    },
    async close() {
      await context.close();
      rmSync(folder, { recursive: true, force: true });
    },
  };
}
