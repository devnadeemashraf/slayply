import { type Question, readResume, TRIAL } from "@slayply/core";
import {
  type CallOptions,
  type JsonRequest,
  type ProviderClient,
  ProviderError,
  type ProviderErrorKind,
} from "@slayply/providers";
import { describe, expect, it, vi } from "vitest";
import { createAsk, createRecommendedAsk } from "./ask.js";
import { explainFailure, explainWait } from "./provider.js";

const options = { apiKey: "k", model: "m", signal: new AbortController().signal };
const client = (replies: unknown[]) => {
  const askJson = vi.fn(async (_request: JsonRequest, _options: CallOptions) => {
    const next = replies.shift();
    if (next instanceof Error) throw next;
    return next;
  });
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
      { ...options, effort: "low" },
    );
  });

  it("uses the effort the person chose over the question's own", async () => {
    const { client: provider, askJson } = client([{ ready: true }]);
    await createAsk(provider, { ...options, effort: "high" })(TRIAL);
    expect(askJson.mock.calls[0]?.[1].effort).toBe("high");
  });

  it("asks once more when the reply has the wrong shape, saying what was wrong", async () => {
    const good = client([{ name: 5 }, EMPTY]);
    expect(await readResume("x", createAsk(good.client, options))).toEqual(EMPTY);
    const [first, second] = good.askJson.mock.calls.map(([request]) => request.prompt);
    expect(second?.startsWith(first ?? "?")).toBe(true);
    expect(second).toContain("- name:");

    const bad = client([{ name: 5 }, {}]);
    await expect(readResume("x", createAsk(bad.client, options))).rejects.toMatchObject({
      kind: "bad_reply",
    });
    expect(bad.askJson).toHaveBeenCalledTimes(2);
  });
});

describe("createRecommendedAsk", () => {
  const MODELS = ["a", "b", "c", "d", "e"].map((id) => ({ id, displayName: id }));
  const fail = (kind: ProviderErrorKind) => new ProviderError(kind);
  const setup = (replies: unknown[], models = MODELS) => {
    const { client: provider, askJson } = client(replies);
    const ask = createRecommendedAsk(provider, models, new Set(), {
      apiKey: "k",
      signal: options.signal,
    });
    return { ask, used: () => askJson.mock.calls.map(([, { model }]) => model) };
  };

  it.each(["plan", "daily_limit", "no_model"] as const)(
    "moves on from a model that fails with %s, and does not go back",
    async (kind) => {
      const { ask, used } = setup([fail(kind), { ready: true }, { ready: true }]);
      await ask(TRIAL);
      await ask(TRIAL);
      expect(used()).toEqual(["a", "b", "b"]);
    },
  );

  it.each(["auth", "billing", "rate_limit", "refused"] as const)(
    "stays with the model on %s, which another one would not fix",
    async (kind) => {
      const { ask, used } = setup([fail(kind)]);
      await expect(ask(TRIAL)).rejects.toMatchObject({ kind });
      expect(used()).toEqual(["a"]);
    },
  );

  it("stops after a few models, and when there are no more", async () => {
    const failing = () => MODELS.map(() => fail("plan"));
    const long = setup(failing());
    await expect(long.ask(TRIAL)).rejects.toMatchObject({ kind: "plan" });
    expect(long.used()).toEqual(["a", "b", "c", "d"]);
    const short = setup(failing(), MODELS.slice(0, 2));
    await expect(short.ask(TRIAL)).rejects.toMatchObject({ kind: "plan" });
    expect(short.used()).toEqual(["a", "b"]);
  });

  it("rules a model out once when two questions fail on it together", async () => {
    const { ask, used } = setup([fail("plan"), fail("plan"), { ready: true }, { ready: true }]);
    const question: Question<{ ready: boolean }> = TRIAL;
    await Promise.all([ask(question), ask(question)]);
    expect(used()).toEqual(["a", "a", "b", "b"]);
  });
});

describe("explainFailure", () => {
  const explain = (kind: ProviderErrorKind, retryAfterMs?: number) =>
    explainFailure(new ProviderError(kind, { retryAfterMs }), "gemini");

  it("names the provider and the next step", () => {
    expect(explain("auth")).toBe("Gemini did not accept your key. Check it in Settings.");
  });

  it("does not tell anyone to wait for a model their plan leaves out", () => {
    expect(explain("plan")).toContain("Pick another model");
    expect(explain("plan")).not.toMatch(/wait a minute/i);
  });

  it("gives the time the provider gave", () => {
    expect(explain("rate_limit", 31_000)).toContain("Try again in 31 seconds");
    expect(explain("rate_limit", 900_000)).toContain("Try again in 15 minutes");
    expect(explain("rate_limit", 7_200_000)).toContain("Try again in 2 hours");
    expect(explainWait(32_500, "gemini")).toContain("after a pause of 33 seconds");
  });

  it("explains our own time limit as slowness", () => {
    expect(explainFailure(new DOMException("x", "TimeoutError"), "gemini")).toContain("too long");
  });

  it("does not show an internal error's text", () => {
    expect(explainFailure(new TypeError("x is undefined"), "gemini")).not.toContain("undefined");
  });
});
