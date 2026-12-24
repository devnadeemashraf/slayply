import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUNDLED, licences } from "../licences.js";

const dependenciesOf = (path: string): string[] =>
  Object.keys(
    JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")).dependencies ?? {},
  ).filter((name) => !name.startsWith("@slayply/"));

describe("licences that ship with the extension", () => {
  it("cover every package the extension depends on", () => {
    const needed = [
      "../package.json",
      "../../../packages/core/package.json",
      "../../../packages/providers/package.json",
      "../../../packages/ui/package.json",
    ].flatMap(dependenciesOf);
    expect(BUNDLED).toEqual(expect.arrayContaining(needed));
  });

  it("carry the full texts, including pdf.js's Apache licence and both typefaces", () => {
    const text = licences();
    for (const name of [...BUNDLED, "Figtree", "Lilita One"]) expect(text).toContain(name);
    expect(text).toMatch(/pdfjs-dist [\d.]+ \(Apache-2\.0\)\s+Apache License/);
    expect(text).toContain("SIL OPEN FONT LICENSE");
    expect(text).toContain("Nadeem Ashraf");
  });
});
