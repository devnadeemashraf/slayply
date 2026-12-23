import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildSite } from "./build.mjs";

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "src");
const out = buildSite(src, fs.mkdtempSync(path.join(os.tmpdir(), "slayply-site-")));
const read = (name) => fs.readFileSync(path.join(out, name), "utf8");
const pages = ["index.html", "privacy.html"];
// The only absolute links the site may carry: its own repository.
const REPO_URL = "https://github.com/devnadeemashraf/slayply/";

test("build copies every page, the stylesheets, the font and the film", () => {
  const files = [
    "style.css",
    "theme.css",
    "components.css",
    "media/demo.webm",
    "media/demo-panel.webm",
  ];
  for (const file of [...pages, ...files]) assert.ok(fs.existsSync(path.join(out, file)), file);
  for (const [, font] of read("theme.css").matchAll(/url\("([^"]+)"\)/g)) {
    assert.ok(fs.existsSync(path.join(out, font)), font);
  }
});

test("the site uses the same theme tokens as the side panel", () => {
  const tokens = fs.readFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), "../../packages/ui/src/theme.css"),
    "utf8",
  );
  assert.equal(read("theme.css"), tokens);
  for (const page of pages) {
    const html = read(page);
    assert.ok(html.indexOf('href="theme.css"') > -1, `${page} links theme.css`);
    assert.ok(html.indexOf('href="theme.css"') < html.indexOf('href="style.css"'), page);
  }
  // The page stylesheet must not redeclare colours of its own.
  assert.doesNotMatch(read("style.css"), /#[0-9a-f]{6}(?![0-9a-f])/i);
});

test("a rebuild removes stale files", () => {
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "slayply-site-"));
  fs.writeFileSync(path.join(target, "stale.html"), "x");
  buildSite(src, target);
  assert.equal(fs.existsSync(path.join(target, "stale.html")), false);
});

test("every local link and stylesheet points at a built file", () => {
  for (const page of pages) {
    for (const [, target] of read(page).matchAll(/(?:href|src|poster)="([^"#]+)"/g)) {
      if (/^[a-z]+:/i.test(target)) continue;
      assert.ok(fs.existsSync(path.join(out, target)), `${page} links to missing ${target}`);
    }
  }
});

test("pages load only the site's own script and no third-party resources", () => {
  for (const page of pages) {
    const html = read(page);
    assert.doesNotMatch(html, /<script(?![^>]*\ssrc="release\.js")/i, page);
    for (const [, target] of html.matchAll(/(?:href|src)="(https?:[^"]+)"/gi)) {
      assert.ok(target.startsWith(REPO_URL), `${page}: ${target}`);
    }
  }
});

test("the release script reads only GitHub's latest-release API and sets text, not markup", () => {
  const script = read("release.js");
  assert.deepEqual(
    [...script.matchAll(/https:\/\/[^\s"`]+/g)].map((m) => m[0].replace(/\$.*/, "")),
    [
      "https://api.github.com/repos/devnadeemashraf/slayply/releases/latest",
      "https://github.com/devnadeemashraf/slayply/releases/tag/",
    ],
  );
  assert.doesNotMatch(script, /innerHTML|insertAdjacentHTML|eval\(/);
  assert.match(script, /TAG\.test\(release\.tag_name\)/);
  assert.match(read("index.html"), /id="release-link"/);
});

test("privacy page states the key facts", () => {
  const text = read("privacy.html").replace(/\s+/g, " ");
  for (const phrase of [
    "only in your browser",
    "There is no Slayply server",
    "may train",
    "Never sent to the AI",
    "never presses submit",
    "no accounts",
  ]) {
    assert.ok(text.includes(phrase), `missing: ${phrase}`);
  }
});

test("install steps name the real build command and unpacked folder", () => {
  const html = read("index.html");
  assert.match(html, /pnpm exec turbo run build --filter=@slayply\/extension/);
  assert.match(html, /apps\/extension\/\.output\/chrome-mv3/);
});

test("the download button points at the stable release asset the workflow publishes", () => {
  const html = read("index.html");
  assert.ok(html.includes(`href="${REPO_URL}releases/latest/download/slayply-extension.zip"`));
});

test("the disclaimer covers affiliation, accuracy, costs and liability", () => {
  const text = read("index.html").replace(/\s+/g, " ");
  for (const phrase of [
    "as is",
    "Downloads are unsigned",
    "Not affiliated",
    "AI can be wrong",
    "charges on your API key",
    "not legal, career or professional advice",
    "not liable",
  ]) {
    assert.ok(text.includes(phrase), `missing: ${phrase}`);
  }
});

test("the film never plays by itself, and says its AI replies are scripted", () => {
  const html = read("index.html").replace(/\s+/g, " ");
  assert.doesNotMatch(html, /<video[^>]*\sautoplay/);
  assert.match(html, /replies are scripted for the film/);
});

test("nothing moves for someone who asked for less motion", () => {
  const rule = /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/.exec(
    read("style.css"),
  )?.[0];
  assert.match(rule ?? "", /scroll-behavior: auto/);
  assert.match(rule ?? "", /animation: none/);
});
