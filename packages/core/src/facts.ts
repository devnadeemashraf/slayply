import { z } from "zod";
import { FACT_ID_PATTERN, LIMITS, STORY_ID_PATTERN } from "./limits.js";

const factText = z.string().trim().min(1).max(LIMITS.factChars);

export const factSchema = z.strictObject({ id: z.string().regex(FACT_ID_PATTERN), text: factText });
export const storySchema = z.strictObject({
  id: z.string().regex(STORY_ID_PATTERN),
  text: factText,
});

/** One thing the person said is true about them. Answers may only claim what a fact says. */
export type Fact = { id: string; text: string };

/** Everything the writer may know about the person. It never holds contact details. */
export type FactSheet = {
  facts: Fact[];
  stories: Fact[];
  /** How they like to sound, for example `Writing tone: warm`. */
  prefs: Record<string, string>;
  /** Things that must never be claimed. */
  rules: string[];
};
