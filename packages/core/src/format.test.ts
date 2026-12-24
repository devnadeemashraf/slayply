import { describe, expect, it } from "vitest";
import {
  canGoDeeper,
  describeFormat,
  type FactSheet,
  type FormField,
  formatFor,
  layOut,
  resumeProblems,
  shapeProblems,
} from "./index.js";

const field = (label: string, extra: Partial<FormField> = {}): FormField => ({
  ref: "0:1",
  kind: "longtext",
  label,
  help: "",
  options: [],
  search: false,
  required: true,
  maxChars: null,
  hint: "",
  filled: false,
  ...extra,
});
const SHEET: FactSheet = {
  facts: [
    { id: "F01", text: "Name: Asha Rao; Headline: Backend engineer." },
    {
      id: "F02",
      text: "At Northwind (Backend engineer): moved invoicing from MySQL to Postgres while it kept running; no invoice was lost.",
    },
    {
      id: "F03",
      text: "In their own words, what they enjoy about the work: finding out why a number is wrong when everyone has given up on it.",
    },
  ],
  stories: [],
  prefs: {},
  rules: [],
};

describe("formatFor", () => {
  it.each([
    ["Cover Letter", "letter"],
    ["Motivation letter", "letter"],
    ["Why Acme?", "motivation"],
    ["Why do you want to work here?", "motivation"],
    ["What interests you about this role?", "motivation"],
    ["What makes you a good fit?", "motivation"],
    [
      "One challenge you faced, how you figured it out, how you solved it and what you learned?",
      "story",
    ],
    ["Tell us about a time you disagreed with a colleague", "story"],
    ["Describe a project you are proud of", "story"],
    ["Share an example of how you handled a difficult customer", "story"],
    ["What is the hardest bug you have fixed?", "story"],
    ["How did you overcome a setback?", "story"],
    ["How have you used Kafka in production?", "general"],
    ["Tell us about yourself", "general"],
    ["Why did you leave your last job?", "general"],
    ["Anything else we should know?", "general"],
  ])("%s: %s", (label, name) => expect(formatFor(field(label), {}).name).toBe(name));

  it("keeps a one-line box to a value", () => {
    const format = formatFor(field("Why Acme?", { kind: "text" }), {});
    expect(format).toMatchObject({ name: "value", words: null, spaced: false });
  });

  it("starts short, follows the length the person likes, and grows on request", () => {
    const most = (length: string | undefined, depth?: "shorter" | "deeper") =>
      formatFor(
        field("Describe a project"),
        length ? { "Preferred answer length": length } : {},
        depth,
      ).words?.[1] ?? 0;
    expect(most(undefined)).toBeLessThanOrEqual(120);
    expect(most("short")).toBeLessThan(most("medium"));
    expect(most("medium")).toBeLessThan(most("long"));
    expect(most("long")).toBeLessThan(most("short", "deeper"));
    expect(most("long", "shorter")).toBe(most("short"));
  });

  it("fits the box: fewer words, one block, and no letter where there is no room", () => {
    const tiny = formatFor(field("Cover letter", { maxChars: 300 }), {});
    expect(tiny).toMatchObject({ name: "motivation", spaced: false });
    expect(tiny.words?.[1]).toBeLessThanOrEqual(45);
    expect(formatFor(field("Why us? (max 60 words)"), {}).words?.[1]).toBeLessThanOrEqual(54);
    expect(layOut(["One.", "Two."], tiny)).toBe("One. Two.");
    expect(layOut(["One.", "Two."], formatFor(field("Why us?"), {}))).toBe("One.\n\nTwo.");
  });

  it("offers more depth only where the box has room for it", () => {
    expect(canGoDeeper(field("Why us?"))).toBe(true);
    expect(canGoDeeper(field("Why us?", { maxChars: 400 }))).toBe(false);
    expect(canGoDeeper(field("Why us?", { kind: "text" }))).toBe(false);
  });

  it("tells the writer to answer every part of a question", () => {
    const text = describeFormat(formatFor(field("Describe a challenge"), {}));
    expect(text).toContain("exactly 4 paragraphs");
    expect(text).toContain("answer every one of them, in the order asked");
  });
});

describe("shapeProblems", () => {
  const letter = formatFor(field("Cover letter"), {});
  const good = ["Dear Acme team,", "Hook.", "Proof.", "Link.", "Close.", "Best,\nAsha Rao"];
  const texts = (paragraphs: string[], format = letter) =>
    shapeProblems(paragraphs, format, SHEET).map(({ text }) => text);

  it("passes a letter with every part", () => expect(texts(good)).toEqual([]));
  it("wants a bare greeting, and a sign-off with the person's name", () => {
    expect(texts([`Dear Acme team, ${"word ".repeat(12)}`, ...good.slice(1)])).toHaveLength(1);
    expect(texts([...good.slice(0, 5), "Best,\nSomeone Else"])[0]).toContain("Asha Rao");
  });
  it("wants the parts, a first sentence that reads at a glance, and not a page", () => {
    const why = formatFor(field("Why us?"), {});
    expect(texts(["One."], why)[0]).toContain("Follow the format: 3.");
    expect(texts([`${"word ".repeat(40)}.`, "b", "c"], why)[0]).toContain("at a glance");
    expect(texts(["Yes.", "word ".repeat(150), "c"], why)[0]).toContain("Cut it to 90");
  });
});

describe("resumeProblems", () => {
  const kinds = (text: string) => resumeProblems(text, SHEET);
  it.each([
    [
      "a line copied from it",
      "There I moved invoicing from MySQL to Postgres while it kept running.",
    ],
    ["its opening", "As a backend engineer with a lot behind me, I like Acme."],
    ["years of experience", "With over five years in billing, I like Acme."],
    ["a list of deeds", "I did this. I did that. I built it. I ran it."],
  ])("catches %s", (_, text) => expect(kinds(text)).toHaveLength(1));

  it("lets a result be quoted exactly, because its figures have to be", () => {
    const text = "Failed payments fell from 4% to 0.5% in the first month.";
    const facts = [{ id: "F01", text: `At Northwind: ${text}` }];
    expect(resumeProblems(text, { ...SHEET, facts })).toEqual([]);
  });

  it("lets the person's own words through, and a story told afresh", () => {
    expect(
      kinds("What I like is finding out why a number is wrong when everyone has given up on it."),
    ).toEqual([]);
    expect(
      kinds(
        "Customers were still being billed, so stopping was not an option. I ran both databases side by side until the numbers agreed. Nothing got lost.",
      ),
    ).toEqual([]);
  });
});
