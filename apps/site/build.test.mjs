import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { buildSite, SITE_URL } from "./build.mjs";

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "src");
const out = buildSite(src, fs.mkdtempSync(path.join(os.tmpdir(), "slayply-site-")));
const read = (name) => fs.readFileSync(path.join(out, name), "utf8");
const pages = [
  "index.html",
  "install.html",
  "supported-sites.html",
  "job-application-questions.html",
  "privacy.html",
  "404.html",
];
const listed = pages.filter((page) => page !== "404.html");
const addressOf = (page) => (page === "index.html" ? SITE_URL : SITE_URL + page);
const factsIn = (page) => {
  const [, json] = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(read(page)) ?? [];
  return JSON.parse(json ?? "null");
};
// The only outside links the site may carry: its own repository.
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
    for (const [, target] of read(page).matchAll(/(?:href|src|poster)="([^"]+)"/g)) {
      if (/^[a-z]+:/i.test(target) || target === "/") continue;
      const [file, id] = target.split("#");
      assert.ok(fs.existsSync(path.join(out, file)), `${page} links to missing ${target}`);
      if (id) assert.ok(read(file || page).includes(`id="${id}"`), `${page}: no ${target}`);
    }
  }
});

test("pages load only the site's own scripts and no third-party resources", () => {
  for (const page of pages) {
    // Structured data is read by search engines and never run.
    const html = read(page).replace(/<script type="application\/ld\+json">.*?<\/script>/, "");
    assert.doesNotMatch(
      html,
      /<script(?! src="(?:release|album|page|visits)\.js" defer><\/script>)/i,
      page,
    );
    for (const [tag, target] of html.matchAll(/<[^>]*?(?:href|src)="(https?:[^"]+)"/gi)) {
      const isOwnAddress = tag.includes('rel="canonical"') && target === addressOf(page);
      assert.ok(isOwnAddress || target.startsWith(REPO_URL), `${page}: ${target}`);
    }
  }
  for (const script of ["album.js", "page.js", "visits.js"]) {
    assert.doesNotMatch(read(script), /innerHTML|insertAdjacentHTML|eval\(|fetch\(/, script);
  }
});

test("every page has its own title, description and address for search engines", () => {
  const seen = new Set();
  for (const page of listed) {
    const html = read(page);
    const title = /<title>(.*?)<\/title>/.exec(html)?.[1] ?? "";
    const description = /<meta name="description" content="(.*?)" \/>/.exec(html)?.[1] ?? "";
    assert.ok(title.length >= 30 && title.length <= 75, `${page} title: ${title.length}`);
    assert.ok(
      description.length >= 110 && description.length <= 175,
      `${page} description: ${description.length}`,
    );
    assert.equal(seen.has(title) || seen.has(description), false, page);
    seen.add(title).add(description);
    assert.equal([...html.matchAll(/<h1[\s>]/g)].length, 1, `${page} has one h1`);
    assert.ok(html.includes(`<link rel="canonical" href="${addressOf(page)}" />`), page);
    assert.doesNotMatch(html, /\{\{|undefined/, page);
  }
});

test("the sitemap lists every page but the error page, which stays out of search", () => {
  const urls = [...read("sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => url);
  assert.deepEqual(urls.sort(), listed.map(addressOf).sort());
  assert.match(read("404.html"), /<meta name="robots" content="noindex" \/>/);
  assert.ok(read("robots.txt").includes(`Sitemap: ${SITE_URL}sitemap.xml`));
});

test("structured data repeats what the page says and claims no ratings", () => {
  const graph = factsIn("index.html")["@graph"];
  const find = (type) => graph.find((item) => item["@type"] === type);
  const app = find("SoftwareApplication");
  assert.equal(app.offers.price, 0);
  assert.equal(app.featureList.length, 5);
  const text = read("index.html").replace(/\s+/g, " ");
  const asked = find("FAQPage").mainEntity;
  assert.equal(asked.length, [...text.matchAll(/<details class="ask">/g)].length);
  for (const { name, acceptedAnswer } of asked) {
    assert.ok(text.includes(name), name);
    assert.ok(text.includes(acceptedAnswer.text), name);
  }
  for (const picture of [...app.screenshot, find("VideoObject").contentUrl]) {
    assert.ok(fs.existsSync(path.join(out, picture.slice(SITE_URL.length))), picture);
  }
  for (const page of listed) {
    assert.doesNotMatch(
      JSON.stringify(factsIn(page)),
      /aggregateRating|ratingValue|"review"/,
      page,
    );
  }
});

test("every picture reserves the room it needs", () => {
  const sizeOf = (file) => {
    const bytes = fs.readFileSync(path.join(out, file));
    assert.equal(bytes.toString("latin1", 12, 16), "VP8X", file);
    return [1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3)];
  };
  const pattern = /(?:src|poster)="(media\/[^"]+\.webp)" width="(\d+)" height="(\d+)"/g;
  const found = [...read("index.html").matchAll(pattern)];
  assert.equal(found.length, 7);
  for (const [, file, width, height] of found) {
    assert.deepEqual([Number(width), Number(height)], sizeOf(file), file);
  }
});

test("the release script reads only this repository on GitHub and sets text, not markup", () => {
  const script = read("release.js");
  assert.deepEqual(
    [...script.matchAll(/https:\/\/[^\s"`]+/g)].map((m) => m[0].replace(/\$.*/, "")),
    [
      "https://api.github.com/repos/devnadeemashraf/slayply",
      "https://github.com/devnadeemashraf/slayply/releases/tag/",
    ],
  );
  assert.doesNotMatch(script, /innerHTML|insertAdjacentHTML|eval\(/);
  assert.match(script, /TAG\.test\(newest\?\.tag_name\)/);
  assert.match(read("index.html"), /id="release-link"/);
});

test("visits are counted only on the live site, and never for someone who asked not to be", () => {
  const visitOn = (hostname, browser = {}, page = {}) => {
    const sent = [];
    const navigator = { sendBeacon: (url) => sent.push(new URL(url)), ...browser };
    const document = {
      title: "Privacy",
      referrer: "https://example.com/",
      querySelector: () => ({ href: `${SITE_URL}privacy.html` }),
      addEventListener: (_, run) => sent.push(run),
      ...page,
    };
    const location = { hostname, search: "?utm_source=x" };
    vm.runInNewContext(read("visits.js"), {
      navigator,
      document,
      location,
      screen: { width: 1440 },
      URL,
      URLSearchParams,
    });
    return sent;
  };
  const host = new URL(SITE_URL).hostname;
  const [visit, ...rest] = visitOn(host);
  assert.equal(rest.length, 0);
  assert.equal(visit.origin + visit.pathname, "https://slayply.goatcounter.com/count");
  assert.equal(visit.searchParams.get("p"), "/privacy.html");
  assert.deepEqual([...visit.searchParams.keys()], ["p", "t", "r", "q", "s", "rnd"]);
  assert.equal(visitOn("localhost").length, 0);
  assert.equal(visitOn(host, { doNotTrack: "1" }).length, 0);
  assert.equal(visitOn(host, { globalPrivacyControl: true }).length, 0);
  assert.equal(visitOn(host, { webdriver: true }).length, 0);
  assert.equal(typeof visitOn(host, {}, { prerendering: true })[0], "function");
  assert.doesNotMatch(read("visits.js"), /cookie =|localStorage|sessionStorage/);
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
    "GoatCounter",
    "Do Not Track",
  ]) {
    assert.ok(text.includes(phrase), `missing: ${phrase}`);
  }
});

test("install steps name the real build command and unpacked folder", () => {
  const html = read("install.html");
  assert.match(html, /pnpm exec turbo run build --filter=@slayply\/extension/);
  assert.match(html, /apps\/extension\/\.output\/chrome-mv3/);
});

test("the download button points at the stable release asset the workflow publishes", () => {
  for (const page of ["index.html", "install.html"]) {
    const link = `href="${REPO_URL}releases/latest/download/slayply-extension.zip"`;
    assert.ok(read(page).includes(link), page);
  }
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
  // Without the script the browser's own controls are the only way to play it.
  assert.equal([...html.matchAll(/<video[^>]*\scontrols/g)].length, 2);
  assert.match(html, /replies are scripted for the film/);
});

test("nothing moves for someone who asked for less motion", () => {
  const rule = /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/.exec(
    read("style.css"),
  )?.[0];
  assert.match(rule ?? "", /scroll-behavior: auto/);
  assert.match(rule ?? "", /animation: none/);
});
