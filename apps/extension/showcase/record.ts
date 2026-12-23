import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "playwright-core";
import { it } from "vitest";
import { openPanel } from "../e2e/open-panel.js";
import { finishSetup } from "../e2e/setup.js";

// Records the pictures in the README, the site and the store listing. Everything on screen is the
// built extension running on the made-up form in e2e/forms, with scripted replies in place of an AI.
//   pnpm --filter @slayply/extension run build && pnpm showcase

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const DOCS = at("../../../docs/media/");
const SITE = at("../../site/src/media/");
const FPS = 10;
const VIEW = { job: { width: 899, height: 756 }, panel: { width: 381, height: 756 } };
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
  const sharpPanel = async (format: "png" | "jpeg") => {
    const clip = { x: 0, y: 0, ...VIEW.panel, scale: 2 };
    const { data } = await browser.send("Page.captureScreenshot", { format, clip });
    return Buffer.from(data, "base64");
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
    await panel.getByRole("button", { name: "Stop" }).waitFor();
    while (await panel.getByRole("button", { name: "Stop" }).isVisible()) await film(300);
    await film(1800, { x: 1010, y: 520 });
    const still = frames.length - 1;
    writeFileSync(join(SITE, "demo-panel.png"), await sharpPanel("png"));

    const reply = panel.getByLabel("Your answer").first();
    await reply.click();
    await reply.pressSequentially("30 days", { delay: 0 });
    await lookAt("#notice");
    await film(900, { x: 985, y: 575 });
    await panel.getByRole("button", { name: "Fill it in" }).first().click();
    await film(1500);
    await job.evaluate(() => {
      (window as { goal?: number }).goal = document.body.scrollHeight;
    });
    await film(2600, { x: 330, y: 700 });

    // Other parts of the panel. Taken first: opening another tab moves the panel on to that tab.
    const stills = new Map<string, Buffer>();
    const answer = await panel.evaluate(() => {
      const row = [...document.querySelectorAll(".row")].find((el) =>
        el.textContent?.includes("Why do you want to work"),
      );
      row?.querySelector("button")?.click();
      return `[id="${row?.id}"]`;
    });
    await panel.setViewportSize({ width: 381, height: 1700 });
    await panel.waitForTimeout(400);
    writeFileSync(join(SITE, "answer.png"), await panel.locator(answer).screenshot());
    await panel.setViewportSize(VIEW.panel);
    await panel.locator(answer).evaluate((row) => row.scrollIntoView({ block: "start" }));
    for (const [tab, name] of [
      ["Apply", "store-2-answer.png"],
      ["Profile", "store-3-profile.png"],
      ["Jobs", "store-4-jobs.png"],
    ] as const) {
      await panel.getByRole("tab", { name: tab }).click();
      await panel.waitForTimeout(400);
      stills.set(name, await panel.screenshot());
    }

    const stage = await context.newPage();
    const icon = readFileSync(at("../public/icon/128.png")).toString("base64");
    await stage.setViewportSize({ width: 1280, height: 800 });
    await stage.setContent(
      readFileSync(at("./stage.html"), "utf8").replace("ICON", `data:image/png;base64,${icon}`),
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
    const poster = await compose(frames[still] as Frame, "png", false);
    writeFileSync(join(SITE, "demo.png"), poster);
    writeFileSync(join(DOCS, "store-1-filled.png"), poster);

    for (const [name, picture] of stills) {
      const beside = { ...(frames[still] as Frame), panel: picture.toString("base64") };
      writeFileSync(join(DOCS, name), await compose(beside, "png", false));
    }
    console.log(`${frames.length} frames, ${(clock / 1000).toFixed(1)} s`);
  } finally {
    await run.close();
  }
}, 180_000);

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
