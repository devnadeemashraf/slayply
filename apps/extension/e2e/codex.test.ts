import { it, expect } from "vitest";
import { openPanel } from "./open-panel.js";
import { reply } from "./fake-claude.js";
import { finishProfile } from "./setup.js";

it("sets up Codex, tests the chosen model and reads a resume without a key", async () => {
  const run = await openPanel();
  const { panel, context } = run;
  try {
    const calls: string[] = [];
    let offline = true;
    let rejectModel = true;
    let leaked = false;
    await context.route("http://127.0.0.1:47321/**", async (route) => {
      const request = route.request();
      expect((await request.allHeaders()).origin).toBe(
        new URL(panel.url()).protocol + "//" + new URL(panel.url()).host,
      );
      expect(request.headers().authorization).toBeUndefined();
      if (offline) return route.abort();
      if (request.url().endsWith("/models"))
        return route.fulfill({
          json: [
            { id: "one", displayName: "One" },
            { id: "two", displayName: "Two" },
          ],
        });
      const { model, schema, prompt, effort } = request.postDataJSON();
      leaked ||= /asha@example|98765|linkedin.com\/in\/asha-example/i.test(
        request.postData() ?? "",
      );
      if (model === "two" && rejectModel)
        return route.fulfill({ status: 404, body: "private failure" });
      calls.push(model);
      if ("experience" in schema.properties) expect(effort).toBe("high");
      return route.fulfill({ json: reply(schema.properties, prompt) });
    });
    await panel.setViewportSize({ width: 360, height: 720 });
    await panel.getByRole("button", { name: "Agree and continue" }).click();
    await panel.getByRole("radio", { name: "Codex" }).check();
    for (const colorScheme of ["light", "dark"] as const) {
      await panel.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      expect(await panel.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    }
    expect(await panel.getByLabel("Setup prompt").inputValue()).toContain(
      "isolatedDynamicTools: true",
    );
    expect(await panel.getByLabel(/API key/).count()).toBe(0);
    await panel.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text: string) => {
            if (!text.includes("node slayply-codex.mjs")) throw new Error("Missing setup command");
          },
        },
      }),
    );
    await panel.getByRole("button", { name: "Copy setup prompt" }).click();
    await panel.getByText(/Prompt copied/).waitFor();
    const connect = panel.getByRole("button", { name: "Connect and test" });
    await connect.click();
    await panel.getByRole("alert").waitFor();
    offline = false;
    await connect.click();
    await panel.getByText(/One answered/).waitFor();
    const footer = panel.locator("footer");
    const picker = panel.getByLabel("Model", { exact: true });
    const bottom = (control: typeof picker) =>
      control.evaluate((node) => node.getBoundingClientRect().bottom);
    const footerTop = () => footer.evaluate((node) => node.getBoundingClientRect().top);
    expect(await bottom(picker)).toBeLessThanOrEqual(await footerTop());
    const effortRow = panel.getByRole("group", { name: "Thinking effort" });
    expect(await bottom(effortRow)).toBeLessThanOrEqual(await footerTop());
    await panel.setViewportSize({ width: 360, height: 560 });
    await picker.focus();
    expect(await bottom(picker)).toBeLessThanOrEqual(await footerTop());
    await panel.keyboard.press("Tab");
    expect(await bottom(effortRow)).toBeLessThanOrEqual(await footerTop());
    await panel.setViewportSize({ width: 360, height: 720 });
    await picker.selectOption("two");
    await panel.getByRole("alert").waitFor();
    expect(await panel.getByRole("alert").innerText()).not.toContain("private failure");
    expect(await picker.inputValue()).toBe("");
    rejectModel = false;
    await picker.selectOption("two");
    await panel.getByText(/Two answered/).waitFor();
    const high = panel.getByRole("radio", { name: "High" });
    await high.click();
    await expect.poll(() => high.isChecked()).toBe(true);
    await panel.getByRole("button", { name: "Continue" }).click();
    await finishProfile(panel);
    expect(calls).toStrictEqual(["one", "two", "two"]);
    await panel.reload();
    await panel.getByRole("heading", { name: "Ready when you are" }).waitFor();
    await run.clickIcon();
    await panel.getByRole("button", { name: "I hit submit" }).waitFor();
    expect(await run.job.locator("#why").inputValue()).toMatch(/^I want to help you pay clinics/);
    expect(await run.job.locator("#email").inputValue()).toBe("asha@example.com");
    expect(await run.job.locator("#terms").isChecked()).toBe(false);
    expect(calls.length).toBeGreaterThan(4);
    expect(calls.slice(1).every((model) => model === "two")).toBe(true);
    expect(leaked).toBe(false);
  } finally {
    await run.close();
  }
});
