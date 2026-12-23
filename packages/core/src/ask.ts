import { z } from "zod";

/**
 * The one thing the core needs from an AI provider: a question in, checked JSON out. The extension
 * supplies it (ports and adapters), so everything in this package runs in tests without a network.
 */
export type Question<T> = {
  name: string;
  schema: z.ZodType<T>;
  system: string;
  prompt: string;
  /** How much thinking it deserves: copying facts out takes little, writing takes more. */
  effort: "low" | "medium";
};
export type Ask = <T>(question: Question<T>) => Promise<T>;

/** The smallest real question. It proves that a key and a model can answer, not only connect. */
export const TRIAL: Question<{ ready: boolean }> = {
  name: "trial",
  schema: z.object({ ready: z.boolean() }),
  system: "You are being checked before use. Set ready to true.",
  prompt: "Are you ready?",
  effort: "low",
};

/** The JSON Schema for a question: every key required and no extras, as all three providers need. */
export function wireSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _, ...json } = z.toJSONSchema(schema) as Record<string, unknown>;
  return json;
}
