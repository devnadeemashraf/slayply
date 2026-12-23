import { z } from "zod";

/**
 * The one thing the core needs from an AI provider: a question in, checked JSON out. The extension
 * supplies it (ports and adapters), so everything in this package runs in tests without a network.
 */
export type Question<T> = { name: string; schema: z.ZodType<T>; system: string; prompt: string };
export type Ask = <T>(question: Question<T>) => Promise<T>;

/** The JSON Schema for a question: every key required and no extras, as all three providers need. */
export function wireSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _, ...json } = z.toJSONSchema(schema) as Record<string, unknown>;
  return json;
}
