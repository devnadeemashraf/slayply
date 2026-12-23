import { readFileSync } from "node:fs";
import type { FillValue } from "@slayply/core";
import { type Browser, chromium, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FillFile, FrameScan } from "../src/page/agent.js";
import { bundleAgent } from "./bundle.js";

// Hand-made pages that copy the patterns found on live Greenhouse, Lever, Ashby, Workable, Gem,
// Personio and Teamtailor forms. A real browser is needed: the agent depends on layout and focus.

let browser: Browser;
let code: string;
beforeAll(async () => {
  [browser, code] = await Promise.all([chromium.launch(), bundleAgent()]);
});
afterAll(() => browser?.close());

async function openForm(name: string): Promise<{
  page: Page;
  scan: FrameScan;
  field: (label: string) => FrameScan["fields"][number];
  fill: (label: string, value: FillValue, file?: FillFile) => Promise<boolean>;
}> {
  const page = await browser.newPage();
  await page.route("**/*", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: readFileSync(new URL(`./forms/${name}.html`, import.meta.url)),
    }),
  );
  await page.goto("https://jobs.example.com/acme/1");
  await page.evaluate(code);
  const scan = await page.evaluate(() =>
    (globalThis.slayplyAgent as NonNullable<typeof slayplyAgent>).scan(),
  );
  const field = (label: string) => {
    const found = scan.fields.find((entry) => entry.label.startsWith(label));
    if (!found)
      throw new Error(
        `No field "${label}" in: ${scan.fields.map((entry) => entry.label).join(" | ")}`,
      );
    return found;
  };
  const fill = async (label: string, value: FillValue, file?: FillFile) => {
    const command = { ref: field(label).ref, value, ...(file ? { file } : {}) };
    const result = await page.evaluate(
      (c) => (globalThis.slayplyAgent as NonNullable<typeof slayplyAgent>).fill(c),
      command,
    );
    return result.ok;
  };
  return { page, scan, field, fill };
}

const text = (value: string): FillValue => ({ type: "text", text: value });
const choose = (...options: string[]): FillValue => ({ type: "choose", options });

describe("reading a form", () => {
  it("finds every question and none of the traps", async () => {
    const { scan, field } = await openForm("standard");
    expect(scan.fields.map(({ label, kind }) => `${kind}: ${label.slice(0, 40)}`)).toEqual([
      "text: Full name",
      "email: Email",
      "tel: Phone",
      "file: Resume/CV",
      "choice: Seniority",
      "choice: Can you work in our Berlin office?",
      "choices: Which clearances have you held?",
      "check: I agree to the privacy policy and to the",
      "check: By ticking this box I agree to receive t",
      "longtext: Why Acme?",
      "text: Current company",
    ]);
    expect(field("Seniority").options).toEqual(["Senior", "Mid-level"]);
    expect(field("Can you work").options).toEqual(["Yes", "No"]);
    expect(field("Which clearances").options).toEqual(["Secret", "Top Secret"]);
    expect(field("Why Acme?")).toMatchObject({ maxChars: 300, required: true });
    expect(
      scan.fields.filter(({ required }) => required).map(({ label }) => label.slice(0, 9)),
    ).toEqual(["Full name", "Email", "Resume/CV", "Can you w", "Why Acme?"]);
    expect(field("Current company").filled).toBe(true);
    expect(JSON.stringify(scan)).not.toContain("Northwind");
  });

  it("reads the job without the menu or the form", async () => {
    const { scan } = await openForm("standard");
    expect(scan.text).toContain("nine million shops");
    expect(scan.text).not.toMatch(/About|Submit|Seniority/);
    expect(scan.jsonLd).toHaveLength(1);
  });

  it("opens custom lists to learn their options, and leaves them closed", async () => {
    const { page, field } = await openForm("widgets");
    expect(field("Country").options).toEqual(["India +91", "Indonesia +62", "Germany +49"]);
    expect(field("Notice period")).toMatchObject({
      options: ["Now", "30 days", "60 days"],
      search: false,
    });
    expect(field("Where are you based?")).toMatchObject({
      options: [],
      search: true,
      required: true,
    });
    expect(field("Have you run")).toMatchObject({
      kind: "choice",
      options: ["Yes", "No"],
      required: true,
    });
    expect(await page.locator('[role="listbox"]').count()).toBe(0);
  });
});

