import type { Route } from "playwright-core";
import { reply } from "./fake-claude.js";

const MODELS = [
  ["gemini-4-neon", "Gemini 4 Neon"],
  ["gemini-4-hydrogen", "Gemini 4 Hydrogen"],
  ["gemini-helium", "Gemini Helium"],
];

/** Google's own error for a used-up quota. A quota of zero has no `quotaValue`. */
const quotaError = (model: string, limit: number) => ({
  error: {
    code: 429,
    status: "RESOURCE_EXHAUSTED",
    message: `You exceeded your current quota. * Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: ${limit}, model: ${model}\nPlease retry in 1.2s.`,
    details: [
      {
        "@type": "type.googleapis.com/google.rpc.QuotaFailure",
        violations: [
          {
            quotaMetric: "generativelanguage.googleapis.com/generate_content_free_tier_requests",
            quotaId: "GenerateRequestsPerMinutePerProjectPerModel-FreeTier",
            quotaDimensions: { location: "global", model },
            ...(limit > 0 ? { quotaValue: String(limit) } : {}),
          },
        ],
      },
      { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "1s" },
    ],
  },
});

/** A free Gemini key: Neon is not included, and the first resume comes too soon after the last question. */
export function fakeGemini() {
  const models: string[] = [];
  let limited = false;
  const handle = async (route: Route) => {
    const url = route.request().url();
    const model = /models\/([^:]+):/.exec(url)?.[1];
    if (!model) {
      await route.fulfill({
        json: {
          models: MODELS.map(([id, displayName]) => ({
            name: `models/${id}`,
            displayName,
            supportedGenerationMethods: ["generateContent"],
          })),
        },
      });
      return;
    }
    models.push(model);
    if (model === "gemini-4-neon") {
      await route.fulfill({ status: 429, json: quotaError(model, 0) });
      return;
    }
    const { generationConfig, contents } = route.request().postDataJSON();
    const { properties } = generationConfig.responseJsonSchema;
    if ("experience" in properties && !limited) {
      limited = true;
      await route.fulfill({ status: 429, json: quotaError(model, 5) });
      return;
    }
    const text = JSON.stringify(reply(properties, contents[0].parts[0].text));
    const chunks = [
      { candidates: [{ content: { parts: [{ text: "Thinking about it", thought: true }] } }] },
      { candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }] },
    ];
    await route.fulfill({
      contentType: "text/event-stream",
      body: chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\r\n\r\n`).join(""),
    });
  };
  return { handle, models };
}
