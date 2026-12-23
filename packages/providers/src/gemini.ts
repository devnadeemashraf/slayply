import { type Dialect, kindForStatus, MAX_OUTPUT_TOKENS } from "./dialect.js";
import { at, list, str } from "./json.js";
import type { Effort, ProviderErrorKind } from "./types.js";

const ORIGIN = "https://generativelanguage.googleapis.com";

// The models list says what a model can do but not its generation, so family and thinking come from the id.
const NOT_TEXT = /(image|tts|embedding|aqa|live|audio|vision|robotics|computer-use|veo|learnlm)/;
const REDUCED = /(lite|preview|exp|latest)/;
const versionOf = (id: string): number => Number(/^gemini-(\d+(?:\.\d+)?)/.exec(id)?.[1] ?? 0);

// 2.5 models take a token budget (Pro 128 to 32768, Flash 0 to 24576); these fit every 2.5 model.
const BUDGET: Record<Effort, number> = { low: 1024, medium: 8192, high: 24_576 };
// Gemini 3 takes a level. "medium" is not accepted on every 3 model, so it maps to "high".
const LEVEL: Record<Effort, string> = { low: "low", medium: "high", high: "high" };

const STATUS_KINDS: Record<string, ProviderErrorKind> = {
  RESOURCE_EXHAUSTED: "rate_limit",
  UNAVAILABLE: "overloaded",
  UNAUTHENTICATED: "auth",
  PERMISSION_DENIED: "auth",
};

const FINISH_FAILURES: Record<string, ProviderErrorKind> = {
  MAX_TOKENS: "truncated",
  SAFETY: "refused",
  RECITATION: "refused",
  PROHIBITED_CONTENT: "refused",
  BLOCKLIST: "refused",
};

// The key travels in a header, never the URL, so it cannot reach a URL log.
const headers = (apiKey: string) => ({ "x-goog-api-key": apiKey });

function thinking(model: string, effort: Effort): Record<string, unknown> {
  const version = versionOf(model);
  if (version >= 3) return { thinkingConfig: { thinkingLevel: LEVEL[effort] } };
  if (version >= 2.5) return { thinkingConfig: { thinkingBudget: BUDGET[effort] } };
  return {};
}

export const gemini: Dialect = {
  id: "gemini",
  origin: ORIGIN,

  completion(request, { apiKey, model, effort }, withSchema) {
    return {
      url: `${ORIGIN}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
      headers: headers(apiKey),
      body: {
        systemInstruction: { parts: [{ text: request.system }] },
        contents: [{ role: "user", parts: [{ text: request.prompt }] }],
        generationConfig: {
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          responseMimeType: "application/json",
          ...(withSchema ? { responseJsonSchema: request.schema } : {}),
          ...thinking(model, effort ?? "low"),
        },
      },
    };
  },

  models: (apiKey) => ({ url: `${ORIGIN}/v1beta/models?pageSize=1000`, headers: headers(apiKey) }),

  readEvent(_event, payload) {
    const error = at(payload, "error");
    if (error !== undefined) {
      return [{ type: "fail", kind: STATUS_KINDS[str(at(error, "status"))] ?? "upstream" }];
    }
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

  readFailure(status, body) {
    // A bad key comes back as 400 with this marker; none of the text is kept.
    if (status === 400 && JSON.stringify(body ?? "").includes("API_KEY_INVALID")) return "auth";
    return STATUS_KINDS[str(at(body, "error", "status"))] ?? kindForStatus(status);
  },

  readModels(body) {
    const reduced = (id: string) => (REDUCED.test(id) ? 1 : 0);
    return list(at(body, "models"))
      .filter((item) => list(at(item, "supportedGenerationMethods")).includes("generateContent"))
      .map((item) => {
        const id = str(at(item, "name")).replace(/^models\//, "");
        return { id, displayName: str(at(item, "displayName")) || id };
      })
      .filter(({ id }) => id.startsWith("gemini-") && !NOT_TEXT.test(id))
      .sort((a, b) => reduced(a.id) - reduced(b.id) || versionOf(b.id) - versionOf(a.id));
  },
};
