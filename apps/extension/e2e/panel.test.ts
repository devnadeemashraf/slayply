import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openPanel, type Panel } from "./open-panel.js";
import { finishSetup } from "./setup.js";

// The whole product, once through: a new person sets Slayply up, clicks its icon on a job page,
// answers what only they can, and submits the form themselves. Needs `pnpm run build` first.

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
    await finishSetup(run.panel);
  });

  it("fills the form in one click and asks only for what it cannot know", async () => {
    const { panel, job } = run;
    await run.clickIcon();
    await panel.getByRole("button", { name: "I hit submit" }).waitFor();
    expect(await value("first")).toBe("Asha");
    expect(await value("last")).toBe("Rao");
    expect(await value("email")).toBe("asha@example.com");
    expect(await value("phone")).toContain("98765");
    expect(await value("linkedin")).toContain("linkedin.com/in/asha-example");
    expect(await value("company")).toBe("Northwind Payments");
    // The point first, then a paragraph for each part, in characters a person types.
    expect(await value("why")).toMatch(
      /^I want to help you pay clinics .*\.\n\nI've moved billing/,
    );
    expect(await value("hard")).toContain("wasn't an option, a missed invoice");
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

  it("goes deeper on an answer when asked, in the same shape", async () => {
    const { panel } = run;
    await panel
      .getByRole("button", { name: /Why do you want to work/ })
      .last()
      .click();
    await panel.getByRole("button", { name: "Go deeper" }).click();
    await expect.poll(() => value("why"), { timeout: 10_000 }).toContain("order mattered more");
    expect((await value("why")).split("\n\n")).toHaveLength(3);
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
    await panel.getByRole("button", { name: /Go-to answers/ }).click();
    await panel
      .getByRole("tabpanel", { name: "Profile" })
      .getByText("Are you legally authorised to work in India?")
      .waitFor();
    await panel.getByRole("tab", { name: "Apply" }).click();
  });

  it("undoes and refills without asking the AI again", async () => {
    const { panel } = run;
    const asked = run.claude.requests.length;
    await panel.getByRole("button", { name: "Take answers off" }).click();
    await expect.poll(() => value("why")).toBe("");
    await panel.getByRole("button", { name: "Fill it again" }).click();
    await expect.poll(() => value("why")).toContain("Postgres");
    expect(run.claude.requests).toHaveLength(asked);
  });

  it("keeps the job, and marks it as applied when the person says so", async () => {
    const { panel, job } = run;
    expect(await job.evaluate(() => "submitted" in window)).toBe(false);
    await panel.getByRole("button", { name: "I hit submit" }).click();
    await panel.getByText("Marked as applied. Proud of you.").waitFor();
    // The focus stays in the foot, on nothing that a second press would set off.
    expect(await panel.evaluate(() => document.activeElement?.className)).toBe("foot");
    await panel.getByRole("button", { name: "Not sent yet" }).click();
    await panel.getByRole("button", { name: "I hit submit" }).click();
    await panel.getByText("Marked as applied. Proud of you.").waitFor();
    await panel.getByRole("tab", { name: "Jobs" }).click();
    expect(await panel.getByLabel("Status of Senior Backend Engineer").inputValue()).toBe(
      "applied",
    );
    await panel.getByRole("button", { name: /Senior Backend Engineer/ }).click();
    await panel.getByRole("heading", { name: "Senior Backend Engineer" }).waitFor();
    await panel.getByRole("link", { name: "Open posting" }).waitFor();
    await panel.getByText("Kafka", { exact: true }).waitFor();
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
