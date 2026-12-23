import { claude } from "./claude.js";
import type { Dialect, Extras, HttpCall } from "./dialect.js";
import { gemini } from "./gemini.js";
import { createLane } from "./lane.js";
import { openai } from "./openai.js";
import { readSse } from "./sse.js";
import {
  type CallOptions,
  EXTRAS,
  type Extra,
  type JsonRequest,
  type ModelInfo,
  ProviderError,
  type ProviderErrorKind,
  type ProviderId,
} from "./types.js";

const DIALECTS: Record<ProviderId, Dialect> = { anthropic: claude, openai, gemini };

const MAX_REPLY_CHARS = 1_000_000;

const MAX_ATTEMPTS = 3;
/** Failures that often pass, with the wait before the second attempt. It doubles after that. */
const PASSING: Partial<Record<ProviderErrorKind, number>> = {
  rate_limit: 15_000,
  overloaded: 4000,
  upstream: 1000,
  network: 1000,
  timeout: 1000,
  bad_reply: 0,
};
/** A wrong reply was paid for in full, so it is asked for again only once. */
const attemptsFor = (kind: ProviderErrorKind) => (kind === "bad_reply" ? 2 : MAX_ATTEMPTS);
/** Limits are counted by the minute. Someone asked to wait longer is told so instead. */
const LONGEST_WAIT_MS = 75_000;
/** Slow models can think in silence for minutes. After this long the connection is dead. */
const SILENCE_MS = 240_000;

/** What a provider's refusal is about, tried in this order. */
const BLAME: [Extra, RegExp][] = [
  ["effort", /effort|thinking|reasoning/i],
  ["schema", /schema|response_?format|output_config\.format|too many states/i],
];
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
  now?: () => number;
  silenceMs?: number;
};

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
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

/** Cancels a request after a long silence. `beat` starts the count again. */
function watchFor(silenceMs: number, signal: AbortSignal) {
  const own = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const beat = () => {
    clearTimeout(timer);
    timer = setTimeout(() => own.abort(), silenceMs);
  };
  beat();
  return {
    signal: AbortSignal.any([signal, own.signal]),
    beat,
    stop: () => clearTimeout(timer),
  };
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Models asked in words sometimes wrap the object in a code fence or a sentence. */
function parseReply(reply: string): unknown {
  const text = reply.trim();
  return (
    parse(FENCE.exec(text)?.[1] ?? text) ??
    parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1))
  );
}

/** How long a failed response asks to be left alone, from the headers all three providers may send. */
function askedWait(headers: Headers, now: number): number | undefined {
  const ms = Number(headers.get("retry-after-ms"));
  if (ms > 0) return ms;
  const after = headers.get("retry-after");
  if (after === null) return undefined;
  const until = Number.isNaN(Number(after)) ? Date.parse(after) - now : Number(after) * 1000;
  return until > 0 ? until : undefined;
}

/** The origin a provider is called on, for the browser permission request. */
export const providerOrigin = (id: ProviderId): string => DIALECTS[id].origin;

/**
 * One client serves one key and should be kept: it remembers which parts of a request a model
 * rejects and when a provider asked for a pause, so every later question starts from there.
 */
