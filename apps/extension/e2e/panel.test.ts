import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildPdf } from "../src/features/profile/pdf-fixtures.js";
import { openPanel, type Panel } from "./open-panel.js";

// The whole product, once through: a new person sets Slayply up, clicks its icon on a job page,
// answers what only they can, and submits the form themselves. Needs `pnpm run build` first.

const RESUME_LINES = [
  "Asha Rao",
  "Pune, India  asha@example.com  +91 98765 43210  linkedin.com/in/asha-example",
  "Backend engineer, payments and billing",
  "Northwind Payments, Backend Engineer, Pune, June 2021 to present",
  "Owned the invoicing service, built with Go and Postgres",
  "Moved invoicing from MySQL to Postgres while it kept running. No invoice was lost or sent twice",
  "Added checks at import. Invoice errors fell from 4% to 0.5%",
  "College of Engineering Pune, BTech, Computer Engineering, 2015 to 2019",
];
const resume = Buffer.from(
  buildPdf([RESUME_LINES.map((text, index) => ({ text, x: 40, y: 740 - index * 24 }))]),
);

let run: Panel;
const problems: string[] = [];
beforeAll(async () => {
  run = await openPanel();
  run.panel.on("pageerror", (error) => problems.push(error.message));
});
afterAll(() => run?.close());

const value = (id: string) => run.job.locator(`#${id}`).inputValue();

describe("from install to a submitted application", () => {
  it("sets up: privacy, key, resume, targets", async () => {
    const { panel } = run;
    await panel.getByRole("button", { name: "Agree and continue" }).click();
    await panel.getByLabel("Claude API key").fill("sk-ant-made-up-key");
    await panel.getByRole("button", { name: "Save and test" }).click();
    await panel.getByText("The key works.").waitFor();
    await panel.getByRole("button", { name: "Continue" }).click();
    await panel
      .getByLabel("Resume PDF")
      .setInputFiles({ name: "asha-rao.pdf", mimeType: "application/pdf", buffer: resume });
    await panel.getByText("Added 1 job, 1 education entry and 2 skills.").waitFor();
    await panel.getByRole("button", { name: "Continue" }).click();
    await panel.getByLabel("Target roles").fill("Backend engineer\nPlatform engineer");
    await panel.getByLabel("Target seniority").selectOption("senior");
    await panel.getByLabel("hybrid").check();
    await panel.getByRole("button", { name: "Finish" }).click();
    await panel.getByRole("heading", { name: "Open a job application" }).waitFor();
  });

  it("fills the form in one click and asks only for what it cannot know", async () => {
    const { panel, job } = run;
    await run.clickIcon();
    await panel.getByRole("button", { name: "I submitted it" }).waitFor();
    expect(await value("first")).toBe("Asha");
    expect(await value("last")).toBe("Rao");
    expect(await value("email")).toBe("asha@example.com");
    expect(await value("phone")).toContain("98765");
    expect(await value("linkedin")).toContain("linkedin.com/in/asha-example");
    expect(await value("company")).toBe("Northwind Payments");
    expect(await value("why")).toContain("no invoice was lost or sent twice");
    expect(await value("hard")).toContain("4% to 0.5%");
    expect(await value("resume")).toContain("asha-rao.pdf");
    expect(await job.locator("input[name=auth]:checked").count()).toBe(0);
    expect(await job.locator("#terms").isChecked()).toBe(false);
    await panel.getByRole("status").filter({ hasText: "need you" }).waitFor();
  });

  it("writes the last answer once it is told the missing fact", async () => {
    const { panel } = run;
    await panel
      .getByRole("button", { name: /How have you used Kafka/ })
      .last()
      .click();
    await panel
      .getByLabel("Have you used Kafka? If so, where and what for?")
      .fill("Yes, at Northwind, to send ledger events to reporting.");
    await panel.getByRole("button", { name: "Save and write" }).click();
    await expect.poll(() => value("kafka"), { timeout: 10_000 }).toContain("ledger events");
  });

  it("fills and remembers the person's own answers", async () => {
    const { panel, job } = run;
    await panel
      .getByRole("button", { name: /legally authorised/ })
      .last()
      .click();
    await panel.getByRole("radio", { name: "Yes" }).check();
    await panel.getByRole("button", { name: "Fill it in" }).click();
    await expect.poll(() => job.locator("input[name=auth]:checked").inputValue()).toBe("1");
    await panel.getByRole("tab", { name: "Profile" }).click();
    await panel
      .getByRole("tabpanel", { name: "Profile" })
      .getByText("Are you legally authorised to work in India?")
      .waitFor();
    await panel.getByRole("tab", { name: "Apply" }).click();
  });

  it("undoes and refills without asking the AI again", async () => {
    const { panel } = run;
    const asked = run.claude.requests.length;
    await panel.getByRole("button", { name: "Undo" }).click();
    await expect.poll(() => value("why")).toBe("");
    await panel.getByRole("button", { name: "Fill it again" }).click();
    await expect.poll(() => value("why")).toContain("Postgres");
    expect(run.claude.requests).toHaveLength(asked);
  });

  it("keeps the job, and marks it as applied when the person says so", async () => {
    const { panel, job } = run;
    expect(await job.evaluate(() => "submitted" in window)).toBe(false);
    await panel.getByRole("button", { name: "I submitted it" }).click();
    await panel.getByText("Marked as applied in Jobs.").waitFor();
    await panel.getByRole("tab", { name: "Jobs" }).click();
    await panel.getByRole("link", { name: "Senior Backend Engineer" }).waitFor();
    expect(await panel.getByLabel("Status of Senior Backend Engineer").inputValue()).toBe(
      "applied",
    );
  });

  it("sends the key only in its header, and no contact detail to the AI", () => {
    expect(run.claude.requests.length).toBeGreaterThan(3);
    for (const { headers, body } of run.claude.requests) {
      expect(headers["x-api-key"]).toBe("sk-ant-made-up-key");
      expect(body).not.toMatch(/sk-ant|asha@example\.com|98765|asha-example|legally authorised/);
    }
    expect(problems).toEqual([]);
  });
});
