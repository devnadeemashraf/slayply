import { type FactSheet, resumeFacts } from "./facts.js";
import { plain, words } from "./text.js";

/** A problem found by code, worded so it can be sent back to the writer as an instruction. */
export type Problem = {
  /** `claim`: says something the facts do not. `limit`: breaks the form's rule. `style`: reads badly. */
  kind: "claim" | "limit" | "style";
  text: string;
};

export type DraftToCheck = {
  answer: string;
  factIds: string[];
  question: string;
  maxChars: number | null;
  maxWords: number | null;
};

export type CheckContext = {
  sheet: FactSheet;
  /** Job posting, title and company: names and numbers from here may be repeated. */
  jobText: string;
};

const NUMBER_WORDS: Record<string, string> = {
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
  fifteen: "15",
  twenty: "20",
  thirty: "30",
  forty: "40",
  fifty: "50",
  hundred: "100",
  hundreds: "100",
  thousand: "1000",
  thousands: "1000",
  million: "1000000",
  millions: "1000000",
  billion: "1000000000",
  dozen: "12",
  dozens: "12",
};

/** Digits as the reader would compare them: "1,200" is "1200" and "40.0" is "40". */
export function numbersIn(text: string): Set<string> {
  const found = new Set<string>();
  for (const [raw] of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const value = Number(raw.replaceAll(",", ""));
    if (Number.isFinite(value)) found.add(String(value));
  }
  for (const word of plain(text).split(" ")) {
    const digits = NUMBER_WORDS[word];
    if (digits !== undefined) found.add(digits);
  }
  return found;
}

const ORDINARY = new Set(
  (
    "i im ive id ill monday tuesday wednesday thursday friday saturday sunday january february march " +
    "april may june july august september october november december english ai ml api apis ui ux qa " +
    "pr prs ci cd kpi kpis okr okrs saas b2b b2c ceo cto cfo coo vp hr it us"
  ).split(" "),
);

/** Names of companies, products and tools: capitalised mid-sentence, or oddly capitalised anywhere. */
function namesIn(text: string): string[] {
  const found = new Set<string>();
  for (const sentence of text.split(/(?<=[.!?:])\s+|\n+/)) {
    for (const [index, raw] of sentence.trim().split(/\s+/).entries()) {
      const word = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}+#]+$/gu, "").replace(/[’']s$/, "");
      if (word.length < 2) continue;
      const odd = /\p{Ll}\p{Lu}|\p{Lu}{2,}|\p{L}\d/u.test(word);
      const capital = /^\p{Lu}/u.test(word);
      if (!(odd || (capital && index > 0))) continue;
      if (!ORDINARY.has(plain(word))) found.add(word);
    }
  }
  return [...found];
}

/** Phrases that mark a text as machine-written or as filler that fits any candidate. */
const STOCK_PHRASES = [
  "thrilled",
  "excited to apply",
  "i am excited",
  "im excited",
  "passionate about",
  "deeply passionate",
  "proven track record",
  "track record of",
  "fast paced",
  "cutting edge",
  "state of the art",
  "leverage",
  "leveraging",
  "leveraged",
  "delve",
  "synergy",
  "synergies",
  "seamless",
  "seamlessly",
  "testament to",
  "tapestry",
  "game changer",
  "game changing",
  "unwavering",
  "resonates",
  "resonate with",
  "aligns perfectly",
  "perfectly aligns",
  "align perfectly",
  "aligns with my",
  "at the intersection of",
  "in todays",
  "ever evolving",
  "hit the ground running",
  "honed my",
  "i have honed",
  "look no further",
  "unique opportunity",
  "make a meaningful impact",
  "meaningful impact",
  "furthermore",
  "moreover",
  "in conclusion",
  "additionally",
  "i am writing to",
  "i believe i would be",
  "i am confident that",
  "im confident that",
  "wealth of experience",
  "spearheaded",
  "utilize",
  "utilized",
  "multifaceted",
  "strong foundation",
  "dynamic environment",
  "world class",
  "best in class",
  "transformative",
  "eager to contribute",
  "valuable asset",
  "perfect fit",
  "ideal candidate",
  "welcome the opportunity",
  "thank you for your consideration",
  "thank you for considering",
  "what excites me",
  "esteemed",
  "pivotal",
  "underscores",
  "fostering",
  "drive innovation",
  "diverse skill set",
  "skill set",
];
const NOT_JUST =
  /\b(?:not|isnt|wasnt|arent|dont)\s+(?:just|only|merely|simply)\b[^.!?]{3,80}\b(?:but|its|it is|they|also)\b/;

/**
 * Everything about a draft that code can prove wrong. A number or a name that is in neither the
 * cited facts nor the job is treated as invented, because that is the costliest mistake here.
 */
