import { type Dialect, kindForStatus, preferFirst } from "./dialect.js";
import { at, list, str } from "./json.js";
import type { ModelInfo, ProviderErrorKind } from "./types.js";

const ORIGIN = "https://api.anthropic.com";
const API_VERSION = "2023-06-01";

/**
 * Claude needs a limit, and hidden thinking counts towards it. Every current model takes this much.
 * OpenAI and Gemini use the model's own maximum when no limit is sent, so they are sent none.
 */
const MAX_TOKENS = 64_000;

const ERROR_KINDS: Record<string, ProviderErrorKind> = {
  overloaded_error: "overloaded",
  rate_limit_error: "rate_limit",
  authentication_error: "auth",
  permission_error: "no_access",
  billing_error: "billing",
  not_found_error: "no_model",
  timeout_error: "timeout",
  invalid_request_error: "invalid_request",
};

// More exact than the type: a spending cap arrives as a rate limit but does not pass by waiting.
const CODE_KINDS: Record<string, ProviderErrorKind> = {
  enforced_spend_limit_reached: "billing",
  organization_on_hold: "no_access",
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

  completion(request, { apiKey, model }, { schema, effort }) {
    const config = {
      ...(schema ? { format: { type: "json_schema", schema: request.schema } } : {}),
      ...(effort ? { effort } : {}),
    };
    return {
      url: `${ORIGIN}/v1/messages`,
      headers: headers(apiKey),
      body: {
        model,
        max_tokens: MAX_TOKENS,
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
    const code = CODE_KINDS[str(at(body, "error", "details", "error_code"))];
    if (code) return { kind: code };
    // These have no code of their own, so they are told apart by their text; the text is not kept.
    const words = str(at(body, "error", "message"));
    if (/credit balance|usage limits/i.test(words)) return { kind: "billing" };
    if (/^CORS requests are not allowed/i.test(words)) return { kind: "no_access" };
    return { kind: ERROR_KINDS[str(at(body, "error", "type"))] ?? kindForStatus(status) };
  },

  readModels(body) {
    const models: ModelInfo[] = list(at(body, "data")).flatMap((item) => {
      const id = str(at(item, "id"));
      return id === "" ? [] : [{ id, displayName: str(at(item, "display_name")) || id }];
    });
    return preferFirst(models, /sonnet/);
  },
};
