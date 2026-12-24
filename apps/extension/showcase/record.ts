import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Locator, Page } from "playwright-core";
import { it } from "vitest";
import { openPanel } from "../e2e/open-panel.js";
import { finishSetup } from "../e2e/setup.js";
import { SAVED_JOBS } from "./saved-jobs.js";

// Records the pictures in the README, the site and the store listing. Everything on screen is the
// built extension running on the made-up form in e2e/forms, with scripted replies in place of an AI.
//   pnpm --filter @slayply/extension run build && pnpm showcase

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const DOCS = at("../../../docs/media/");
const SITE = at("../../site/src/media/");
const FPS = 10;
const VIEW = { job: { width: 899, height: 756 }, panel: { width: 380, height: 716 } };
/** Where the panel starts in the filmed window. */
const PANEL_AT = { x: 900, y: 84 };
const ICON = { x: 1246, y: 26 };

type Point = { x: number; y: number };
type Frame = {
  job: string;
  panel: string;
  /** The panel at twice the size, for the film that phones get. */
  sharp: Buffer;
  cursor: Point;
  pressed: boolean;
  at: number;
};

const between = (a: Point, b: Point, part: number): Point => {
  const eased = 1 - (1 - part) ** 3;
  return { x: a.x + (b.x - a.x) * eased, y: a.y + (b.y - a.y) * eased };
};

