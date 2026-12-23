import { type Dialect, type Failure, kindForStatus } from "./dialect.js";
import { at, list, str } from "./json.js";
import type { Effort, ProviderErrorKind } from "./types.js";

const ORIGIN = "https://generativelanguage.googleapis.com";

// The models list does not say what a model is for, so that is read from the id.
const NOT_TEXT =
  /(image|banana|tts|embedding|aqa|live|audio|vision|robotics|computer-use|veo|learnlm|transcribe|translate|decision|research|customtools)/;
const REDUCED = /(lite|preview|exp|latest)/;
/**
 * The default comes from these, in this order: quick, good, and on Google's free plan. The newest
 * and strongest models are for paying accounts only, so they are never picked for the person.
 */
const DEFAULTS = [
  /^gemini-(?:[\d.]+-)?helium$/,
  /^gemini-(?:[\d.]+-)?hydrogen$/,
  /^gemini-[\d.]+-flash$/,
];

/** Newer models are named without a number, such as `gemini-helium`. */
const versionOf = (id: string): number =>
  Number(/^gemini-(\d+(?:\.\d+)?)/.exec(id)?.[1] ?? Number.POSITIVE_INFINITY);

// Before Gemini 3, thinking was set with a token budget. These fit every 2.5 model.
const BUDGET: Record<Effort, number> = { low: 1024, medium: 8192, high: 24_576 };

const STATUS_KINDS: Record<string, ProviderErrorKind> = {
  UNAVAILABLE: "overloaded",
  UNAUTHENTICATED: "auth",
  PERMISSION_DENIED: "no_access",
  // Billing is off, or Google does not offer the API where the person is.
  FAILED_PRECONDITION: "no_access",
  NOT_FOUND: "no_model",
  DEADLINE_EXCEEDED: "timeout",
};

const FINISH_FAILURES: Record<string, ProviderErrorKind> = {
  MAX_TOKENS: "truncated",
  CONTINUATION: "truncated",
  SAFETY: "refused",
  RECITATION: "refused",
  PROHIBITED_CONTENT: "refused",
  BLOCKLIST: "refused",
  SPII: "refused",
  LANGUAGE: "refused",
  ESCALATION: "refused",
  MALFORMED_RESPONSE: "bad_reply",
  PUP_LIMITED_DISABLED: "no_access",
};

// The key travels in a header, never the URL, so it cannot reach a URL log.
const headers = (apiKey: string) => ({ "x-goog-api-key": apiKey });

function thinking(model: string, effort: Effort): Record<string, unknown> {
  const version = versionOf(model);
  if (version >= 3) return { thinkingConfig: { thinkingLevel: effort } };
  if (version >= 2.5) return { thinkingConfig: { thinkingBudget: BUDGET[effort] } };
  return {};
}

/**
 * Google answers 429 for four different things: too fast, nothing left today, a model the plan
 * does not include, and a spending cap. Only the first passes by waiting, yet all of them suggest a
 * wait of under a minute. What tells them apart is the name and size of the quota.
 */
function readQuota(error: unknown): Failure {
  const details = list(at(error, "details"));
  const quotas = details.flatMap((detail) => list(at(detail, "violations")));
  const words = str(at(error, "message"));
  // A quota of zero is left out of the details, because that is how Google writes zero in JSON.
  const zero = quotas.some(
    (quota) =>
      /free_tier/.test(str(at(quota, "quotaMetric"))) && !Number(at(quota, "quotaValue") ?? 0),
  );
  if (/\blimit: 0\b/.test(words) || (zero && !/\blimit: \d/.test(words))) return { kind: "plan" };
  if (quotas.some((quota) => /PerDay/.test(str(at(quota, "quotaId"))))) {
    return { kind: "daily_limit" };
  }
  const seconds = details.map((detail) => Number.parseFloat(str(at(detail, "retryDelay"))));
  const longest = Math.max(0, ...seconds.filter(Number.isFinite));
  // The delay is rounded down, so a second is added.
  return { kind: "rate_limit", retryAfterMs: longest > 0 ? (longest + 1) * 1000 : undefined };
}

function readError(error: unknown, status?: number): Failure {
  const name = str(at(error, "status"));
  if (name === "RESOURCE_EXHAUSTED" || status === 429) return readQuota(error);
  // A bad key comes back as 400 or 403 and is told apart by its text; none of the text is kept.
  if (/API_KEY_INVALID|reported as leaked/.test(JSON.stringify(error ?? ""))) {
    return { kind: "auth" };
  }
  // An error inside a reply has no HTTP status of its own, but repeats it in the body.
  return { kind: STATUS_KINDS[name] ?? kindForStatus(status ?? Number(at(error, "code"))) };
}

export const gemini: Dialect = {
  id: "gemini",
  origin: ORIGIN,

  completion: (request, { apiKey, model }, { schema, effort }) => ({
    url: `${ORIGIN}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    headers: headers(apiKey),
    body: {
      systemInstruction: { parts: [{ text: request.system }] },
      contents: [{ role: "user", parts: [{ text: request.prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        ...(schema ? { responseJsonSchema: request.schema } : {}),
        ...(effort ? thinking(model, effort) : {}),
      },
    },
  }),

  models: (apiKey) => ({ url: `${ORIGIN}/v1beta/models?pageSize=1000`, headers: headers(apiKey) }),

  readEvent(_event, payload) {
    const error = at(payload, "error");
    if (error !== undefined) return [{ type: "fail", ...readError(error) }];
    if (at(payload, "promptFeedback", "blockReason") !== undefined) {
      return [{ type: "fail", kind: "refused" }];
    }
    const candidate = at(payload, "candidates", 0);
    const text = list(at(candidate, "content", "parts"))
      .filter((part) => at(part, "thought") !== true)
      .map((part) => str(at(part, "text")))
      .join("");
    const finish = str(at(candidate, "finishReason"));
    if (finish !== "" && finish !== "STOP") {
      return [{ type: "fail", kind: FINISH_FAILURES[finish] ?? "upstream" }];
    }
    return [
      ...(text === "" ? [] : [{ type: "text" as const, text }]),
      ...(finish === "STOP" ? [{ type: "end" as const }] : []),
    ];
  },

  // The streaming endpoint sometimes wraps its error in a list.
  readFailure: (status, body) => readError(at(body, "error") ?? at(body, 0, "error"), status),

  readModels(body) {
    const reduced = (id: string) => (REDUCED.test(id) ? 1 : 0);
    const rank = (id: string) => {
      const index = DEFAULTS.findIndex((family) => family.test(id));
      return index < 0 ? DEFAULTS.length : index;
    };
    // Not a subtraction: two models without a version would give `NaN`.
    const newest = (a: string, b: string) =>
      versionOf(a) === versionOf(b) ? 0 : versionOf(b) > versionOf(a) ? 1 : -1;
    return list(at(body, "models"))
      .filter((item) => list(at(item, "supportedGenerationMethods")).includes("generateContent"))
      .map((item) => {
        const id = str(at(item, "name")).replace(/^models\//, "");
        return { id, displayName: str(at(item, "displayName")) || id };
      })
      .filter(({ id }) => id.startsWith("gemini-") && !NOT_TEXT.test(id))
      .sort(
        (a, b) => rank(a.id) - rank(b.id) || reduced(a.id) - reduced(b.id) || newest(a.id, b.id),
      );
  },
};
