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
  /** Told how long a pause the provider asked for will take, and `null` when it is over. */
  onWait?: ((ms: number | null) => void) | undefined;
};

export type ProviderErrorKind =
  /** The key is wrong. */
  | "auth"
  /** The key is right, but its project, organization or region is not allowed in. */
  | "no_access"
  | "billing"
  /** The account's plan has no allowance at all for this model, so waiting never helps. */
  | "plan"
  | "daily_limit"
  | "rate_limit"
  | "overloaded"
  /** Retired, misspelt or not offered to this key. */
  | "no_model"
  | "invalid_request"
  | "refused"
  | "truncated"
  | "bad_reply"
  | "timeout"
  | "upstream"
  | "network";

/** Parts of a request that some models reject. Each can be left out without changing the question. */
export const EXTRAS = ["effort", "schema"] as const;
export type Extra = (typeof EXTRAS)[number];

type Details = {
  status?: number | undefined;
  /** How long the provider asked to be left alone. */
  retryAfterMs?: number | undefined;
  /** The part of the request the provider named when it refused. */
  rejects?: Extra | undefined;
  /** The provider said that trying again will not help. */
  final?: boolean;
};

/** A provider failure with a stable kind. The message is ours and never carries provider text or a key. */
export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;
  readonly status: number | undefined;
  readonly retryAfterMs: number | undefined;
  readonly rejects: Extra | undefined;
  readonly final: boolean;

  constructor(kind: ProviderErrorKind, details: Details = {}) {
    super(`Provider request failed: ${kind}`);
    this.name = "ProviderError";
    this.kind = kind;
    this.status = details.status;
    this.retryAfterMs = details.retryAfterMs;
    this.rejects = details.rejects;
    this.final = details.final ?? false;
  }
}
