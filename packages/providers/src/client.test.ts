import { describe, expect, it, vi } from "vitest";
import { createProviderClient, type JsonRequest, PROVIDER_IDS, type ProviderId } from "./index.js";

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

function setup(id: ProviderId, ...replies: (Response | Error)[]) {
  const calls: { url: string; init: RequestInit; body: Record<string, unknown> }[] = [];
  const waits: number[] = [];
  const fetchStub = vi.fn(async (url: string | URL | Request, init: RequestInit = {}) => {
    calls.push({ url: String(url), init, body: init.body ? JSON.parse(String(init.body)) : {} });
    const next = replies.shift();
    if (next === undefined) throw new Error("no reply left");
    if (next instanceof Error) throw next;
    return next;
  });
  const client = createProviderClient(id, {
    fetch: fetchStub as typeof fetch,
    wait: async (ms) => void waits.push(ms),
  });
  const ask = (signal = new AbortController().signal) =>
    client.askJson(REQUEST, { apiKey: KEY, model: MODEL[id], effort: "medium", signal });
  return { client, ask, calls, waits };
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

  it("waits as long as the provider asks, up to a limit", async () => {
    const { ask, waits } = setup(
      id,
      failure(429, {}, { "retry-after": "4" }),
      failure(429, {}, { "retry-after": "900" }),
      ok(),
    );
    await ask();
    expect(waits).toEqual([4000, 20_000]);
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
    await expect(ask()).rejects.toMatchObject({ kind });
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
    await expect(ask(abort.signal)).rejects.toThrow("aborted");
    expect(calls).toHaveLength(1);
  });
});

describe("billing problems are told apart from rate limits", () => {
  it.each([
    [
      "anthropic",
      400,
      { error: { type: "invalid_request_error", message: "Your credit balance is too low" } },
    ],
    ["openai", 429, { error: { code: "insufficient_quota" } }],
  ] as const)("%s", async (id, status, body) => {
    await expect(setup(id, failure(status, body)).ask()).rejects.toMatchObject({ kind: "billing" });
  });
});

it("reads Gemini's 400 for a bad key as an auth problem", async () => {
  const body = { error: { details: [{ reason: "API_KEY_INVALID" }] } };
  await expect(setup("gemini", failure(400, body)).ask()).rejects.toMatchObject({ kind: "auth" });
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
