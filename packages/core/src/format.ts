import type { FactSheet } from "./facts.js";
import type { FormField } from "./form.js";
import { type Problem, wordLimit } from "./grounding.js";
import { plain } from "./text.js";
import { topicOf } from "./topics.js";

/**
 * The shape of a written answer. The writer returns one text per part, so the shape is something
 * code can check and lay out, not something a prompt can only hope for.
 */
export type AnswerFormat = {
  name: "value" | "general" | "motivation" | "story" | "letter";
  /** What each paragraph does, in order. */
  parts: readonly string[];
  /** Fewer paragraphs than parts are fine down to this many. */
  least: number;
  /** Fewest and most words to aim for. Null for a single value. */
  words: readonly [number, number] | null;
  /** Parts become paragraphs. When there is little room they run on as one. */
  spaced: boolean;
  depth: Depth;
};

/** How much of it the person wants. Answers start short, because a recruiter decides in seconds. */
export type Depth = "shorter" | "usual" | "deeper";

/** The first line of every answer: enough to decide on, for a reader who stops there. */
const VERDICT = "One sentence of at most 25 words, able to stand alone";
const PARTS = {
  value: ["Just the value, or one sentence."],
  general: [
    `The answer. ${VERDICT}: it says yes, no, how or what, and hints at the proof.`,
    "The proof, 1 to 3 sentences: one example, with the detail that makes it believable.",
    "Only if it adds something, 1 sentence: what that means for this job.",
  ],
  motivation: [
    `The reason. ${VERDICT}: the one thing in this posting they want to work on, named exactly. Not praise for the company.`,
    "The proof, 1 to 3 sentences: the moment in their own work that prepared them for it.",
    "The point, 1 or 2 sentences: what they would do with it here, or look into first.",
  ],
  story: [
    `The short version. ${VERDICT}: what they sorted out, and the result.`,
    "The problem, 1 or 2 sentences: what was going wrong, or what was at stake and for whom.",
    "What they did, 2 or 3 sentences: how they worked it out, the main choice, and the reason for it when the facts give one. Say I, not we.",
    "The outcome, 1 or 2 sentences: what changed, and the takeaway if the question asks for one.",
  ],
  letter: [
    'A greeting to the company\'s team and nothing else, such as "Dear Acme team,". Without a company name, greet the hiring team.',
    "The hook, 1 or 2 sentences: one real problem or goal from the posting, and why this person wants to be the one working on it. Do not mention applying, years of experience or a job title.",
    "The proof, 3 or 4 sentences: one moment, told as a short scene. What was at stake, what they chose to do, what changed. One story, not a tour of the resume.",
    "The link, 1 to 3 sentences: which part of this job that story prepares them for, and what they would want to look into first.",
    "The close, 1 sentence: what they would like to talk through.",
    "A sign-off, a line break, then their name exactly as the facts give it.",
  ],
} as const;

type Range = readonly [number, number];
const LENGTHS: Record<"letter" | "story" | "other", Record<string, Range>> = {
  letter: { short: [110, 150], medium: [150, 210], long: [220, 290], deeper: [290, 380] },
  story: { short: [55, 80], medium: [80, 120], long: [130, 180], deeper: [200, 290] },
  other: { short: [35, 60], medium: [55, 90], long: [100, 150], deeper: [160, 240] },
};

const LETTER = /\b(motivation|covering|cover) letter\b|\bletter of (motivation|interest|intent)\b/;
const STORY = new RegExp(
  [
    "\\b(tell|share|give) (us|me)?( about)? ?(a|an|one|the|your)\\b.*\\b(time|example|experience|situation|project|system|challenge|problem|conflict|decision|mistake|failure|achievement|accomplishment|moment)",
    "\\btell (us|me) about (a|an|one|the)\\b",
    "\\bdescribe (a|an|one|the|your)\\b.*\\b(time|example|situation|project|system|challenge|problem|conflict|decision|mistake|failure|achievement|accomplishment|moment)",
    "\\b(a|an|one|the|any) ?\\w* (time|challenge|problem|conflict|obstacle|mistake|failure|project|achievement|accomplishment)s?\\b.*\\b(you|your|youve)\\b",
    "\\bexamples? of\\b.*\\b(you|your|youve)\\b",
    "\\bhow (did|have) you (solve|solved|overcome|overcame|handle|handled|deal|dealt|resolve|resolved|approach|approached)",
    "\\bwalk (us|me) through (a|an|one)\\b",
    "\\b(proud|proudest)\\b",
    "\\b(biggest|hardest|toughest|greatest|most (challenging|difficult|complex|impressive|interesting)) \\w+",
  ].join("|"),
);
const MOTIVATION =
  /^why (?!did|were|have|has|had)|\bwhy (do you want|are you|this|us|our|would you|should we|join|work)\b|\b(what|which part) \w* ?(interests|excites|attracts|draws|motivates|appeals)\b|\bwhat makes you\b|\b(good|great|right|strong) (fit|match|person|candidate)\b/;

/** Letters in an average English word, with its space and punctuation. */
const CHARS_PER_WORD = 6;
/** Below this, a letter has no room for its parts. */
const LETTER_ROOM = 130;
/** Below this, paragraphs would hold a sentence each. */
const SPACED_ROOM = 55;
/** Longer than this and the first sentence no longer reads at a glance. */
const VERDICT_WORDS = 32;

