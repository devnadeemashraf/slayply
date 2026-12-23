import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openPanel, type Panel } from "./open-panel.js";
import { RESUME_FILE } from "./setup.js";

describe("a free Gemini key", () => {
  let run: Panel;
  beforeAll(async () => {
    run = await openPanel();
    await run.panel.getByRole("button", { name: "Agree and continue" }).click();
  });
  afterAll(() => run?.close());

  it("is given a model its plan includes, and that model has to answer", async () => {
    const { panel, gemini } = run;
    await panel.getByLabel("AI provider").selectOption("gemini");
    await panel.getByLabel("Gemini API key").fill("AIza-made-up-key");
    await panel.getByRole("button", { name: "Save and test" }).click();
    await panel.getByText("The key works. Gemini Helium answered.").waitFor();
    expect(gemini.models).toEqual(["gemini-helium"]);
  });

  it("is told at once that a paid model is not included, not to wait", async () => {
    const { panel, gemini } = run;
    await panel.getByLabel("Model", { exact: true }).selectOption("gemini-4-neon");
    const alert = panel.getByRole("alert");
    await alert.waitFor();
    expect(await alert.innerText()).toMatch(/plan does not include this model/);
    expect(gemini.models).toEqual(["gemini-helium", "gemini-4-neon"]);
    await panel.getByLabel("Model", { exact: true }).selectOption("");
    await panel.getByText("The key works. Gemini Helium answered.").waitFor();
    expect(await alert.count()).toBe(0);
  });

  it("waits out a short limit by itself while it reads the resume", async () => {
    const { panel, gemini } = run;
    await panel.getByRole("button", { name: "Continue" }).click();
    await panel.getByLabel("Resume PDF").setInputFiles(RESUME_FILE);
    await panel.getByText(/limits how fast Slayply can ask/).waitFor();
    await panel.getByText("Added 1 job, 1 education entry and 2 skills.").waitFor();
    expect(await panel.getByText(/limits how fast Slayply can ask/).count()).toBe(0);
    expect(gemini.models.slice(-2)).toEqual(["gemini-helium", "gemini-helium"]);
  });
});
