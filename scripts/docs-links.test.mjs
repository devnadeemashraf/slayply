import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const inFolder = (folder) =>
  fs
    .readdirSync(path.join(root, folder))
    .filter((name) => name.endsWith(".md"))
    .map((name) => path.posix.join(folder, name));
const documents = [...inFolder("."), ...inFolder("docs"), ...inFolder("docs/adr")];

test("every link from one document to another file leads somewhere", () => {
  for (const document of documents) {
    const text = fs.readFileSync(path.join(root, document), "utf8");
    for (const [, link] of text.matchAll(/(?:\]\(|(?:src|href)=")([^)"\s]+)/g)) {
      if (/^(https?:|mailto:|#)/.test(link)) continue;
      const target = path.join(root, path.dirname(document), link.split("#")[0]);
      assert.ok(fs.existsSync(target), `${document} links to ${link}`);
    }
  }
});