it("records the demo", async () => {
  mkdirSync(DOCS, { recursive: true });
  mkdirSync(SITE, { recursive: true });
  const run = await openPanel({ delayMs: 1600 });
  const { job, panel, context } = run;
  const frames: Frame[] = [];
  const browser = await context.newCDPSession(panel);
  const sharpPanel = async (format: "webp" | "jpeg", height = VIEW.panel.height) => {
    const clip = { x: 0, y: 0, width: VIEW.panel.width, height, scale: 2 };
    const quality = format === "webp" ? { quality: 86 } : {};
    const shot = { format, clip, ...quality };
    const { data } = await browser.send("Page.captureScreenshot", shot);
    return Buffer.from(data, "base64");
  };
  /** One screen of the panel, for the site, at a height that shows it whole. */
  const still = async (name: string, height: number) => {
    await panel.setViewportSize({ width: VIEW.panel.width, height });
    await panel.mouse.move(1, height - 1);
    await panel.waitForTimeout(500);
    writeFileSync(join(SITE, `panel-${name}.webp`), await sharpPanel("webp", height));
    await panel.setViewportSize(VIEW.panel);
  };
  const over = async (target: Locator): Promise<Point> => {
    const box = await target.boundingBox();
    if (!box) throw new Error("Nothing to point at");
    return {
      x: PANEL_AT.x + box.x + box.width / 2,
      y: PANEL_AT.y + box.y + box.height / 2,
    };
  };
  let cursor: Point = { x: 560, y: 520 };
  let clock = 0;

  /** Films both windows until `ms` have passed on the recording, moving the pointer as it goes. */
  const film = async (ms: number, to: Point = cursor, options: { pressed?: boolean } = {}) => {
    const from = cursor;
    const start = clock;
    while (clock < start + ms) {
      const began = Date.now();
      await job.evaluate(() => {
        const goal = (window as { goal?: number }).goal ?? window.scrollY;
        window.scrollTo(0, window.scrollY + (goal - window.scrollY) * 0.3);
      });
      const [jobShot, panelShot] = await Promise.all([job.screenshot(), panel.screenshot()]);
      const sharp = await sharpPanel("jpeg");
      cursor = between(from, to, Math.min(1, (clock - start) / Math.max(1, ms - 200)));
      frames.push({
        job: jobShot.toString("base64"),
        panel: panelShot.toString("base64"),
        sharp,
        cursor,
        pressed: options.pressed ?? false,
        at: clock,
      });
      clock += Math.max(1000 / FPS, Date.now() - began);
      await panel.waitForTimeout(Math.max(0, 1000 / FPS - (Date.now() - began)));
    }
    cursor = to;
  };
  const lookAt = (selector: string) =>
    job.evaluate((query) => {
      const box = document.querySelector(query)?.getBoundingClientRect();
      if (box) (window as { goal?: number }).goal = window.scrollY + box.top - 300;
    }, selector);

  try {
    for (const page of [panel, job]) {
      const devtools = await context.newCDPSession(page);
      await devtools.send("Emulation.setScrollbarsHidden", { hidden: true });
    }
    // Saved before the panel first reads them, because it only listens for its own changes.
    await saveJobs(panel);
    await finishSetup(panel);
    await job.setViewportSize(VIEW.job);
    await panel.setViewportSize(VIEW.panel);
    // The page follows the field being filled, as a person's eyes would.
    await job.evaluate(() => {
      const state = window as { goal?: number };
      document.addEventListener("input", (event) => {
        const box = (event.target as Element).getBoundingClientRect();
        state.goal = window.scrollY + box.top - 330;
      });
      window.scrollTo(0, 560);
    });

    await film(1200, ICON);
    await run.clickIcon();
    await film(300, ICON, { pressed: true });
    await panel.getByRole("button", { name: "Stop", exact: true }).waitFor();
    while (await panel.getByRole("button", { name: "Stop", exact: true }).isVisible())
      await film(300);
    await film(1800, { x: 1010, y: 520 });
    const filled = frames.length - 1;
    writeFileSync(join(SITE, "demo-panel.webp"), await sharpPanel("webp"));

    const reply = panel.getByLabel("Your answer").first();
    await reply.click();
    await reply.pressSequentially("30 days", { delay: 0 });
    await lookAt("#notice");
    const fillIn = panel.getByRole("button", { name: "Fill it in" }).first();
    await film(900, await over(fillIn));
    await fillIn.click();
    await film(1500);
    await job.evaluate(() => {
      (window as { goal?: number }).goal = document.body.scrollHeight;
    });
    await film(2600, { x: 330, y: 700 });

    // Other parts of the panel. Taken first: opening another tab moves the panel on to that tab.
    const stills = new Map<string, Buffer>();
    await panel.locator(".job summary").click();
    await still("match", 640);
    await panel.locator(".job summary").click();
    await panel.getByRole("button", { name: /Kafka/ }).first().click();
    await still("need", 740);
    const answer = await panel.evaluate(() => {
      const row = [...document.querySelectorAll(".row")].find((el) =>
        el.textContent?.includes("Why do you want to work"),
      );
      row?.querySelector("button")?.click();
      return `[id="${row?.id}"]`;
    });
    await panel.locator(answer).evaluate((row) => row.scrollIntoView({ block: "start" }));
    for (const [tab, name, height] of [
      ["Apply", "store-2-answer.png", 0],
      ["Profile", "store-3-profile.png", 700],
      ["Jobs", "store-4-jobs.png", 620],
    ] as const) {
      await panel.getByRole("tab", { name: tab }).click();
      await panel.waitForTimeout(400);
      stills.set(name, await panel.screenshot());
      if (height > 0) await still(tab.toLowerCase(), height);
    }
    await panel.getByRole("tab", { name: "Apply" }).click();
    await panel.setViewportSize({ width: VIEW.panel.width, height: 2200 });
    await panel.waitForTimeout(400);
    const box = await panel.locator(answer).boundingBox();
    if (!box) throw new Error("The written answer is not on screen");
    const { data } = await browser.send("Page.captureScreenshot", {
      format: "webp",
      quality: 86,
      clip: { x: 0, y: box.y, width: VIEW.panel.width, height: Math.floor(box.height), scale: 2 },
    });
    writeFileSync(join(SITE, "panel-answer.webp"), Buffer.from(data, "base64"));

    const stage = await context.newPage();
    const icon = readFileSync(at("../public/icon/128.png")).toString("base64");
    await stage.setViewportSize({ width: 1280, height: 800 });
    await stage.setContent(
      readFileSync(at("./stage.html"), "utf8").replaceAll("ICON", `data:image/png;base64,${icon}`),
    );
    const compose = async (
      frame: Omit<Frame, "sharp">,
      type: "png" | "jpeg",
      withCursor = true,
    ) => {
      await stage.evaluate(
        async ({ job, panel, cursor, pressed, withCursor }) => {
          const image = (id: string) => document.getElementById(id) as HTMLImageElement;
          image("job").src = `data:image/png;base64,${job}`;
          image("panel").src = `data:image/png;base64,${panel}`;
          await Promise.all([image("job").decode(), image("panel").decode()]);
          document.getElementById("icon")?.classList.toggle("pressed", pressed);
          const pointer = document.getElementById("cursor") as HTMLElement;
          pointer.style.transform = `translate(${cursor.x}px, ${cursor.y}px)`;
          pointer.style.display = withCursor ? "" : "none";
        },
        { ...frame, sharp: undefined, withCursor },
      );
      return stage.screenshot(type === "png" ? {} : { type, quality: 95 });
    };

    const pictures: Buffer[] = [];
    for (const frame of frames) pictures.push(await compose(frame, "jpeg"));
    writeFileSync(join(SITE, "demo.webm"), encodeVideo(pictures, frames));
    const portrait = frames.map(({ sharp }) => sharp);
    writeFileSync(join(SITE, "demo-panel.webm"), encodeVideo(portrait, frames));
    writeFileSync(join(DOCS, "demo.gif"), await encodeGif(stage, pictures, frames));
    writeFileSync(
      join(DOCS, "store-1-filled.png"),
      await compose(frames[filled] as Frame, "png", false),
    );
    const poster = await (await context.newCDPSession(stage)).send("Page.captureScreenshot", {
      format: "webp",
      quality: 86,
    });
    writeFileSync(join(SITE, "demo.webp"), Buffer.from(poster.data, "base64"));

    const card = await context.newPage();
    await card.setViewportSize({ width: 1200, height: 630 });
    await card.goto(new URL("./card.html", import.meta.url).href);
    await card.evaluate(
      async (panel) => {
        const image = document.getElementById("panel") as HTMLImageElement;
        image.src = `data:image/webp;base64,${panel}`;
        await Promise.all([image.decode(), document.fonts.ready]);
      },
      readFileSync(join(SITE, "demo-panel.webp")).toString("base64"),
    );
    writeFileSync(join(SITE, "card.png"), await card.screenshot());

    for (const [name, picture] of stills) {
      const beside = { ...(frames[filled] as Frame), panel: picture.toString("base64") };
      writeFileSync(join(DOCS, name), await compose(beside, "png", false));
    }
    console.log(`${frames.length} frames, ${(clock / 1000).toFixed(1)} s`);
  } finally {
    await run.close();
  }
}, 180_000);

