import { describe, expect, it, vi } from "vitest";
import {
  createProviderClient,
  type Effort,
  type JsonRequest,
  PROVIDER_IDS,
  type ProviderId,
} from "./index.js";

const KEY = "sk-test-not-a-real-key";
const REQUEST: JsonRequest = {
  system: "You are a test.",
  prompt: "Say hello.",
  schemaName: "greeting",
  schema: {
    type: "object",
    properties: { hello: { type: "string" } },
    required: ["hello"],
    additionalProperties: false,
  },
};

const MODEL: Record<ProviderId, string> = {
  anthropic: "claude-sonnet-5-6",
  openai: "gpt-5.1",
  gemini: "gemini-3-pro",
};

const event = (name: string, data: unknown) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
const data = (value: unknown) => `data: ${JSON.stringify(value)}\n\n`;

/** Each provider's wire format for the same logical reply. */
const WIRE: Record<
  ProviderId,
  {
    reply(parts: string[]): string;
    cut(parts: string[]): string;
    truncated: string;
    refused: string;
  }
> = {
  anthropic: {
    cut: (parts) =>
      event("message_start", { type: "message_start" }) +
      event("ping", {}) +
      event("content_block_delta", { delta: { type: "thinking_delta", thinking: "hmm" } }) +
      parts
        .map((text) => event("content_block_delta", { delta: { type: "text_delta", text } }))
        .join(""),
    reply: (parts) =>
      WIRE.anthropic.cut(parts) +
      event("message_delta", { delta: { stop_reason: "end_turn" } }) +
      event("message_stop", {}),
    truncated: event("message_delta", { delta: { stop_reason: "max_tokens" } }),
    refused: event("message_delta", { delta: { stop_reason: "refusal" } }),
  },
  openai: {
    cut: (parts) =>
      parts
        .map((content) => data({ choices: [{ delta: { content }, finish_reason: null }] }))
        .join(""),
    reply: (parts) =>
      `${WIRE.openai.cut(parts) + data({ choices: [{ delta: {}, finish_reason: "stop" }] })}data: [DONE]\n\n`,
    truncated: data({ choices: [{ delta: {}, finish_reason: "length" }] }),
    refused: data({ choices: [{ delta: { refusal: "I can't" } }] }),
  },
  gemini: {
    cut: (parts) =>
      data({ candidates: [{ content: { parts: [{ thought: true, text: "hmm" }] } }] }) +
      parts.map((text) => data({ candidates: [{ content: { parts: [{ text }] } }] })).join(""),
    reply: (parts) =>
      WIRE.gemini.cut(parts) +
      data({ candidates: [{ content: { parts: [] }, finishReason: "STOP" }] }),
    truncated: data({ candidates: [{ finishReason: "MAX_TOKENS" }] }),
    refused: data({ promptFeedback: { blockReason: "SAFETY" } }),
  },
};

function stream(text: string, chunk = 7): Response {
  const bytes = new TextEncoder().encode(text);
  return new Response(
    new ReadableStream({
      start(controller) {
        for (let i = 0; i < bytes.length; i += chunk) controller.enqueue(bytes.slice(i, i + chunk));
        controller.close();
      },
    }),
  );
}

const failure = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

type Reply = Response | Error | ((init: RequestInit) => Response);

/** Sends `text` and then nothing. Like a real `fetch`, cancelling the request breaks the body. */
const silentAfter =
  (text: string): Reply =>
  ({ signal }) =>
    new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(text));
          signal?.addEventListener("abort", () => controller.error(signal.reason));
        },
      }),
    );

const START = Date.parse("2026-12-24T10:00:00Z");

