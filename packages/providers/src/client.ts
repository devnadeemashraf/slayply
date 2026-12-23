import { claude } from "./claude.js";
import type { Dialect, HttpCall } from "./dialect.js";
import { gemini } from "./gemini.js";
import { openai } from "./openai.js";
import { readSse } from "./sse.js";
import {
  type CallOptions,
  type JsonRequest,
  type ModelInfo,
  ProviderError,
  type ProviderErrorKind,
  type ProviderId,
} from "./types.js";

const DIALECTS: Record<ProviderId, Dialect> = { anthropic: claude, openai, gemini };

const MAX_REPLY_CHARS = 1_000_000;
const MAX_ATTEMPTS = 3;
const MAX_WAIT_MS = 20_000;
const RETRYABLE: ReadonlySet<ProviderErrorKind> = new Set([
  "rate_limit",
  "overloaded",
  "upstream",
  "network",
  "bad_reply",
]);
const FENCE = /^```(?:json)?\s*\n([\s\S]*?)\n\s*```$/i;

export type ProviderClient = {
  readonly id: ProviderId;
  /** Asks one question and returns the parsed JSON reply. The caller still validates its shape. */
  askJson(request: JsonRequest, options: CallOptions): Promise<unknown>;
  /** Models this key can use, best default first. */
  listModels(apiKey: string, signal: AbortSignal): Promise<ModelInfo[]>;
};

export type ClientDeps = {
  fetch?: typeof fetch;
  /** Waits between attempts; tests pass one that returns at once. */
  wait?: (ms: number, signal: AbortSignal) => Promise<void>;
};

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, ms);
    signal.addEventListener("abort", stop, { once: true });
  });
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** The origin a provider is called on, for the browser permission request. */
export const providerOrigin = (id: ProviderId): string => DIALECTS[id].origin;

export function createProviderClient(id: ProviderId, deps: ClientDeps = {}): ProviderClient {
  const dialect = DIALECTS[id];
  const fetchImpl = deps.fetch ?? ((input, init) => fetch(input, init));
  const wait = deps.wait ?? sleep;

  async function send(call: HttpCall, signal: AbortSignal): Promise<Response> {
    let response: Response;
    try {
      response = await fetchImpl(call.url, {
        method: call.body === undefined ? "GET" : "POST",
        headers: { ...call.headers, ...(call.body ? { "content-type": "application/json" } : {}) },
        ...(call.body === undefined ? {} : { body: JSON.stringify(call.body) }),
        signal,
        credentials: "omit",
        redirect: "error",
      });
    } catch (error) {
      if (signal.aborted) throw error;
      throw new ProviderError("network");
    }
    if (response.ok) return response;
    const body = parse((await response.text().catch(() => "")).slice(0, 20_000));
    const seconds = Number(response.headers.get("retry-after"));
    throw new ProviderError(
      dialect.readFailure(response.status, body),
      response.status,
      Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : undefined,
    );
  }

  async function attempt(request: JsonRequest, options: CallOptions, withSchema: boolean) {
    const response = await send(dialect.completion(request, options, withSchema), options.signal);
    if (response.body === null) throw new ProviderError("upstream");
    let text = "";
    let ended = false;
    try {
      reading: for await (const event of readSse(response.body)) {
        const payload = event.data === "[DONE]" ? null : parse(event.data);
        if (payload === undefined) throw new ProviderError("upstream");
        for (const step of dialect.readEvent(event, payload)) {
          if (step.type === "fail") throw new ProviderError(step.kind);
          if (step.type === "end") {
            ended = true;
            break reading;
          }
          text += step.text;
          if (text.length > MAX_REPLY_CHARS) throw new ProviderError("upstream");
        }
      }
    } catch (error) {
      if (options.signal.aborted || error instanceof ProviderError) throw error;
      throw new ProviderError("network");
    }
    // The body stopped without the provider's end marker: the connection dropped mid-reply.
    if (!ended) throw new ProviderError("network");
    const trimmed = text.trim();
    const value = parse(FENCE.exec(trimmed)?.[1] ?? trimmed);
    if (value === undefined) throw new ProviderError("bad_reply");
    return value;
  }

  return {
    id,

    async askJson(request, options) {
      const plain: JsonRequest = {
        ...request,
        system: `${request.system}\n\nReply with one JSON object only, no other text, matching this JSON Schema:\n${JSON.stringify(request.schema)}`,
      };
      let withSchema = true;
      for (let tries = 1; ; tries++) {
        try {
          return await attempt(withSchema ? request : plain, options, withSchema);
        } catch (error) {
          if (!(error instanceof ProviderError) || tries >= MAX_ATTEMPTS) throw error;
          if (error.kind === "invalid_request" && withSchema) {
            // An older model that does not take schemas; ask in words instead, once.
            withSchema = false;
            continue;
          }
          if (!RETRYABLE.has(error.kind)) throw error;
          await wait(
            Math.min(error.retryAfterMs ?? 1000 * 2 ** (tries - 1), MAX_WAIT_MS),
            options.signal,
          );
        }
      }
    },

    async listModels(apiKey, signal) {
      const response = await send(dialect.models(apiKey), signal);
      const body = parse(await response.text());
      const models = dialect.readModels(body).slice(0, 200);
      if (models.length === 0) throw new ProviderError("upstream");
      return models;
    },
  };
}
