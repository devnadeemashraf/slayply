import { type Dialect, kindForStatus, MAX_OUTPUT_TOKENS, preferFirst } from "./dialect.js";
import { at, list, str } from "./json.js";
import type { ProviderErrorKind } from "./types.js";

const ORIGIN = "https://api.openai.com";

// `GET /v1/models` has no capability fields, so chat models and reasoning support are read from the id.
const CHAT_MODEL = /^(gpt-|chatgpt-|o\d)/;
const NOT_CHAT =
  /(embedding|audio|realtime|image|tts|transcribe|moderation|search|instruct|codex|davinci|babbage|whisper|dall-e|-pro)/;
const REASONING = /^(o\d|gpt-[5-9])/;
const NOT_REASONING = /chat-latest|^o1-(mini|preview)/;

const ERROR_KINDS: Record<string, ProviderErrorKind> = {
  insufficient_quota: "billing",
  billing_not_active: "billing",
  rate_limit_exceeded: "rate_limit",
  invalid_api_key: "auth",
};

const headers = (apiKey: string) => ({ authorization: `Bearer ${apiKey}` });

export const openai: Dialect = {
  id: "openai",
  origin: ORIGIN,

  completion(request, { apiKey, model, effort }, withSchema) {
    const reasons = REASONING.test(model) && !NOT_REASONING.test(model);
    return {
      url: `${ORIGIN}/v1/chat/completions`,
      headers: headers(apiKey),
      body: {
        model,
        max_completion_tokens: MAX_OUTPUT_TOKENS,
        stream: true,
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: request.prompt },
        ],
        ...(effort && reasons ? { reasoning_effort: effort } : {}),
        ...(withSchema
          ? {
              response_format: {
                type: "json_schema",
                json_schema: { name: request.schemaName, strict: true, schema: request.schema },
              },
            }
          : {}),
      },
    };
  },

  models: (apiKey) => ({ url: `${ORIGIN}/v1/models`, headers: headers(apiKey) }),

  readEvent(event, payload) {
    if (event.data === "[DONE]") return [{ type: "end" }];
    const error = at(payload, "error");
    if (error !== undefined && error !== null) {
      return [{ type: "fail", kind: ERROR_KINDS[str(at(error, "code"))] ?? "upstream" }];
    }
    const choice = at(payload, "choices", 0);
    const finish = at(choice, "finish_reason");
    if (finish === "length") return [{ type: "fail", kind: "truncated" }];
    if (finish === "content_filter" || str(at(choice, "delta", "refusal")) !== "") {
      return [{ type: "fail", kind: "refused" }];
    }
    const text = str(at(choice, "delta", "content"));
    return text === "" ? [] : [{ type: "text", text }];
  },

  readFailure: (status, body) =>
    ERROR_KINDS[str(at(body, "error", "code"))] ?? kindForStatus(status),

  readModels(body) {
    const models = list(at(body, "data"))
      .map((item) => ({ id: str(at(item, "id")), created: Number(at(item, "created")) || 0 }))
      .filter(({ id }) => CHAT_MODEL.test(id) && !NOT_CHAT.test(id))
      .sort((a, b) => b.created - a.created)
      .map(({ id }) => ({ id, displayName: id }));
    return preferFirst(models, /^gpt-\d+(?:\.\d+)?$/);
  },
};