function setup(id: ProviderId, ...replies: Reply[]) {
  const calls: { url: string; init: RequestInit; body: Record<string, unknown> }[] = [];
  const waits: number[] = [];
  const pauses: (number | null)[] = [];
  let clock = START;
  const fetchStub = vi.fn(async (url: string | URL | Request, init: RequestInit = {}) => {
    calls.push({ url: String(url), init, body: init.body ? JSON.parse(String(init.body)) : {} });
    const next = replies.shift();
    if (next === undefined) throw new Error("no reply left");
    if (next instanceof Error) throw next;
    return typeof next === "function" ? next(init) : next;
  });
  const client = createProviderClient(id, {
    fetch: fetchStub as typeof fetch,
    wait: async (ms) => {
      waits.push(ms);
      clock += ms;
    },
    now: () => clock,
    silenceMs: 40,
  });
  const ask = (
    signal = new AbortController().signal,
    { model = MODEL[id], effort = "medium" as Effort } = {},
  ) =>
    client.askJson(REQUEST, {
      apiKey: KEY,
      model,
      effort,
      signal,
      onWait: (ms) => void pauses.push(ms),
    });
  return { client, ask, calls, waits, pauses };
}

describe.each(PROVIDER_IDS)("%s", (id) => {
  const wire = WIRE[id];
  const ok = () => stream(wire.reply(['{"hel', 'lo":"wör', 'ld"}']));

  it("joins the streamed text and ignores thinking", async () => {
    await expect(setup(id, ok()).ask()).resolves.toEqual({ hello: "wörld" });
  });

  it("sends the schema and keeps the key out of the URL and body", async () => {
    const { ask, calls } = setup(id, ok());
    await ask();
    expect(JSON.stringify(calls[0]?.body)).toContain('"additionalProperties":false');
    expect(calls[0]?.url).not.toContain(KEY);
    expect(JSON.stringify(calls[0]?.body)).not.toContain(KEY);
    expect(JSON.stringify(calls[0]?.init.headers)).toContain(KEY);
  });

  it("unwraps a fenced reply", async () => {
    const fenced = stream(wire.reply(['```json\n{"hello":"x"}\n```']));
    await expect(setup(id, fenced).ask()).resolves.toEqual({ hello: "x" });
  });

  it("retries a dropped connection, then succeeds", async () => {
    const { ask, waits } = setup(
      id,
      stream(wire.cut(['{"hello":'])),
      new TypeError("offline"),
      ok(),
    );
    await expect(ask()).resolves.toEqual({ hello: "wörld" });
    expect(waits).toEqual([1000, 2000]);
  });

  it("gives up after three attempts", async () => {
    const { ask, calls } = setup(id, ...Array.from({ length: 4 }, () => failure(500, {})));
    await expect(ask()).rejects.toMatchObject({ kind: "upstream" });
    expect(calls).toHaveLength(3);
  });

  it("waits as long as the provider asks, and says so", async () => {
    const { ask, waits, pauses } = setup(
      id,
      failure(429, {}, { "retry-after": "4" }),
      failure(429, {}, { "retry-after": "56" }),
      ok(),
    );
    await ask();
    expect(waits).toEqual([4000, 56_000]);
    expect(pauses).toEqual([4000, null, 56_000, null]);
  });

  it("reads a wait in milliseconds and a wait given as a date", async () => {
    const { ask, waits } = setup(
      id,
      failure(429, {}, { "retry-after-ms": "1500", "retry-after": "2" }),
      failure(503, {}, { "retry-after": new Date(START + 11_500).toUTCString() }),
      ok(),
    );
    await ask();
    expect(waits).toEqual([1500, 9500]);
  });

  it("does not wait longer than a person would, but says how long it is", async () => {
    const { ask, calls, waits } = setup(id, failure(429, {}, { "retry-after": "900" }));
    await expect(ask()).rejects.toMatchObject({ kind: "rate_limit", retryAfterMs: 900_000 });
    expect(calls).toHaveLength(1);
    expect(waits).toEqual([]);
  });

  it("gives a limit without a stated wait time to pass", async () => {
    const { ask, waits } = setup(id, failure(429, {}), failure(429, {}), ok());
    await ask();
    expect(waits).toEqual([15_000, 30_000]);
  });

  it("stops when the provider says that trying again will not help", async () => {
    const { ask, calls } = setup(id, failure(429, {}, { "x-should-retry": "false" }));
    await expect(ask()).rejects.toMatchObject({ kind: "rate_limit" });
    expect(calls).toHaveLength(1);
  });

  it("holds every other question back while the provider wants a pause", async () => {
    const { ask, calls, waits } = setup(
      id,
      failure(429, {}, { "retry-after": "30" }),
      ok(),
      ok(),
      ok(),
      ok(),
      ok(),
    );
    await Promise.all([ask(), ask(), ask(), ask(), ask()]);
    expect(calls).toHaveLength(6);
    expect(waits).toEqual([30_000]);
  });

  it("frees a question that is cancelled while it waits for its turn", async () => {
    const { ask, calls } = setup(id, ok(), ok(), ok(), ok());
    const abort = new AbortController();
    const running = [ask(), ask(), ask()];
    const waiting = [ask(abort.signal), ask(abort.signal), ask(abort.signal)];
    abort.abort(new Error("cancelled"));
    for (const one of waiting) await expect(one).rejects.toThrow("cancelled");
    await Promise.all(running);
    expect(calls).toHaveLength(3);
    // The cancelled ones did not keep a place, so there is still room for the next.
    await expect(ask()).resolves.toEqual({ hello: "wörld" });
  });

  it("asks one question at a time once the provider has said to slow down", async () => {
    let open = 0;
    let most = 0;
    const counted: Reply = () => {
      most = Math.max(most, ++open);
      const bytes = new TextEncoder().encode(wire.reply(['{"hello":"x"}']));
      return new Response(
        new ReadableStream({
          async start(controller) {
            await new Promise((resolve) => setTimeout(resolve, 5));
            open--;
            controller.enqueue(bytes);
            controller.close();
          },
        }),
      );
    };
    const { ask } = setup(
      id,
      ...[counted, counted, counted],
      failure(429, {}, { "retry-after": "1" }),
      ...[counted, counted, counted, counted],
    );
    await Promise.all([ask(), ask(), ask()]);
    expect(most).toBe(3);
    await ask();
    most = 0;
    await Promise.all([ask(), ask(), ask()]);
    expect(most).toBe(1);
  });

  it("gives up on a connection that has gone silent", async () => {
    const { ask, calls } = setup(id, silentAfter(wire.cut(['{"hel'])));
    await expect(ask()).rejects.toMatchObject({ kind: "timeout" });
    expect(calls).toHaveLength(1);
  });

  it("leaves out the effort for a model that rejects it, and remembers", async () => {
    const { ask, calls } = setup(
      id,
      failure(400, { error: { message: "This model does not support the effort parameter." } }),
      ok(),
      ok(),
    );
    await ask();
    await ask();
    const sent = calls.map(({ body }) => /effort|thinkingConfig/.test(JSON.stringify(body)));
    expect(sent).toEqual([true, false, false]);
    expect(JSON.stringify(calls[1]?.body)).toContain('"additionalProperties":false');
    expect(JSON.stringify(calls[1]?.body)).not.toContain("matching this JSON Schema");
  });

  it("tries the smaller request when a refusal does not say why, then gives up", async () => {
    const unknown = () => failure(400, { error: { message: "Invalid request." } });
    const { ask, calls } = setup(id, unknown(), unknown(), unknown(), ok());
    await expect(ask()).rejects.toMatchObject({ kind: "invalid_request" });
    expect(calls).toHaveLength(3);
    // Nothing worked, so nothing was learnt: the next question is sent whole.
    await ask();
    expect(calls[3]?.body).toEqual(calls[0]?.body);
  });

  it("thinks less when hidden thinking used up the reply", async () => {
    const { ask, calls } = setup(id, stream(wire.truncated), ok());
    await expect(ask()).resolves.toEqual({ hello: "wörld" });
    expect(JSON.stringify(calls[0]?.body)).not.toContain('"low"');
    expect(JSON.stringify(calls[1]?.body)).toContain('"low"');
  });

  it("asks again only once after a reply that is not JSON", async () => {
    const prose = () => stream(wire.reply(["Sure! Here is", " what I found."]));
    const { ask, calls } = setup(id, prose(), prose(), ok());
    await expect(ask()).rejects.toMatchObject({ kind: "bad_reply" });
    expect(calls).toHaveLength(2);
  });

  it("finds the object inside a sentence", async () => {
    const wrapped = stream(wire.reply(['Here you go: {"hello":"x"} Good luck!']));
    await expect(setup(id, wrapped).ask()).resolves.toEqual({ hello: "x" });
  });

  it("says when the model is not offered to this key", async () => {
    const { ask, calls } = setup(id, failure(404, {}));
    await expect(ask()).rejects.toMatchObject({ kind: "no_model" });
    expect(calls).toHaveLength(1);
  });

  it("asks in words when the model rejects the schema", async () => {
    const { ask, calls } = setup(
      id,
      failure(400, { error: { message: "schema not supported" } }),
      ok(),
    );
    await expect(ask()).resolves.toEqual({ hello: "wörld" });
    expect(JSON.stringify(calls[1]?.body)).toContain("matching this JSON Schema");
    const { output_config, response_format, generationConfig } = (calls[1]?.body ?? {}) as Record<
      string,
      object
    >;
    expect(output_config ?? {}).not.toHaveProperty("format");
    expect(response_format).toBeUndefined();
    expect(generationConfig ?? {}).not.toHaveProperty("responseJsonSchema");
  });

  it.each([
    ["truncated", "truncated"],
    ["refused", "refused"],
  ] as const)("reports a %s reply without retrying", async (part, kind) => {
    const { ask, calls } = setup(id, stream(wire[part]));
    await expect(ask(undefined, { effort: "low" })).rejects.toMatchObject({ kind });
    expect(calls).toHaveLength(1);
  });

  it("does not retry a bad key", async () => {
    const { ask, calls } = setup(id, failure(401, {}));
    await expect(ask()).rejects.toMatchObject({ kind: "auth" });
    expect(calls).toHaveLength(1);
  });

  it("never puts provider text or the key in an error", async () => {
    const { ask } = setup(id, failure(401, { error: { message: `bad key ${KEY}` } }));
    const error = await ask().catch((e: unknown) => e as Error);
    expect(`${(error as Error).message}${(error as Error).stack}`).not.toContain(KEY);
  });

  it("stops at once when cancelled", async () => {
    const abort = new AbortController();
    abort.abort(new Error("cancelled"));
    const { ask, calls } = setup(id, new Error("aborted"));
    await expect(ask(abort.signal)).rejects.toThrow("cancelled");
    expect(calls).toHaveLength(0);
  });
});