describe("filling a form", () => {
  it("fills ordinary fields, and never submits", async () => {
    const { page, fill } = await openForm("standard");
    const file = {
      name: "asha-rao.pdf",
      type: "application/pdf",
      base64: Buffer.from("%PDF-1.4").toString("base64"),
    };
    expect(await fill("Full name", text("Asha Rao"))).toBe(true);
    expect(await fill("Phone", text("+91 98765 43210"))).toBe(true);
    expect(await fill("Seniority", choose("mid-level"))).toBe(true);
    expect(await fill("Can you work", choose("Yes"))).toBe(true);
    expect(await fill("Which clearances", choose("Secret", "Top Secret"))).toBe(true);
    expect(await fill("I agree", { type: "check", on: true })).toBe(true);
    expect(await fill("Why Acme?", text("Billing.\nOn Postgres."))).toBe(true);
    expect(await fill("Resume/CV", { type: "file" }, file)).toBe(true);
    expect(
      await page.evaluate(() => {
        const el = (id: string) => document.getElementById(id) as HTMLInputElement;
        return [
          el("name").value,
          el("level").value,
          el("c1").checked,
          el("why").value,
          el("resume").files?.[0]?.name,
          (globalThis as { submitted?: boolean }).submitted,
        ];
      }),
    ).toEqual(["Asha Rao", "m", true, "Billing.\nOn Postgres.", "asha-rao.pdf", undefined]);
  });

  it("reports an option that is not on the list instead of picking another", async () => {
    const { fill } = await openForm("standard");
    expect(await fill("Seniority", choose("Principal"))).toBe(false);
  });

  it("works custom lists, toggle buttons and boxes that manage their own state", async () => {
    const { page, fill } = await openForm("widgets");
    expect(await fill("Country", choose("India +91"))).toBe(true);
    expect(await fill("Where are you based?", choose("Pune, India"))).toBe(true);
    expect(await fill("Have you run", choose("Yes"))).toBe(true);
    expect(await fill("Notice period", choose("60 days"))).toBe(true);
    expect(await fill("Preferred name", text("Asha"))).toBe(true);
    expect(await fill("Current location", text("London, United Kingdom"))).toBe(true);
    expect(await page.locator("#reacty").inputValue()).toBe("Asha");
    expect(await page.locator("#place").inputValue()).toBe("London, Greater London, England, GBR");
    expect(await page.locator('[aria-pressed="true"]').innerText()).toBe("Yes");
  });

  it("undoes only what it filled", async () => {
    const { page, fill } = await openForm("standard");
    await fill("Full name", text("Asha Rao"));
    await fill("Can you work", choose("Yes"));
    await fill("Seniority", choose("Senior"));
    await page.evaluate(() => (globalThis.slayplyAgent as NonNullable<typeof slayplyAgent>).undo());
    expect(await page.locator("#name").inputValue()).toBe("");
    expect(await page.locator("#level").inputValue()).toBe("");
    expect(await page.locator("input[name=office]:checked").count()).toBe(0);
    expect(await page.locator("#old").inputValue()).toBe("Northwind");
  });

  it("finds a field again after the page redraws it", async () => {
    const { page, fill } = await openForm("standard");
    await page.evaluate(() => {
      const el = document.getElementById("name") as HTMLElement;
      el.replaceWith(el.cloneNode(true));
    });
    expect(await fill("Full name", text("Asha Rao"))).toBe(true);
    expect(await page.locator("#name").inputValue()).toBe("Asha Rao");
  });
});