/** Puts a few made-up applications beside the filmed one, so the list looks like a real search. */
async function saveJobs(panel: Page): Promise<void> {
  await panel.evaluate(async (jobs) => {
    let name: string | undefined;
    while (!name) {
      name = (await indexedDB.databases())[0]?.name;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const found = name;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(found);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const writing = db.transaction("jobs", "readwrite");
    for (const job of jobs) writing.objectStore("jobs").put(job);
    await new Promise((resolve) => {
      writing.oncomplete = resolve;
    });
    db.close();
  }, SAVED_JOBS);
}

/** Playwright brings its own small ffmpeg, so nothing else has to be installed. */
function encodeVideo(pictures: Buffer[], frames: Frame[]): Buffer {
  const caches: Record<string, string> = {
    win32: "AppData/Local",
    darwin: "Library/Caches",
    linux: ".cache",
  };
  const root = join(homedir(), caches[process.platform] ?? ".cache", "ms-playwright");
  const folder = readdirSync(root).find((name) => name.startsWith("ffmpeg"));
  if (!folder) throw new Error("Run `pnpm exec playwright-core install ffmpeg` first.");
  const program = readdirSync(join(root, folder)).find((name) => name.startsWith("ffmpeg")) ?? "";
  const steady: Buffer[] = [];
  const end = (frames.at(-1)?.at ?? 0) + 1200;
  for (let time = 0; time < end; time += 1000 / FPS) {
    const next = frames.findIndex((frame) => frame.at > time);
    steady.push(pictures[next === -1 ? frames.length - 1 : Math.max(0, next - 1)] as Buffer);
  }
  const result = spawnSync(
    join(root, folder, program),
    `-loglevel error -f image2pipe -c:v mjpeg -framerate ${FPS} -i pipe:0 -c:v libvpx-vp9 -b:v 0 -crf 34 -pix_fmt yuv420p -an -f webm pipe:1`.split(
      " ",
    ),
    { input: Buffer.concat(steady), maxBuffer: 64 * 1024 * 1024 },
  );
  if (result.status !== 0) throw new Error(result.stderr.toString());
  return result.stdout;
}

/** One palette for the whole film, and only the pixels that changed in each frame. */
async function encodeGif(stage: Page, pictures: Buffer[], frames: Frame[]): Promise<Buffer> {
  const code = readFileSync(createRequire(import.meta.url).resolve("gifenc"), "utf8");
  await stage.evaluate((source) => {
    const module = { exports: {} };
    new Function("module", "exports", source)(module, module.exports);
    Object.assign(globalThis, { gifenc: module.exports });
  }, code);
  await stage.evaluate(() => Object.assign(globalThis, { shots: [] }));
  for (const picture of pictures) {
    await stage.evaluate((data) => {
      (globalThis as unknown as { shots: string[] }).shots.push(data);
    }, picture.toString("base64"));
  }
  const delays = frames.map(({ at }, index) => (frames[index + 1]?.at ?? at + 2500) - at);
  const encoded = await stage.evaluate(async (delays) => {
    type Pixels = Uint8ClampedArray;
    type Palette = number[][];
    const { shots, gifenc } = globalThis as unknown as {
      shots: string[];
      gifenc: {
        GIFEncoder(): {
          writeFrame(index: Uint8Array, w: number, h: number, options: object): void;
          finish(): void;
          bytes(): Uint8Array;
        };
        quantize(pixels: Pixels, colors: number): Palette;
        applyPalette(pixels: Pixels, palette: Palette): Uint8Array;
      };
    };
    const [width, height] = [960, 600];
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("No canvas");
    context.imageSmoothingQuality = "high";
    const read = async (shot: string): Promise<Pixels> => {
      const image = new Image();
      image.src = `data:image/jpeg;base64,${shot}`;
      await image.decode();
      context.drawImage(image, 0, 0, width, height);
      return context.getImageData(0, 0, width, height).data;
    };
    const middle = await read(shots[Math.floor(shots.length / 2)] as string);
    const palette = gifenc.quantize(middle, 127);
    const clear = palette.length;
    const gif = gifenc.GIFEncoder();
    let shown: Uint8Array | null = null;
    for (const [index, shot] of shots.entries()) {
      const now = gifenc.applyPalette(await read(shot), palette);
      const changed = shown ? now.map((value, i) => (value === shown?.[i] ? clear : value)) : now;
      gif.writeFrame(changed, width, height, {
        ...(index === 0 ? { palette: [...palette, [0, 0, 0]] } : {}),
        delay: delays[index],
        transparent: index > 0,
        transparentIndex: clear,
        dispose: 1,
      });
      shown = now;
    }
    gif.finish();
    let text = "";
    for (const byte of gif.bytes()) text += String.fromCharCode(byte);
    return btoa(text);
  }, delays);
  return Buffer.from(encoded, "base64");
}
