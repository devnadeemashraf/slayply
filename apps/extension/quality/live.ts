import { createProviderClient, PROVIDER_IDS, type ProviderId } from "@slayply/providers";
import { describe, expect, it } from "vitest";
import { createAsk } from "../src/ai/ask.js";
import { CASES } from "./cases.js";
import { gradeCase } from "./grade.js";

// Costs money: it calls a real AI with your own key. Run it after every change to a prompt.
//   ANTHROPIC_API_KEY=... pnpm quality
const KEYS: Record<ProviderId, string> = {
  anthropic: "ANTHROPIC_API_KEY",
  openai: "OPENAI_API_KEY",
  gemini: "GEMINI_API_KEY",
};
const ready = PROVIDER_IDS.filter((id) => process.env[KEYS[id]]);
if (ready.length === 0) throw new Error(`Set one of ${Object.values(KEYS).join(", ")} first.`);

describe.each(ready)("answers written with %s", (id) => {
  const client = createProviderClient(id);
  const apiKey = process.env[KEYS[id]] as string;
  const model = process.env.SLAYPLY_MODEL
    ? Promise.resolve(process.env.SLAYPLY_MODEL)
    : client
        .listModels(apiKey, AbortSignal.timeout(30_000))
        .then(([first]) => (first as { id: string }).id);

  it.concurrent.each(CASES)("$name", async (test) => {
    const signal = AbortSignal.timeout(230_000);
    const ask = createAsk(client, { apiKey, model: await model, signal });
    const start = Date.now();
    const grades = await gradeCase(test, ask);
    const seconds = Math.round((Date.now() - start) / 1000);
    console.log(
      [`\n${test.name} (${await model}, ${seconds} s)`]
        .concat(grades.map(({ question, answer }) => `\n> ${question}\n${answer || "(asked you)"}`))
        .join("\n"),
    );
    expect(grades.filter(({ faults }) => faults.length > 0)).toEqual([]);
  });
});