export function checkDraft(draft: DraftToCheck, { sheet, jobText }: CheckContext): Problem[] {
  const problems: Problem[] = [];
  const answer = draft.answer.trim();
  if (answer === "") return [{ kind: "limit", text: "The answer is empty." }];

  const byId = new Map([...sheet.facts, ...sheet.stories].map((fact) => [fact.id, fact.text]));
  const unknown = draft.factIds.filter((id) => !byId.has(id));
  if (unknown.length > 0) {
    problems.push({ kind: "claim", text: `These fact IDs do not exist: ${unknown.join(", ")}.` });
  }

  const cited = draft.factIds.map((id) => byId.get(id) ?? "").join("\n");
  const context = `${jobText}\n${draft.question}`;
  const allowedNumbers = numbersIn(`${cited}\n${context}`);
  const inventedNumbers = [...numbersIn(answer)].filter((n) => !allowedNumbers.has(n));
  if (inventedNumbers.length > 0) {
    problems.push({
      kind: "claim",
      text: `These numbers are not in the facts you cited: ${inventedNumbers.join(", ")}. Use a number exactly as a cited fact gives it, or leave it out.`,
    });
  }

  const everything = plain([...byId.values(), context].join("\n"));
  const inventedNames = namesIn(answer).filter((name) => !everything.includes(plain(name)));
  if (inventedNames.length > 0) {
    problems.push({
      kind: "claim",
      text: `These names are in neither the facts nor the posting: ${inventedNames.join(", ")}. Remove them.`,
    });
  }

  if (draft.maxChars !== null && answer.length > draft.maxChars) {
    problems.push({
      kind: "limit",
      text: `It is ${answer.length} characters and the form allows ${draft.maxChars}. Cut it to under ${Math.floor(draft.maxChars * 0.95)}.`,
    });
  }
  const count = answer.split(/\s+/).length;
  if (draft.maxWords !== null && count > draft.maxWords) {
    problems.push({
      kind: "limit",
      text: `It is ${count} words and the question allows ${draft.maxWords}.`,
    });
  }

  const source = plain(`${[...byId.values()].join("\n")}\n${draft.question}`);
  const text = ` ${plain(answer)} `;
  const avoid = (sheet.prefs["Phrases to avoid"] ?? "").split(",").map(plain).filter(Boolean);
  const stock = [...STOCK_PHRASES.filter((phrase) => !source.includes(phrase)), ...avoid].filter(
    (phrase) => text.includes(` ${phrase} `),
  );
  if (stock.length > 0) {
    problems.push({
      kind: "style",
      text: `Say it plainly, without these phrases: ${[...new Set(stock)].join("; ")}.`,
    });
  }
  if (/[—–]\s|\s[—–]/.test(answer)) {
    problems.push({
      kind: "style",
      text: "Do not use dashes to join clauses. Use a full stop or a comma.",
    });
  }
  if (NOT_JUST.test(text)) {
    problems.push({
      kind: "style",
      text: 'Drop the "not just X, but Y" pattern. State the point once.',
    });
  }
  if (/\*\*|^#{1,4}\s|^\s*[-*]\s/m.test(answer)) {
    problems.push({
      kind: "style",
      text: "Plain sentences only: no markdown and no bullet points.",
    });
  }
  return problems;
}

/** This many words in a row from one fact is a copy, not a coincidence. */
const COPIED_WORDS = 8;
const RESUME_OPENING =
  /^(as an? |with (over |more than |nearly |around )?\w+ years|i am an? |im an? |my name is|i have (over |more than )?\w+ years|i am applying|im applying|i would like to apply)/;

/**
 * Where an answer reads like the resume over again. The reader already has the resume, so a line
 * copied from it, or a run of "I did, I did, I did", tells them nothing new.
 */
export function resumeProblems(body: string, sheet: FactSheet): Problem[] {
  const problems: string[] = [];
  const said = ` ${words(body).join(" ")} `;
  for (const { text } of resumeFacts(sheet)) {
    const fact = words(text);
    const at = fact.findIndex((_, index) => {
      const run = fact.slice(index, index + COPIED_WORDS);
      // A result with a figure in it has to be repeated exactly, so it is never a copy.
      return (
        run.length === COPIED_WORDS &&
        !run.some((word) => /\d/.test(word)) &&
        said.includes(` ${run.join(" ")} `)
      );
    });
    if (at < 0) continue;
    problems.push(
      `"${fact.slice(at, at + COPIED_WORDS).join(" ")}" is copied from the resume. Tell it the way they would say it out loud, with what was at stake.`,
    );
  }
  if (RESUME_OPENING.test(plain(body))) {
    problems.push("It opens like a resume summary. Open with the point.");
  }
  const starts = body.split(/(?<=[.!?])\s+/).map((sentence) => /^I\b/.test(sentence));
  if (starts.some((_, index) => index >= 3 && starts.slice(index - 3, index + 1).every(Boolean))) {
    problems.push("Four sentences in a row start with I. Vary how they begin.");
  }
  return problems.map((text) => ({ kind: "style", text }));
}

const AI_RULE =
  /[^.!?\n]*\b(?:(?:do not|don't|please avoid|without|not) (?:use |using |the use of |rely(?:ing)? on )?(?:any )?(?:ai\b|chatgpt|llms?\b|generative|artificial intelligence)|(?:ai|artificial intelligence|chatgpt)[- ](?:policy|generated|written|assisted)|your own words|written by you|non-ai[- ]assisted)[^.!?\n]*[.!?]?/i;

/** What an employer says about using AI on the application, so the person reads it before sending. */
export function aiRuleIn(texts: readonly string[]): string | null {
  for (const text of texts) {
    const found = AI_RULE.exec(text)?.[0].trim();
    if (found) return found.slice(0, 300);
  }
  return null;
}

/** A word limit written into the question, such as "in 200 words or less". */
export function wordLimit(text: string): number | null {
  const match =
    /(?:max(?:imum)?|up to|under|within|in|no more than|at most|limit(?: of)?:?)\s*(?:of\s*)?(\d{2,4})\s*words/i.exec(
      text,
    ) ??
    /(\d{2,4})\s*words?\s*(?:or (?:less|fewer)|max(?:imum)?|limit)/i.exec(text) ??
    /\b\d{1,3}\s*(?:-|–|to)\s*(\d{2,4})\s*words/i.exec(text);
  const limit = Number(match?.[1]);
  return Number.isFinite(limit) && limit >= 10 ? limit : null;
}
