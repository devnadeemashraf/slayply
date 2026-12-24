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

/**
 * Marks a fact as the person's own sentence about themselves. The writer may use its words as they
 * are, while everything else has to be told and not copied.
 */
export const OWN_WORDS = "In their own words";
const isOwnWords = ({ text }: Fact): boolean =>
  /^(In their own words|Standard answer on)\b/.test(text);

/** Facts that read like lines of a resume. */
export const resumeFacts = ({ facts }: FactSheet): Fact[] => facts.filter((f) => !isOwnWords(f));

/** Everything the writer may know about the person. It never holds contact details. */
export type FactSheet = {
  facts: Fact[];
  stories: Fact[];
  /** How they like to sound, for example `Writing tone: warm`. */
  prefs: Record<string, string>;
  /** Things that must never be claimed. */
  rules: string[];
};
