import { type Dialect, kindForStatus, MAX_OUTPUT_TOKENS, preferFirst } from "./dialect.js";
import { at, list, str } from "./json.js";
import type { ModelInfo, ProviderErrorKind } from "./types.js";

const ORIGIN = "https://api.anthropic.com";
const API_VERSION = "2023-06-01";

/** Models from 4.5 on take `effort`; older ones answer 400 to it. */
const TAKES_EFFORT = /^claude-(?:fable|mythos|opus|sonnet)-(?:5|4-[5-9])|^claude-haiku-[5-9]/;

const ERROR_KINDS: Record<string, ProviderErrorKind> = {
  overloaded_error: "overloaded",
  rate_limit_error: "rate_limit",
  authentication_error: "auth",
  permission_error: "auth",
  billing_error: "billing",
  invalid_request_error: "invalid_request",
};

const STOP_FAILURES: Record<string, ProviderErrorKind> = {
  max_tokens: "truncated",
  model_context_window_exceeded: "truncated",
  refusal: "refused",
  schema_enforcement_failed: "bad_reply",
};

const headers = (apiKey: string) => ({
  "x-api-key": apiKey,
  "anthropic-version": API_VERSION,
  // Required for calls from an extension page: the key belongs to the person using it.
  "anthropic-dangerous-direct-browser-access": "true",
});

export const claude: Dialect = {
  id: "anthropic",
  origin: ORIGIN,

  completion(request, { apiKey, model, effort }, withSchema) {
    const config = {
      ...(withSchema ? { format: { type: "json_schema", schema: request.schema } } : {}),
      ...(effort && TAKES_EFFORT.test(model) ? { effort } : {}),
    };
    return {
      url: `${ORIGIN}/v1/messages`,
      headers: headers(apiKey),
      body: {
        model,
        max_tokens: MAX_OUTPUT_TOKENS,
        stream: true,
        system: request.system,
        messages: [{ role: "user", content: request.prompt }],
        ...(Object.keys(config).length > 0 ? { output_config: config } : {}),
      },
    };
  },

  models: (apiKey) => ({ url: `${ORIGIN}/v1/models?limit=1000`, headers: headers(apiKey) }),

  readEvent(event, payload) {
    if (event.event === "error") {
      return [{ type: "fail", kind: ERROR_KINDS[str(at(payload, "error", "type"))] ?? "upstream" }];
    }
    if (event.event === "content_block_delta" && at(payload, "delta", "type") === "text_delta") {
      return [{ type: "text", text: str(at(payload, "delta", "text")) }];
    }
    if (event.event === "message_delta") {
      const kind = STOP_FAILURES[str(at(payload, "delta", "stop_reason"))];
      return kind ? [{ type: "fail", kind }] : [];
    }
    return event.event === "message_stop" ? [{ type: "end" }] : [];
  },

  readFailure(status, body) {
    // An empty balance arrives as a plain 400, so it is told apart by its text; the text is not kept.
    if (/credit balance/i.test(str(at(body, "error", "message")))) return "billing";
    return ERROR_KINDS[str(at(body, "error", "type"))] ?? kindForStatus(status);
  },

  readModels(body) {
    const models: ModelInfo[] = list(at(body, "data")).flatMap((item) => {
      const id = str(at(item, "id"));
      return id === "" ? [] : [{ id, displayName: str(at(item, "display_name")) || id }];
    });
    return preferFirst(models, /sonnet/);
  },
};
