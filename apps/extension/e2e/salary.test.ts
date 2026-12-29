import { it, expect } from "vitest";
import { openPanel } from "./open-panel.js";
import { finishSetup } from "./setup.js";

it("suggests monthly pounds and waits for approval on the sample application", async () => {
  const run = await openPanel();
  try {
    const { panel, job } = run;
    await panel.clock.setFixedTime(new Date("2026-12-29T12:00:00Z"));
    await finishSetup(panel);
    await job.evaluate(() => {
      const block = document.createElement("div");
      const label = document.createElement("label");
      label.htmlFor = "pay";
      label.textContent =
        "What is the minimum salary that you would accept in British £ ONLY and per month?*";
      const input = document.createElement("input");
      input.id = "pay";
      input.required = true;
      block.append(label, input);
      document.querySelector("form")?.prepend(block);
      const data = document.querySelector('script[type="application/ld+json"]');
      if (data)
        data.textContent = JSON.stringify({
          ...JSON.parse(data.textContent || "{}"),
          baseSalary: {
            currency: "GBP",
            value: { minValue: 48000, maxValue: 72000, unitText: "YEAR" },
          },
        });
    });
    await run.clickIcon();
    await panel.getByRole("button", { name: "I hit submit" }).waitFor();
    const pay = job.locator("#pay");
    expect(await pay.inputValue()).toBe("");
    const approve = panel.getByRole("button", { name: "Approve and fill" });
    if (!(await approve.isVisible()))
      await panel
        .getByRole("button", { name: /minimum salary/ })
        .last()
        .click();
    await approve.waitFor();
    expect(await pay.inputValue()).toBe("");
    expect(await panel.getByText(/per month/).count()).toBeGreaterThan(1);
    const input = panel.getByLabel("Suggested GBP per month");
    expect(await input.inputValue()).toBe("5000");
    const bottom = await approve.evaluate((el) => el.getBoundingClientRect().bottom);
    expect(bottom).toBeLessThanOrEqual(
      await panel.locator("footer").evaluate((el) => el.getBoundingClientRect().top),
    );
    await input.fill("4600-5200");
    await approve.click();
    expect(await pay.inputValue()).toBe("");
    await input.fill("5200");
    expect(await pay.inputValue()).toBe("");
    await panel.getByText(/£62,400 a year/).waitFor();
    await approve.click();
    await expect.poll(() => pay.inputValue()).toMatch(/^\d{4}$/);
    expect(Number(await pay.inputValue())).toBeGreaterThanOrEqual(4000);
    expect(Number(await pay.inputValue())).toBeLessThanOrEqual(6000);
    expect(await pay.inputValue()).toBe("5200");
  } finally {
    await run.close();
  }
});

it("shows a sourced estimate without a posted range and preserves later typing", async () => {
  const run = await openPanel();
  try {
    const { panel, job } = run;
    await panel.clock.setFixedTime(new Date("2026-12-29T12:00:00Z"));
    await finishSetup(panel);
    await job.evaluate(() => {
      const data = document.querySelector('script[type="application/ld+json"]');
      if (data)
        data.textContent = JSON.stringify({
          ...JSON.parse(data.textContent || "{}"),
          baseSalary: null,
          jobLocation: { address: { addressLocality: "London", addressCountry: "United Kingdom" } },
        });
      const field = document.querySelector("#notice");
      const label = document.querySelector('label[for="notice"]');
      if (label && field) label.textContent = "Minimum salary, GBP per month";
    });
    await run.clickIcon();
    await panel.getByRole("button", { name: "I hit submit" }).waitFor();
    const approve = panel.getByRole("button", { name: "Approve and fill" });
    await approve.waitFor();
    await panel.getByText(/How we got/).click();
    expect(
      await panel.getByRole("link", { name: /National Careers Service/ }).getAttribute("href"),
    ).toContain("/software-developer");
    const pay = job.locator("#notice");
    expect(await pay.inputValue()).toBe("");
    await pay.pressSequentially("5400");
    await approve.click();
    await approve.waitFor({ state: "hidden" });
    expect(await pay.inputValue()).toBe("5400");
  } finally {
    await run.close();
  }
});
