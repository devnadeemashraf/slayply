import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { openPanel } from "./open-panel.js";
import { finishSetup } from "./setup.js";

it("keeps one posting and match through an Easy Apply wizard and panel restart", async () => {
  const run = await openPanel();
  const { panel, job, claude } = run;
  try {
    const url = "https://www.linkedin.com/jobs/view/42/apply/";
    let reads = 0;
    await job.route("https://www.linkedin.com/**", (route) => {
      if (route.request().url() === url)
        return route.fulfill({
          contentType: "text/html",
          body: readFileSync(new URL("./forms/steps.html", import.meta.url)),
        });
      if (route.request().url() !== "https://www.linkedin.com/jobs/view/42/") return route.abort();
      reads++;
      return route.fulfill({
        contentType: "text/html",
        body:
          "<title>Backend Engineer | Tidewater Health | LinkedIn</title><h2>About the job</h2><div>" +
          "Build reliable invoices for clinics. ".repeat(10) +
          "</div>",
      });
    });
    await finishSetup(panel);
    await job.goto(url);
    await panel.getByRole("tab", { name: "Settings" }).click();
    await panel.getByText("Fill Easy Apply forms", { exact: true }).click();
    await panel.getByText("Easy Apply is on").waitFor();
    await run.clickIcon(url);
    const step = panel.getByRole("button", { name: "Fill this step" });
    await step.waitFor();
    expect(await job.locator("#letter").inputValue()).toContain("I want to help");
    const change = async (n: number, label: string) =>
      job.locator('[role="dialog"]').evaluate(
        (el, [num, prompt]) => {
          el.innerHTML =
            '<progress max="6" value="' +
            num +
            '"></progress><label>' +
            prompt +
            "<textarea required></textarea></label>";
        },
        [String(n), label],
      );
    await change(3, "Why this role?");
    expect(await job.locator("textarea").inputValue()).toBe("");
    await step.click();
    await expect.poll(() => job.locator("textarea").inputValue()).toContain("I want to help");
    await step.waitFor();
    expect(reads).toBe(1);
    await change(4, "Tell us about a system you built");
    await panel.evaluate(() => chrome.storage.session.remove("slayply:click"));
    await panel.reload();
    await panel.getByRole("tab", { name: "Settings" }).waitFor();
    await run.clickIcon(url);
    await step.waitFor();
    expect(await job.locator("textarea").inputValue()).toContain("missed invoice");
    expect(reads).toBe(1);
    expect(
      claude.requests.filter(
        (r) => JSON.parse(r.body).output_config.format.schema.properties.requirements,
      ),
    ).toHaveLength(1);
    await job.reload();
    await change(5, "");
    await step.click();
    await panel.getByLabel("What does this field ask?").waitFor();
    expect(await panel.getByText(/The page changed/).count()).toBe(0);
    expect(reads).toBe(1);
    await panel.setViewportSize({ width: 350, height: 610 });
    await panel.getByLabel("What does this field ask?").fill("Why work with this team?");
    await panel.getByRole("button", { name: "Use question" }).click();
    await expect.poll(() => job.locator("textarea").inputValue()).toContain("I want to help");
    await job.evaluate(() => history.replaceState(null, "", "/jobs/view/43/apply/"));
    await change(1, "Cover letter");
    await step.click();
    await panel.getByRole("button", { name: "Write cover letter" }).waitFor();
    expect(await job.locator("textarea").inputValue()).toBe("");
    await panel
      .getByLabel("Paste the job description to tailor your cover letter.")
      .fill("Build reliable invoices for clinics. ".repeat(10));
    await panel.getByRole("button", { name: "Write cover letter" }).click();
    await expect.poll(() => job.locator("textarea").inputValue()).toContain("I want to help");
  } finally {
    await run.close();
  }
}, 45000);
