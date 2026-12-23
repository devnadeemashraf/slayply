export const PROVIDER_IDS = ["anthropic", "openai", "gemini"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export const EFFORTS = ["low", "medium", "high"] as const;
export type Effort = (typeof EFFORTS)[number];

export type ModelInfo = { id: string; displayName: string };

/** One question to a model whose reply must be JSON matching `schema`. */
export type JsonRequest = {
  system: string;
  prompt: string;
  /** A short name for the schema; letters, digits, `_` and `-` only. */
  schemaName: string;
  /** JSON Schema limited to what all three providers accept (see `client.test.ts`). */
  schema: Record<string, unknown>;
};

export type CallOptions = {
  apiKey: string;
  model: string;
  effort?: Effort | undefined;
  signal: AbortSignal;
};

export type ProviderErrorKind =
  | "auth"
  | "billing"
  | "rate_limit"
  | "overloaded"
  | "invalid_request"
  | "refused"
  | "truncated"
  | "bad_reply"
  | "upstream"
  | "network";

/** A provider failure with a stable kind. The message is ours and never carries provider text or a key. */
export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;
  readonly status: number | undefined;
  readonly retryAfterMs: number | undefined;

  constructor(kind: ProviderErrorKind, status?: number, retryAfterMs?: number) {
    super(`Provider request failed: ${kind}`);
    this.name = "ProviderError";
    this.kind = kind;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}
