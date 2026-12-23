import { readResume } from "@slayply/core";
import type { ProviderClient } from "@slayply/providers";
import { ProviderError } from "@slayply/providers";
import { describe, expect, it, vi } from "vitest";
import { createAsk } from "./ask.js";
import { explainFailure } from "./provider.js";

const options = { apiKey: "k", model: "m", signal: new AbortController().signal };
const client = (replies: unknown[]) => {
  const askJson = vi.fn(async () => replies.shift());
  return { client: { id: "anthropic", askJson, listModels: vi.fn() } as ProviderClient, askJson };
};
const EMPTY = {
  name: "Asha Rao",
  headline: "",
  city: "",
  country: "",
  experience: [],
  projects: [],
  education: [],
  skills: [],
};

describe("createAsk", () => {
  it("sends the core's question with a JSON schema and returns the checked reply", async () => {
    const { client: provider, askJson } = client([EMPTY]);
    expect(await readResume("Asha Rao", createAsk(provider, options))).toEqual(EMPTY);
    expect(askJson).toHaveBeenCalledWith(
      expect.objectContaining({
        schemaName: "resume",
        schema: expect.objectContaining({ type: "object", additionalProperties: false }),
      }),
      options,
    );
  });

  it("asks once more when the reply has the wrong shape, then gives up", async () => {
    const good = client([{ name: 5 }, EMPTY]);
    expect(await readResume("x", createAsk(good.client, options))).toEqual(EMPTY);
    const bad = client([{ name: 5 }, {}]);
    await expect(readResume("x", createAsk(bad.client, options))).rejects.toMatchObject({
      kind: "bad_reply",
    });
    expect(bad.askJson).toHaveBeenCalledTimes(2);
  });
});

describe("explainFailure", () => {
  it("names the provider and the next step", () => {
    expect(explainFailure(new ProviderError("auth", 401), "openai")).toBe(
      "OpenAI did not accept your key. Check it in Settings.",
    );
  });

  it("does not show an internal error's text", () => {
    expect(explainFailure(new TypeError("x is undefined"), "gemini")).not.toContain("undefined");
  });
});