describe("failures that waiting does not fix are told apart from rate limits", () => {
  it.each([
    [
      "anthropic",
      400,
      { type: "invalid_request_error", message: "Your credit balance is too low" },
      "billing",
    ],
    [
      "anthropic",
      400,
      {
        type: "invalid_request_error",
        message: "You have reached your specified API usage limits.",
      },
      "billing",
    ],
    [
      "anthropic",
      429,
      { type: "rate_limit_error", details: { error_code: "enforced_spend_limit_reached" } },
      "billing",
    ],
    [
      "anthropic",
      401,
      {
        type: "authentication_error",
        message: "CORS requests are not allowed for this Organization",
      },
      "no_access",
    ],
    ["anthropic", 403, { type: "permission_error" }, "no_access"],
    ["anthropic", 413, { type: "request_too_large" }, "invalid_request"],
    ["openai", 429, { code: "insufficient_quota" }, "billing"],
    ["openai", 429, { code: null, type: "insufficient_quota" }, "billing"],
    ["openai", 429, { code: "project_spend_limit_exceeded" }, "billing"],
    ["openai", 403, { code: "unsupported_country_region_territory" }, "no_access"],
    [
      "openai",
      429,
      {
        code: "rate_limit_exceeded",
        message: "Request too large for gpt-6.2-sol on tokens per min (TPM): Limit 10000",
      },
      "plan",
    ],
    [
      "openai",
      429,
      {
        code: "rate_limit_exceeded",
        message: "Rate limit reached for gpt-6.2-sol on requests per day (RPD): Limit 200",
      },
      "daily_limit",
    ],
    ["gemini", 400, { details: [{ reason: "API_KEY_INVALID" }] }, "auth"],
    [
      "gemini",
      403,
      { status: "PERMISSION_DENIED", message: "Your API key was reported as leaked." },
      "auth",
    ],
    ["gemini", 403, { status: "PERMISSION_DENIED" }, "no_access"],
    ["gemini", 400, { status: "FAILED_PRECONDITION" }, "no_access"],
    ["gemini", 402, { code: "payment_required" }, "billing"],
  ] as const)("%s %i %j is %s", async (id, status, error, kind) => {
    const { ask, calls } = setup(id, failure(status, { error }));
    await expect(ask()).rejects.toMatchObject({ kind });
    expect(calls).toHaveLength(1);
  });
});

