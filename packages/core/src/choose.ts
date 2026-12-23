import { plain, words } from "./text.js";

const YES = /^(yes|yep|true|i do|i am|i have|i will|i agree|i consent|agree|accept)\b/;
const NO = /^(no|nope|false|i do not|i dont|i am not|im not|i have not|i will not|disagree)\b/;
const DECLINE =
  /(decline|prefer not|rather not|dont wish|do not wish|not wish to|dont want|do not want|choose not|not to (say|answer|disclose|identify|specify)|undisclosed|not disclosed)/;
const FILLER = new Set(["the", "a", "an", "of", "or", "and", "to", "in", "is", "i", "my", "am"]);

export const isDecline = (value: string): boolean => DECLINE.test(plain(value));

/** Placeholder entries such as "Select..." that are never a real answer. */
export const isPlaceholder = (option: string): boolean =>
  /^(|select|select one|select an option|please select.*|choose.*|click here.*|none selected)$/.test(
    plain(option),
  );

/**
 * The option that means the same as `wanted`, or `null`. It would rather ask the person than pick a
 * near miss: "Male" never matches "Female", and two equally good options match neither.
 */
export function matchOption(wanted: string, options: readonly string[]): string | null {
  const target = plain(wanted);
  if (target === "") return null;
  const usable = options.filter((option) => !isPlaceholder(option));

  const exact = usable.find((option) => plain(option) === target);
  if (exact !== undefined) return exact;

  if (isDecline(wanted)) return usable.find(isDecline) ?? null;

  const only = (matches: string[]): string | null =>
    matches.length === 1 ? (matches[0] ?? null) : null;
  const candidates = usable.filter((option) => !isDecline(option));
  if (/^(yes|no)$/.test(target)) {
    return only(candidates.filter((option) => (target === "yes" ? YES : NO).test(plain(option))));
  }

  const starts = candidates.filter((option) => plain(option).startsWith(`${target} `));
  if (starts.length > 0) {
    // "India" is "India +91"; "United States" is not "United States Minor Outlying Islands".
    const shortest = [...starts].sort((a, b) => a.length - b.length);
    if (starts.length === 1 || words(shortest[0] ?? "").length < words(shortest[1] ?? "").length) {
      return shortest[0] ?? null;
    }
  }

  const wantedWords = new Set(words(wanted).filter((word) => !FILLER.has(word)));
  const negated = (value: string) => /\b(not|no|never|dont)\b/.test(plain(value));
  const scored = candidates
    .map((option) => {
      const optionWords = new Set(words(option).filter((word) => !FILLER.has(word)));
      const shared = [...wantedWords].filter((word) => optionWords.has(word)).length;
      return { option, score: shared / Math.max(1, wantedWords.size + optionWords.size - shared) };
    })
    .filter(({ option, score }) => score >= 0.5 && negated(option) === negated(wanted))
    .sort((a, b) => b.score - a.score);
  if (scored.length === 0 || scored[0]?.score === scored[1]?.score) return null;
  return scored[0]?.option ?? null;
}