export function createProviderClient(id: ProviderId, deps: ClientDeps = {}): ProviderClient {
  const dialect = DIALECTS[id];
  const fetchImpl = deps.fetch ?? ((input, init) => fetch(input, init));
  const wait = deps.wait ?? sleep;
  const now = deps.now ?? Date.now;
  const silenceMs = deps.silenceMs ?? SILENCE_MS;

  type ModelState = { lane: ReturnType<typeof createLane>; openAt: number; rejects: Set<Extra> };
  const states = new Map<string, ModelState>();
  const stateFor = (model: string): ModelState => {
    const state = states.get(model) ?? { lane: createLane(), openAt: 0, rejects: new Set() };
    states.set(model, state);
    return state;
  };

  async function send(call: HttpCall, signal: AbortSignal): Promise<Response> {
    const response = await fetchImpl(call.url, {
      method: call.body === undefined ? "GET" : "POST",
      headers: { ...call.headers, ...(call.body ? { "content-type": "application/json" } : {}) },
      ...(call.body === undefined ? {} : { body: JSON.stringify(call.body) }),
      signal,
      credentials: "omit",
      redirect: "error",
    });
    if (response.ok) return response;
    const text = (await response.text().catch(() => "")).slice(0, 20_000);
    const { kind, retryAfterMs } = dialect.readFailure(response.status, parse(text));
    throw new ProviderError(kind, {
      status: response.status,
      retryAfterMs: retryAfterMs ?? askedWait(response.headers, now()),
      rejects: BLAME.find(([, words]) => words.test(text))?.[0],
      final: response.headers.get("x-should-retry") === "false",
    });
  }

  /** Runs one HTTP exchange, and turns every way it can break into a `ProviderError`. */
  async function exchange<T>(
    call: HttpCall,
    signal: AbortSignal,
    read: (response: Response, beat: () => void) => Promise<T>,
  ): Promise<T> {
    const watch = watchFor(silenceMs, signal);
    try {
      const response = await send(call, watch.signal);
      watch.beat();
      return await read(response, watch.beat);
    } catch (error) {
      if (signal.aborted) throw signal.reason;
      if (watch.signal.aborted) throw new ProviderError("timeout", { final: true });
      throw error instanceof ProviderError ? error : new ProviderError("network");
    } finally {
      watch.stop();
    }
  }

  async function readReply(response: Response, beat: () => void): Promise<unknown> {
    if (response.body === null) throw new ProviderError("upstream");
    let text = "";
    let ended = false;
    reading: for await (const event of readSse(response.body, beat)) {
      const payload = event.data === "[DONE]" ? null : parse(event.data);
      if (payload === undefined) throw new ProviderError("upstream");
      for (const step of dialect.readEvent(event, payload)) {
        if (step.type === "fail") throw new ProviderError(step.kind, step);
        if (step.type === "end") {
          ended = true;
          break reading;
        }
        text += step.text;
        if (text.length > MAX_REPLY_CHARS) throw new ProviderError("upstream");
      }
    }
    // The body stopped without the provider's end marker: the connection dropped mid-reply.
    if (!ended) throw new ProviderError("network");
    const value = parseReply(text);
    if (value === undefined) throw new ProviderError("bad_reply");
    return value;
  }

  /** Runs `task` again after a failure that usually passes, as late as the provider asks. */
  async function patiently<T>(
    signal: AbortSignal,
    task: () => Promise<T>,
    slowDown?: (ms: number) => void,
  ): Promise<T> {
    for (let tries = 1; ; tries++) {
      try {
        return await task();
      } catch (error) {
        if (!(error instanceof ProviderError) || error.final) throw error;
        const first = PASSING[error.kind];
        if (first === undefined || tries >= attemptsFor(error.kind)) throw error;
        const ms = error.retryAfterMs ?? first * 2 ** (tries - 1);
        if (ms > LONGEST_WAIT_MS) throw error;
        // A pause the provider asks for holds for every question to this model, not only this one.
        if (slowDown && (error.kind === "rate_limit" || error.retryAfterMs)) slowDown(ms);
        else if (ms > 0) await wait(ms, signal);
      }
    }
  }

  return {
    id,

    async askJson(request, options) {
      const { signal, onWait } = options;
      const state = stateFor(options.model);
      const plain: JsonRequest = {
        ...request,
        system: `${request.system}\n\nReply with one JSON object only, no other text, matching this JSON Schema:\n${JSON.stringify(request.schema)}`,
      };
      let rejects = new Set(state.rejects);
      let effort = options.effort;

      /** Asks once, leaving out what the model rejects until it takes the question. */
      const adapt = async (): Promise<unknown> => {
        for (;;) {
          const extras: Extras = {
            schema: !rejects.has("schema"),
            effort: rejects.has("effort") ? undefined : effort,
          };
          const call = dialect.completion(extras.schema ? request : plain, options, extras);
          try {
            const value = await exchange(call, signal, readReply);
            // Kept only once it has worked, so an unrelated refusal is never remembered.
            state.rejects = rejects;
            return value;
          } catch (error) {
            if (!(error instanceof ProviderError)) throw error;
            // Hidden thinking used up the reply, so think less and try once more.
            if (error.kind === "truncated" && extras.effort && extras.effort !== "low") {
              effort = "low";
              continue;
            }
            if (error.kind !== "invalid_request" || error.status !== 400) throw error;
            const left = EXTRAS.filter((extra) => extras[extra]);
            const drop = left.find((extra) => extra === error.rejects) ?? left[0];
            if (!drop) throw error;
            rejects = new Set(rejects).add(drop);
          }
        }
      };

      return patiently(
        signal,
        () =>
          state.lane.run(signal, async () => {
            // Looked at again after each pause, because another question may have made it longer.
            while (state.openAt > now()) {
              const pause = state.openAt - now();
              onWait?.(pause);
              await wait(pause, signal).finally(() => onWait?.(null));
            }
            return adapt();
          }),
        (ms) => {
          state.openAt = Math.max(state.openAt, now() + ms);
          state.lane.narrow();
        },
      );
    },

    listModels: (apiKey, signal) =>
      patiently(signal, () =>
        exchange(dialect.models(apiKey), signal, async (response) => {
          const models = dialect.readModels(parse(await response.text())).slice(0, 200);
          if (models.length === 0) throw new ProviderError("no_model");
          return models;
        }),
      ),
  };
}