describe("Gemini's quota errors", () => {
  const quota = (message: string, quotaId: string, quotaValue?: string, free = true) => ({
    error: {
      code: 429,
      status: "RESOURCE_EXHAUSTED",
      message,
      details: [
        {
          "@type": "type.googleapis.com/google.rpc.Help",
          links: [{ url: "https://ai.google.dev" }],
        },
        {
          "@type": "type.googleapis.com/google.rpc.QuotaFailure",
          violations: [
            {
              quotaMetric: `generativelanguage.googleapis.com/generate_content_${free ? "free" : "paid"}_tier_requests`,
              quotaId,
              quotaDimensions: { location: "global", model: "gemini-4-neon" },
              ...(quotaValue ? { quotaValue } : {}),
            },
          ],
        },
        { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "31.5s" },
      ],
    },
  });
  const PER_MINUTE = "GenerateRequestsPerMinutePerProjectPerModel-FreeTier";
  const PER_DAY = "GenerateRequestsPerDayPerProjectPerModel-FreeTier";
  const okay = () => stream(WIRE.gemini.reply(['{"hello":"x"}']));

  it.each([
    ["a model outside the free plan", quota("Quota exceeded, limit: 0", PER_MINUTE), "plan"],
    ["the same without the words", quota("Quota exceeded.", PER_DAY), "plan"],
    ["nothing left today", quota("Quota exceeded, limit: 50", PER_DAY, "50"), "daily_limit"],
    [
      "nothing left today on a paid plan",
      quota("Quota exceeded.", "GenerateRequestsPerDayPerProjectPerModel", "1000", false),
      "daily_limit",
    ],
  ])("does not wait for %s", async (_name, body, kind) => {
    const { ask, calls, waits } = setup("gemini", failure(429, body));
    await expect(ask()).rejects.toMatchObject({ kind });
    expect(calls).toHaveLength(1);
    expect(waits).toEqual([]);
  });

  it("waits out a per-minute limit for as long as the body says", async () => {
    const body = quota("Quota exceeded, limit: 5", PER_MINUTE, "5");
    const { ask, waits } = setup("gemini", failure(429, body), okay());
    await expect(ask()).resolves.toEqual({ hello: "x" });
    expect(waits).toEqual([32_500]);
  });

  it("reads the same error inside a list and inside a reply", async () => {
    const body = quota("Quota exceeded, limit: 0", PER_MINUTE);
    for (const reply of [failure(429, [body]), stream(data(body))]) {
      await expect(setup("gemini", reply).ask()).rejects.toMatchObject({ kind: "plan" });
    }
  });
});