/** Picks the shape from the question, the box it goes in and the length the person likes. */
export function formatFor(
  field: FormField,
  prefs: FactSheet["prefs"],
  depth: Depth = "usual",
): AnswerFormat {
  const shaped = (name: AnswerFormat["name"], words: Range | null): AnswerFormat => ({
    name,
    parts: PARTS[name],
    least: name === "general" ? 1 : PARTS[name].length,
    words,
    spaced: name === "letter" || (words !== null && words[1] >= SPACED_ROOM),
    depth,
  });
  if (field.kind !== "longtext") return shaped("value", null);

  const asked = plain(field.label);
  const room = roomIn(field);
  const isLetter = topicOf(field) === "coverLetter" || LETTER.test(asked);
  const name =
    isLetter && room >= LETTER_ROOM
      ? "letter"
      : isLetter || MOTIVATION.test(asked)
        ? "motivation"
        : STORY.test(asked)
          ? "story"
          : "general";
  const lengths = LENGTHS[name === "letter" || name === "story" ? name : "other"];
  const wanted =
    depth === "deeper"
      ? "deeper"
      : depth === "shorter"
        ? "short"
        : (prefs["Preferred answer length"] ?? "medium");
  const [low, high] = lengths[wanted] ?? (lengths.medium as Range);
  const most = Math.min(high, Math.floor(room * 0.9));
  return shaped(name, [Math.min(low, Math.floor(most * 0.6)), most]);
}

/** How many words the box takes. */
const roomIn = ({ label, help, maxChars }: FormField): number =>
  Math.min(
    wordLimit(`${label} ${help}`) ?? Number.POSITIVE_INFINITY,
    maxChars === null ? Number.POSITIVE_INFINITY : maxChars / CHARS_PER_WORD,
  );

/** Whether the box has room for a clearly longer answer than the usual one. */
export function canGoDeeper(field: FormField): boolean {
  const usual = formatFor(field, {}).words;
  const deeper = formatFor(field, {}, "deeper").words;
  return usual !== null && deeper !== null && deeper[1] >= usual[1] * 1.4;
}

/** The parts, as instructions to the writer. */
export function describeFormat({ name, parts, least, words, depth }: AnswerFormat): string {
  if (name === "value") return "Give one paragraph: just the value, or one sentence.";
  const count = least === parts.length ? `exactly ${parts.length}` : `${least} to ${parts.length}`;
  return [
    `Give ${count} paragraphs, one text each, in this order:`,
    ...parts.map((part, index) => `${index + 1}. ${part}`),
    "If the question asks for several things, answer every one of them, in the order asked, within these paragraphs.",
    depth === "deeper" &&
      "The candidate asked for more depth, so the sentence counts above no longer apply after the first paragraph. Go into the specifics the facts hold: how they worked it out, the steps, the options, the tools, the numbers. If the facts hold no more, stop there and do not pad.",
    words && `About ${words[0]} to ${words[1]} words in all.`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** One text, laid out the way it goes into the form. */
export const layOut = (paragraphs: readonly string[], { spaced }: AnswerFormat): string =>
  spaced
    ? paragraphs.join("\n\n")
    : paragraphs
        .join(" ")
        .replace(/\s*\n\s*/g, " ")
        .trim();

const nameOf = ({ facts }: FactSheet): string | undefined =>
  facts.map(({ text }) => /^Name: ([^;]+?)[;.]?(?:$| Headline)/.exec(text)?.[1]).find(Boolean);
const count = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** Where a draft strays from its shape. These are points of style: they never hold a true answer. */
export function shapeProblems(
  paragraphs: readonly string[],
  format: AnswerFormat,
  sheet: FactSheet,
): Problem[] {
  const { name, parts, least, words } = format;
  const problems: string[] = [];
  if (paragraphs.length < least || paragraphs.length > parts.length) {
    problems.push(
      `It has ${paragraphs.length} paragraphs. Follow the format: ${least === parts.length ? "" : `${least} to `}${parts.length}.`,
    );
  } else if (name === "letter") {
    if (count(paragraphs[0] ?? "") > 10) {
      problems.push("Paragraph 1 is only the greeting.");
    }
    const signature = paragraphs.at(-1) ?? "";
    const person = nameOf(sheet);
    if (count(signature) > 10 || (person && !plain(signature).includes(plain(person)))) {
      problems.push(`The last paragraph is only a sign-off and the name ${person ?? ""}`.trim());
    }
  }
  if (name !== "value") {
    const lead = paragraphs[name === "letter" ? 1 : 0] ?? "";
    const first = count(lead.split(/(?<=[.!?])\s/)[0] ?? "");
    if (first > VERDICT_WORDS) {
      problems.push(
        `The first sentence is ${first} words. Say the point in 25 or fewer, so a recruiter gets it at a glance.`,
      );
    }
  }
  const total = count(paragraphs.join(" "));
  // A little over is fine; a page is not.
  if (words && total > words[1] * 1.25) {
    problems.push(`It is ${total} words. Cut it to ${words[1]} at most.`);
  }
  return problems.map((text) => ({ kind: "style", text }));
}
