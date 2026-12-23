import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast.js";
import { DEFAULT_THEME, isTheme, THEMES } from "./themes.js";

const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
const theme = read("./theme.css");
const components = read("./components.css");

/** Custom properties declared in the first block whose selector contains `selector`. */
function tokensOf(selector: string): Record<string, string> {
  const start = theme.indexOf(selector);
  if (start < 0) throw new Error(`no block for ${selector}`);
  const block = theme.slice(theme.indexOf("{", start) + 1, theme.indexOf("}", start));
  return Object.fromEntries(
    [...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [match[1], match[2]?.trim()]),
  );
}

// [foreground, background, minimum ratio]: 4.5 for text, 3 for focus rings and control borders.
const PAIRS: [string, string, number][] = [
  ["--shell-ink", "--shell", 4.5],
  ["--shell-tab-ink", "--shell-tab", 4.5],
  ["--page-ink", "--page", 4.5],
  ["--page-muted", "--page", 4.5],
  ["--page-line", "--page", 3],
  ["--held", "--page", 3],
  ["--focus", "--page", 3],
  ["--ink", "--bg", 4.5],
  ["--ink", "--surface", 4.5],
  ["--ink", "--surface-2", 4.5],
  ["--ink", "--mark", 4.5],
  ["--ink", "--held-soft", 4.5],
  ["--ink-muted", "--bg", 4.5],
  ["--ink-muted", "--surface", 4.5],
  ["--ink-muted", "--surface-2", 4.5],
  ["--ink-muted", "--held-soft", 4.5],
  ["--accent-ink", "--accent", 4.5],
  ["--accent-ink", "--accent-hover", 4.5],
  ["--held", "--bg", 4.5],
  ["--held", "--surface", 4.5],
  ["--held", "--held-soft", 4.5],
  ["--held-ink", "--held", 4.5],
  ["--focus", "--bg", 3],
  ["--focus", "--held-soft", 3],
  ["--control", "--bg", 3],
  ["--control", "--held-soft", 3],
];

describe("themes", () => {
  it("follows the system unless told otherwise", () => {
    expect([...THEMES]).toEqual(["auto", "light", "dark"]);
    expect(DEFAULT_THEME).toBe("auto");
    expect(isTheme("dark")).toBe(true);
    expect(isTheme("neon")).toBe(false);
  });

  it("declares dark the same way for the system setting and for a forced choice", () => {
    expect(tokensOf('html:not([data-theme="light"])')).toEqual(tokensOf('html[data-theme="dark"]'));
  });

  it("gives the website the panel's own album colours, with readable ink on them", () => {
    const site = tokensOf("html {");
    const panel = tokensOf('html[data-theme="light"]');
    for (const [album, name] of [
      ["--album", "--shell"],
      ["--album-ink", "--shell-ink"],
      ["--album-page", "--page"],
      ["--album-page-ink", "--page-ink"],
      ["--album-need", "--held"],
      ["--album-need-soft", "--held-soft"],
    ] as const) {
      expect(site[album], album).toBe(panel[name]);
    }
    for (const [ink, ground] of [
      ["--album-ink", "--album"],
      ["--album-page-ink", "--album-page"],
      ["--album-page-ink", "--album-sun"],
      // Selected text on the album's own colours.
      ["--album-ink", "--album-page-ink"],
      ["--album-need", "--album-need-soft"],
    ] as const) {
      expect(contrastRatio(site[ink] ?? "", site[ground] ?? ""), ground).toBeGreaterThan(4.5);
    }
  });

  it("keeps small print readable on every sticker, and the big shout on the orange one", () => {
    const {
      "--sticker-ink": white = "",
      "--sticker-you-ink": deep = "",
      ...all
    } = tokensOf("html {");
    for (const name of ["profile", "written", "saved", "page"]) {
      expect(contrastRatio(white, all[`--sticker-${name}`] ?? ""), name).toBeGreaterThan(4.5);
    }
    expect(contrastRatio(deep, all["--sticker-you"] ?? "")).toBeGreaterThan(4.5);
    expect(contrastRatio(white, all["--sticker-need"] ?? "")).toBeGreaterThan(3);
  });

  it("gives dark every token light has", () => {
    expect(Object.keys(tokensOf('html[data-theme="dark"]'))).toEqual(
      Object.keys(tokensOf('html[data-theme="light"]')),
    );
  });

  describe.each(["light", "dark"])("%s", (name) => {
    const tokens = tokensOf(`html[data-theme="${name}"]`);
    it.each(PAIRS)("%s on %s is at least %s:1", (foreground, background, minimum) => {
      expect(
        contrastRatio(tokens[foreground] ?? "", tokens[background] ?? ""),
      ).toBeGreaterThanOrEqual(minimum);
    });
  });
});

describe("motion", () => {
  it("collapses every duration when the person asks for less motion", () => {
    const durations = Object.keys(tokensOf("html {")).filter((name) => name.startsWith("--dur"));
    const reduced = theme.slice(theme.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(durations.length).toBeGreaterThan(0);
    for (const name of durations) expect(reduced).toContain(`${name}: 0.01ms`);
  });

  it("never writes a duration in a component, so that setting reaches it", () => {
    const timed = components.match(/(?:transition|animation)[\w-]*\s*:[^;]+;/g) ?? [];
    expect(timed.length).toBeGreaterThan(0);
    for (const declaration of timed) expect(declaration).not.toMatch(/\d+(\.\d+)?m?s\b/);
  });
});