describe("Gemini's reasons for stopping", () => {
  it.each([
    ["RECITATION", "refused", 1],
    ["SPII", "refused", 1],
    ["MALFORMED_RESPONSE", "bad_reply", 2],
    ["OTHER", "upstream", 3],
  ] as const)("%s", async (finishReason, kind, sent) => {
    const stopped = () =>
      stream(data({ candidates: [{ content: { parts: [{ text: "{" }] }, finishReason }] }));
    const { ask, calls } = setup("gemini", stopped(), stopped(), stopped(), stopped());
    await expect(ask()).rejects.toMatchObject({ kind });
    expect(calls).toHaveLength(sent);
  });
});

describe("how thinking is asked for", () => {
  it.each([
    ["gemini-helium", { thinkingLevel: "medium" }],
    ["gemini-4-neon", { thinkingLevel: "medium" }],
    ["gemini-3.8-flash", { thinkingLevel: "medium" }],
    ["gemini-flash-latest", { thinkingLevel: "medium" }],
    ["gemini-2.5-flash-lite", { thinkingBudget: 8192 }],
    ["gemini-2.0-flash", undefined],
  ])("%s", async (model, thinkingConfig) => {
    const { ask, calls } = setup("gemini", stream(WIRE.gemini.reply(['{"hello":"x"}'])));
    await ask(undefined, { model });
    expect(calls[0]?.body.generationConfig).toEqual({
      responseMimeType: "application/json",
      responseJsonSchema: REQUEST.schema,
      ...(thinkingConfig ? { thinkingConfig } : {}),
    });
  });

  it("leaves room for thinking on every provider", async () => {
    const limits = await Promise.all(
      PROVIDER_IDS.map(async (id) => {
        const { ask, calls } = setup(id, stream(WIRE[id].reply(['{"hello":"x"}'])));
        await ask();
        return JSON.stringify(calls[0]?.body).match(/max[\w]*tokens":\d+/gi);
      }),
    );
    // OpenAI counts a stated limit against the person's rate limit, so none is stated.
    expect(limits).toEqual([['max_tokens":64000'], null, null]);
  });
});

it("counts an OpenAI reply as whole when only the closing marker is lost", async () => {
  const text = WIRE.openai.reply(['{"hello":"x"}']).replace("data: [DONE]\n\n", "");
  await expect(setup("openai", stream(text)).ask()).resolves.toEqual({ hello: "x" });
});

describe("default model", () => {
  const signal = new AbortController().signal;
  it.each([
    [
      "anthropic",
      { data: [{ id: "claude-opus-5-6" }, { id: "claude-sonnet-5-6", display_name: "Sonnet" }] },
      ["claude-sonnet-5-6", "claude-opus-5-6"],
    ],
    [
      "openai",
      {
        data: [
          { id: "gpt-5.1", created: 5 },
          { id: "gpt-5.1-mini", created: 9 },
          { id: "text-embedding-3", created: 10 },
        ],
      },
      ["gpt-5.1", "gpt-5.1-mini"],
    ],
    [
      "openai",
      {
        data: [
          { id: "gpt-5.5", created: 5 },
          { id: "gpt-6-luna", created: 6 },
          { id: "gpt-6.2-sol", created: 8 },
          { id: "gpt-6.3-astra", created: 9 },
        ],
      },
      ["gpt-6.2-sol", "gpt-6.3-astra", "gpt-6-luna", "gpt-5.5"],
    ],
    [
      // Neon and Carbon are not on the free plan, so they never lead.
      "gemini",
      {
        models: [
          "gemini-4-neon",
          "gemini-4-carbon",
          "gemini-3.6-flash",
          "gemini-3.8-flash",
          "gemini-3.5-flash-lite",
          "gemini-3-flash-preview",
          "gemini-4-hydrogen",
          "gemini-helium",
          "gemini-helium-tts",
        ].map((id) => ({
          name: `models/${id}`,
          supportedGenerationMethods: ["generateContent"],
        })),
      },
      [
        "gemini-helium",
        "gemini-4-hydrogen",
        "gemini-3.8-flash",
        "gemini-3.6-flash",
        "gemini-4-neon",
        "gemini-4-carbon",
        "gemini-3.5-flash-lite",
        "gemini-3-flash-preview",
      ],
    ],
    [
      "gemini",
      {
        models: [
          { name: "models/gemini-2.5-pro", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-3-pro-preview", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-3-flash", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-3-embedding", supportedGenerationMethods: ["embedContent"] },
        ],
      },
      ["gemini-3-flash", "gemini-2.5-pro", "gemini-3-pro-preview"],
    ],
  ] as const)("%s", async (id, body, expected) => {
    const models = await setup(id, failure(200, body)).client.listModels(KEY, signal);
    expect(models.map((model) => model.id)).toEqual(expected);
  });
});
