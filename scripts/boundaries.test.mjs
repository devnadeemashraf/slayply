import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// The layers in docs/ARCHITECTURE.md. A file may import from its own folder and from those listed.
const root = fileURLToPath(new URL("..", import.meta.url));
const APP = "apps/extension/src";
const PACKAGES = {
  "packages/core/src": ["zod"],
  "packages/providers/src": [],
  "packages/ui/src": ["react"],
};
const FOLDERS = {
  data: [],
  page: [],
  ai: ["data"],
  panel: ["data", "page"],
  "features/apply": ["data", "page", "panel"],
  "features/home": ["ai", "data", "panel"],
  "features/jobs": ["data", "panel"],
  "features/profile": ["ai", "data", "panel"],
  "features/settings": ["ai", "data", "panel"],
  "features/setup": ["ai", "data", "panel", "features/profile", "features/settings"],
};

function sources(folder) {
  return fs
    .readdirSync(path.join(root, folder), { recursive: true })
    .map((name) => `${folder}/${String(name).replaceAll("\\", "/")}`)
    .filter((name) => /\.tsx?$/.test(name) && !/\.test\.|fixtures/.test(name));
}

function importsOf(file) {
  const text = fs.readFileSync(path.join(root, file), "utf8");
  return [...text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*"([^"]+)"/g)].map(([, name]) => name);
}

for (const [folder, allowed] of Object.entries(PACKAGES)) {
  test(`${folder} imports only itself${allowed.map((name) => ` and ${name}`).join("")}`, () => {
    const files = sources(folder);
    assert.ok(files.length > 0);
    for (const file of files) {
      for (const name of importsOf(file)) {
        assert.ok(name.startsWith("./") || allowed.includes(name), `${file} imports ${name}`);
      }
    }
  });
}

for (const [folder, allowed] of Object.entries(FOLDERS)) {
  test(`${folder} stays inside its layer`, () => {
    const files = sources(`${APP}/${folder}`);
    assert.ok(files.length > 0);
    for (const file of files) {
      for (const name of importsOf(file)) {
        if (!name.startsWith(".")) continue;
        const target = path.posix.relative(APP, path.posix.join(path.posix.dirname(file), name));
        // Files directly under src/ hold constants that anyone may read.
        const ok =
          !target.includes("/") ||
          [folder, ...allowed].some((layer) => target.startsWith(`${layer}/`));
        assert.ok(ok, `${file} imports ${target}`);
      }
    }
  });
}
