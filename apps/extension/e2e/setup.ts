import type { Page } from "playwright-core";
import { buildPdf } from "../src/features/profile/pdf-fixtures.js";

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
/** The made-up person's resume, as the browser's file picker would hand it over. */
export const RESUME_FILE = {
  name: "asha-rao.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from(
    buildPdf([RESUME_LINES.map((text, index) => ({ text, x: 40, y: 740 - index * 24 }))]),
  ),
};

/** Takes a made-up new person through setup: privacy, key, resume, targets. */
export async function finishSetup(panel: Page): Promise<void> {
  await panel.getByRole("button", { name: "Agree and continue" }).click();
  await panel.getByLabel("Claude API key").fill("sk-ant-made-up-key");
  await panel.getByRole("button", { name: "Save and test" }).click();
  await panel.getByText("Key works.").waitFor();
  await panel.getByRole("button", { name: "Continue" }).click();
  await finishProfile(panel);
}

export async function finishProfile(panel: Page): Promise<void> {
  await panel.getByLabel("Resume PDF").setInputFiles(RESUME_FILE);
  await panel.getByText("Added 1 job, 1 education entry and 2 skills.").waitFor();
  await panel.getByRole("button", { name: "Continue" }).click();
  await panel.getByLabel("Target roles").fill("Backend engineer\nPlatform engineer");
  await panel.getByLabel("Target seniority").selectOption("senior");
  await panel.getByLabel("hybrid").check();
  await panel.getByRole("button", { name: "Continue" }).click();
  await panel.getByRole("heading", { name: "Stick it on your toolbar" }).waitFor();
  await panel.getByRole("button", { name: "Finish" }).click();
  await panel.getByRole("heading", { name: "Ready when you are" }).waitFor();
}
