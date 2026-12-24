#!/usr/bin/env node
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const DEFAULT_DIR = "apps/site/dist";
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
};

/** Serves the built files the way the host does. A page opened from disk cannot preload its fonts. */
async function serve(siteDir) {
  const root = path.resolve(siteDir);
  const server = http.createServer((request, response) => {
    const name = new URL(request.url, "http://localhost").pathname.replace(/\/$/, "/index.html");
    const file = path.join(root, name);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) {
      response.writeHead(404).end();
      return;
    }
    const type = TYPES[path.extname(file)] ?? "application/octet-stream";
    response.writeHead(200, { "Content-Type": type }).end(fs.readFileSync(file));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server;
}

/** Opens the built landing page in Chromium, follows the privacy link and returns what it saw. */
export async function runSiteSmoke(siteDir) {
  if (!fs.existsSync(path.join(siteDir, "index.html"))) {
    throw new Error(`${siteDir}/index.html not found; build the site first`);
  }
  const server = await serve(siteDir);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    // The page asks GitHub for the newest release. CI must not depend on a live, rate-limited API.
    await page.route("https://api.github.com/**", (route) =>
      route.fulfill({ json: { tag_name: "v9.9.9" } }),
    );
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("requestfailed", (request) => {
      // A video that loads only its first part drops the rest of the request on purpose.
      if (request.resourceType() === "media") return;
      errors.push(`failed: ${request.url()}`);
    });
    page.on("response", (response) => {
      if (response.status() >= 400) errors.push(`${response.status()}: ${response.url()}`);
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    const heading = await page.locator("h1").textContent();
    // Finishing the sticker page is the one thing on the site that needs its script.
    for (const button of await page.locator("#album button").all()) await button.click();
    const album = await page.locator("#count").textContent();
    await page.getByRole("link", { name: "Privacy details" }).click();
    await page.waitForURL(/privacy\.html$/);
    const privacyHeading = await page.locator("h1").textContent();
    return { heading, album, privacyHeading, errors };
  } finally {
    await browser.close();
    server.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await runSiteSmoke(process.argv[2] ?? DEFAULT_DIR);
    console.log(`landing page: "${result.heading}"; privacy page: "${result.privacyHeading}"`);
    if (!result.album.startsWith("All 12 in")) result.errors.push(`album: ${result.album}`);
    if (result.privacyHeading !== "Privacy" || result.errors.length > 0) {
      console.error(`site smoke failed: ${result.errors.join("; ") || "privacy page not reached"}`);
      process.exit(1);
    }
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
