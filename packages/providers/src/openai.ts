import { type Dialect, type Failure, kindForStatus, preferFirst } from "./dialect.js";
import { at, list, str } from "./json.js";
import type { ProviderErrorKind } from "./types.js";

const ORIGIN = "https://api.openai.com";

// `GET /v1/models` has no capability fields, so chat models are picked out by their id.
const CHAT_MODEL = /^(gpt-|chatgpt-|o\d)/;
const NOT_CHAT =
  /(embedding|audio|realtime|image|tts|transcribe|moderation|search|instruct|codex|davinci|babbage|whisper|dall-e|-pro)/;

const ERROR_KINDS: Record<string, ProviderErrorKind> = {
  insufficient_quota: "billing",
  billing_not_active: "billing",
  credit_balance_exhausted: "billing",
  organization_spend_limit_exceeded: "billing",
  project_spend_limit_exceeded: "billing",
  api_key_spend_limit_exceeded: "billing",
  organization_usage_limit_exceeded: "billing",
  rate_limit_exceeded: "rate_limit",
  slow_down: "rate_limit",
  server_is_overloaded: "overloaded",
  invalid_api_key: "auth",
  model_not_found: "no_model",
  unsupported_country_region_territory: "no_access",
};

const headers = (apiKey: string) => ({ authorization: `Bearer ${apiKey}` });

function readError(error: unknown): Failure | undefined {
  const words = str(at(error, "message"));
  // One question alone is over the account's limit, so it never fits however long you wait.
  if (/request too large/i.test(words)) return { kind: "plan" };
  if (/\bper day\b/i.test(words)) return { kind: "daily_limit" };
  if (/organization must be verified/i.test(words)) return { kind: "no_access" };
  const kind = ERROR_KINDS[str(at(error, "code"))] ?? ERROR_KINDS[str(at(error, "type"))];
  return kind && { kind };
}

export const openai: Dialect = {
  id: "openai",
  origin: ORIGIN,

  completion: (request, { apiKey, model }, { schema, effort }) => ({
    url: `${ORIGIN}/v1/chat/completions`,
    headers: headers(apiKey),
    body: {
      model,
      stream: true,
      messages: [
        { role: "system", content: request.system },
        { role: "user", content: request.prompt },
      ],
      ...(effort ? { reasoning_effort: effort } : {}),
      ...(schema
        ? {
            response_format: {
              type: "json_schema",
              json_schema: { name: request.schemaName, strict: true, schema: request.schema },
            },
          }
        : {}),
    },
  }),

  models: (apiKey) => ({ url: `${ORIGIN}/v1/models`, headers: headers(apiKey) }),

  readEvent(event, payload) {
    if (event.data === "[DONE]") return [{ type: "end" }];
    const error = at(payload, "error");
    if (error !== undefined && error !== null) {
      return [{ type: "fail", ...(readError(error) ?? { kind: "upstream" }) }];
    }
    const choice = at(payload, "choices", 0);
    const finish = at(choice, "finish_reason");
    if (finish === "length") return [{ type: "fail", kind: "truncated" }];
    if (finish === "content_filter" || str(at(choice, "delta", "refusal")) !== "") {
      return [{ type: "fail", kind: "refused" }];
    }
    const text = str(at(choice, "delta", "content"));
    return [
      ...(text === "" ? [] : [{ type: "text" as const, text }]),
      // The reply is whole here, so a connection lost before "[DONE]" costs nothing.
      ...(finish === "stop" ? [{ type: "end" as const }] : []),
    ];
  },

  readFailure: (status, body) => readError(at(body, "error")) ?? { kind: kindForStatus(status) },

  readModels(body) {
    const models = list(at(body, "data"))
      .map((item) => ({ id: str(at(item, "id")), created: Number(at(item, "created")) || 0 }))
      .filter(({ id }) => CHAT_MODEL.test(id) && !NOT_CHAT.test(id))
      .sort((a, b) => b.created - a.created)
      .map(({ id }) => ({ id, displayName: id }));
    // Sol is OpenAI's everyday line. Before GPT-5.6 the everyday model had no name of its own.
    const everyday = models.some(({ id }) => /-sol$/.test(id)) ? /-sol$/ : /^gpt-\d+(?:\.\d+)?$/;
    return preferFirst(models, everyday);
  },
};
