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

async function openForm(
  name: string,
  url = "https://jobs.example.com/acme/1",
  posting?: string,
): Promise<{
  page: Page;
  scan: FrameScan;
  field: (label: string) => FrameScan["fields"][number];
  fill: (label: string, value: FillValue, file?: FillFile) => Promise<boolean>;
}> {
  const page = await browser.newPage();
  await page.route("**/*", (route) =>
    route.fulfill({
      contentType: "text/html",
      body:
        posting && route.request().url() === "https://www.linkedin.com/jobs/view/42/"
          ? posting
          : readFileSync(new URL(`./forms/${name}.html`, import.meta.url)),
    }),
  );
  await page.goto(url);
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

describe.concurrent("reading a form", () => {
  it("does not use an application or a rich draft as job text", async () => {
    const { page, scan } = await openForm("no-posting");
    expect(scan.text).not.toContain("Private draft");
    expect(scan.text).not.toContain("Personal details");
    expect(scan.fields.map((f) => f.help).join(" ")).not.toContain("Private draft");
    await page.close();
  });
  it("keeps work history cards read-only and recognizes them without a form", async () => {
    const { page, scan } = await openForm("work-card", "https://www.linkedin.com/jobs/view/42/");
    expect(scan.fields).toEqual([]);
    expect(scan.historyCard).toBe(true);
    expect(scan.text).not.toContain("Private draft");
    expect(await page.locator("body").getAttribute("data-edited")).toBeNull();
    await page.close();
  });
  it("keeps nested editors, custom checkboxes and asynchronous options scoped to the top dialog", async () => {
    const { page, scan, field, fill } = await openForm("popup");
    expect(scan.fields.map((f) => f.label)).toEqual([
      "Tools you use",
      "Preferred stack",
      "Why work here?",
      "Preferred schedule",
    ]);
    expect(field("Tools").options).toEqual(["Go", "Rust"]);
    expect(await fill("Tools", choose("Rust"))).toBe(true);
    expect(field("Preferred stack").options).toEqual(["Node", "Java"]);
    expect(await fill("Preferred schedule", choose("Evenings"))).toBe(false);
    await page.locator("label[for=story]").evaluate((el) => {
      el.textContent = "What did you build?";
    });
    expect(await fill("Why work", text("Stale answer"))).toBe(false);
    expect(await page.locator("#story").inputValue()).toBe("");
    await page.close();
  });
  it("reads structured descriptions from a separate posting without reading application data", async () => {
    const { page, scan } = await openForm(
      "steps",
      "https://www.linkedin.com/jobs/view/42/apply/",
      '<script type="application/ld+json">' +
        JSON.stringify({
          "@graph": [
            {
              "@type": "JobPosting",
              description: "<p>" + "Maintain databases. ".repeat(16) + "</p>",
            },
          ],
        }) +
        "</script><form>Private draft</form>",
    );
    expect(scan.text).toContain("Maintain databases.");
    expect(scan.text).not.toContain("Private draft");
    await page.close();
  });
  it("recovers a separate posting on direct apply and refuses writes into a new step", async () => {
    const { page, scan, fill } = await openForm(
      "steps",
      "https://www.linkedin.com/jobs/view/42/apply/?trackingId=test",
      "<title>Engineer | Example | LinkedIn</title><h2>About the job</h2><div><ul><li>" +
        "Own billing reliability. ".repeat(14) +
        "</li></ul></div><h2>More jobs</h2><p>Other company</p>",
    );
    expect(scan.title).toBe("Engineer | Example | LinkedIn");
    expect(scan.text).toContain("Own billing reliability");
    expect(scan.text).not.toContain("Other company");
    expect(
      await page.evaluate(() => performance.getEntriesByType("resource").length),
    ).toBeGreaterThan(0);
    await page.locator("progress").evaluate((el) => el.setAttribute("value", "3"));
    expect(await fill("Cover letter", text("Out of date"))).toBe(false);
    await page.close();
  });
  it("reads complete labels and accessible rich editors on other sites", async () => {
    const { page, field, fill } = await openForm("editors");
    expect(field("Describe a failure").label).toBe(
      "Describe a failure. How did you measure recovery?",
    );
    expect(field("How do you test").kind).toBe("longtext");
    expect(field("Describe your approach").kind).toBe("longtext");
    expect(await fill("How do you test", text("Check migrations."))).toBe(true);
    expect(await page.locator("[contenteditable]").innerText()).toBe("Check migrations.");
    await page.close();
  });
  it("keeps Easy Apply questions and all their selectable answers inside the active modal", async () => {
    const { page, scan, field, fill } = await openForm(
      "easy-apply",
      "https://www.linkedin.com/jobs/view/123",
    );
    expect(scan.fields.map((f) => f.label)).toEqual([
      "How do you approach a difficulty?",
      "What job do you prefer?",
      "Work style",
      "Phone country code",
      "Email address",
      "Describe your agent. How did you recover from errors?",
      "Describe an incident",
      "Design a registry",
    ]);
    expect(scan.text).not.toContain("Private example");
    expect(field("How do").options).toEqual([
      "Think it through",
      "Take a break",
      "Try different solutions",
    ]);
    expect(field("What job").options).toEqual(["Flexible", "Stable"]);
    expect(field("Work style").options).toEqual(["Solo", "Together"]);
    expect(field("Phone country")).toMatchObject({
      filled: false,
      options: ["France (+33)", "India (+91)"],
    });
    expect(field("Email address").filled).toBe(true);
    expect(field("Design").filled).toBe(true);
    expect(await fill("How do", choose("Try different solutions"))).toBe(true);
    expect(await fill("What job", choose("Stable"))).toBe(true);
    expect(await fill("Work style", choose("Together"))).toBe(true);
    expect(await fill("Phone country", choose("India (+91)"))).toBe(true);
    expect(await fill("Describe your", text("I used retries."))).toBe(true);
    expect(await page.locator("input:checked").count()).toBe(2);
    expect(await page.locator("#agent").inputValue()).toBe("I used retries.");
    expect(await page.locator("textarea").last().inputValue()).toBe("Existing draft");
    await page
      .locator(".jobs-easy-apply-modal")
      .last()
      .evaluate((el) => el.setAttribute("aria-hidden", "true"));
    expect(await fill("Describe an incident", text("Late answer"))).toBe(false);
    await page.close();
  });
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

describe.concurrent("sites with their own way of doing things", () => {
  const WORKDAY =
    "https://acme.wd5.myworkdayjobs.com/en-US/Careers/job/Pune/Engineer_R1/apply/applyManually";

  it("works a Workday page: its lists, its search box and its three-part date", async () => {
    const { page, scan, field, fill } = await openForm("workday", WORKDAY);
    expect(scan.stage).toBe("form");
    expect(scan.fields.map(({ label, kind }) => `${kind}: ${label}`)).toEqual([
      "choice: How Did You Hear About Us?",
      "choice: Country",
      "text: First Name",
      "choice: Have you worked for us before?",
      "date: When could you start?",
    ]);
    expect(field("Country").options).toEqual(["Germany", "India", "Indonesia"]);
    expect(await fill("Country", choose("India"))).toBe(true);
    expect(await fill("How Did You Hear", choose("LinkedIn"))).toBe(true);
    expect(await fill("Have you worked", choose("No"))).toBe(true);
    expect(await fill("When could you start", text("2027-02-01"))).toBe(true);
    expect(await fill("When could you start", text("in two weeks"))).toBe(false);
    expect(
      await page.evaluate(() => [
        document.getElementById("country--country")?.textContent,
        document.querySelector('[data-automation-id="selectedItem"]')?.textContent,
        ...["mm", "dd", "yyyy"].map(
          (id) => (document.getElementById(id) as HTMLInputElement).value,
        ),
        (globalThis as { submitted?: boolean }).submitted,
      ]),
    ).toEqual(["India", "LinkedIn", "02", "01", "2027", undefined]);
  });

  it("knows a sign-in page and leaves it alone", async () => {
    const { scan } = await openForm("sign-in", WORKDAY);
    expect(scan.stage).toBe("sign-in");
  });

  it("on LinkedIn, reads the job and the open Easy Apply window, and nothing else", async () => {
    const { page, scan, fill } = await openForm(
      "linkedin",
      "https://www.linkedin.com/jobs/view/42/?open=1",
    );
    expect(scan.stage).toBe("form");
    expect(scan.fields.map(({ label }) => label)).toEqual([
      "Mobile phone number",
      "How many years of experience do you have with Postgres?",
    ]);
    expect(scan.text).toContain("claims pipeline");
    expect(scan.text).not.toContain("Other Company");
    expect(await fill("Mobile", text("98765 43210"))).toBe(true);
    expect(
      await page.evaluate(() => (globalThis as { submitted?: boolean }).submitted),
    ).toBeUndefined();
  });

  it("on LinkedIn, finds no fields while Easy Apply is closed", async () => {
    const { scan } = await openForm("linkedin", "https://www.linkedin.com/jobs/view/42/");
    expect(scan.fields).toEqual([]);
  });
});

describe.concurrent("filling a form", () => {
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
    expect(await fill("Cover note", text("Dear Acme,\n\nHello.\n\nBest,\nAsha"))).toBe(true);
    expect((await page.locator('[role="textbox"]').innerText()).split(/\n+/)).toEqual([
      "Dear Acme,",
      "Hello.",
      "Best,",
      "Asha",
    ]);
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

  it("leaves alone what the person types while an answer is still being written", async () => {
    const { page, field } = await openForm("standard");
    const send = (label: string, value: FillValue, own?: boolean) =>
      page.evaluate((c) => (globalThis.slayplyAgent as NonNullable<typeof slayplyAgent>).fill(c), {
        ref: field(label).ref,
        value,
        ...(own ? { own } : {}),
      });
    await page.locator("#why").click();
    await page.keyboard.type("My own words");
    expect(await send("Why Acme?", text("Slayply's words"))).toMatchObject({
      ok: false,
      kept: true,
    });
    expect(await page.locator("#why").inputValue()).toBe("My own words");
    // Pressing the button in the panel is the person's own choice, so that does replace it.
    expect(await send("Why Acme?", text("Slayply's words"), true)).toMatchObject({ ok: true });
    expect(await page.locator("#why").inputValue()).toBe("Slayply's words");
    // A page that fills a box by itself, from the resume say, is still corrected.
    await page.evaluate(() => {
      (document.getElementById("name") as HTMLInputElement).value = "RAO ASHA";
    });
    expect(await send("Full name", text("Asha Rao"))).toMatchObject({ ok: true });
  });

  it("keeps an answer the person edited when it undoes the rest", async () => {
    const { page, fill } = await openForm("standard");
    await fill("Full name", text("Asha Rao"));
    await fill("Why Acme?", text("Billing."));
    await page.locator("#name").click();
    await page.locator("#why").click();
    await page.keyboard.press("End");
    await page.keyboard.type(" And Postgres.");
    await page.evaluate(() => (globalThis.slayplyAgent as NonNullable<typeof slayplyAgent>).undo());
    expect(await page.locator("#name").inputValue()).toBe("");
    expect(await page.locator("#why").inputValue()).toBe("Billing. And Postgres.");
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
