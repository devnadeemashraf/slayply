import type { SseEvent } from "./sse.js";
import type { Effort, JsonRequest, ModelInfo, ProviderErrorKind, ProviderId } from "./types.js";

export type HttpCall = { url: string; headers: Record<string, string>; body?: unknown };

export type Failure = { kind: ProviderErrorKind; retryAfterMs?: number | undefined };

/** What one server-sent event means, in words every provider shares. */
export type StreamStep =
  { type: "text"; text: string } | { type: "end" } | ({ type: "fail" } & Failure);

/** The parts of a request that are left out for a model that rejects them. */
export type Extras = { schema: boolean; effort: Effort | undefined };

/** Everything that differs between providers. Transport, retries and parsing live in `client.ts`. */
export type Dialect = {
  readonly id: ProviderId;
  /** The only host this provider is called on. */
  readonly origin: string;
  completion(
    request: JsonRequest,
    target: { apiKey: string; model: string },
    extras: Extras,
  ): HttpCall;
  models(apiKey: string): HttpCall;
  readEvent(event: SseEvent, payload: unknown): StreamStep[];
  /** Maps a failed HTTP response. `body` is parsed JSON or `undefined`. */
  readFailure(status: number, body: unknown): Failure;
  /** Usable models, best default first. */
  readModels(body: unknown): ModelInfo[];
};

export function kindForStatus(status: number): ProviderErrorKind {
  if (status === 401) return "auth";
  if (status === 402) return "billing";
  if (status === 403) return "no_access";
  if (status === 404) return "no_model";
  if (status === 408 || status === 504) return "timeout";
  if (status === 429) return "rate_limit";
  if (status === 503 || status === 529) return "overloaded";
  if (status >= 400 && status < 500) return "invalid_request";
  return "upstream";
}

/** Moves the first model matching `prefer` to the front, so it becomes the default. */
export function preferFirst(models: ModelInfo[], prefer: RegExp): ModelInfo[] {
  const index = models.findIndex((model) => prefer.test(model.id));
  const pick = models[index];
  return pick ? [pick, ...models.filter((model) => model !== pick)] : models;
}
