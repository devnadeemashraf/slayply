import type { SseEvent } from "./sse.js";
import type {
  CallOptions,
  JsonRequest,
  ModelInfo,
  ProviderErrorKind,
  ProviderId,
} from "./types.js";

export type HttpCall = { url: string; headers: Record<string, string>; body?: unknown };

/** What one server-sent event means, in words every provider shares. */
export type StreamStep =
  { type: "text"; text: string } | { type: "end" } | { type: "fail"; kind: ProviderErrorKind };

/** Everything that differs between providers. Transport, retries and parsing live in `client.ts`. */
export type Dialect = {
  readonly id: ProviderId;
  /** The only host this provider is called on. */
  readonly origin: string;
  /** `withSchema: false` is the fallback for a model that rejects JSON schemas. */
  completion(request: JsonRequest, options: CallOptions, withSchema: boolean): HttpCall;
  models(apiKey: string): HttpCall;
  readEvent(event: SseEvent, payload: unknown): StreamStep[];
  /** Maps a failed HTTP response. `body` is parsed JSON or `undefined`. */
  readFailure(status: number, body: unknown): ProviderErrorKind;
  /** Usable models, best default first. */
  readModels(body: unknown): ModelInfo[];
};

/** Room for hidden thinking plus the longest reply Slayply asks for. */
export const MAX_OUTPUT_TOKENS = 32_000;

export function kindForStatus(status: number): ProviderErrorKind {
  if (status === 401 || status === 403) return "auth";
  if (status === 402) return "billing";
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
