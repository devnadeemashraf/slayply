import { describe, expect, it } from "vitest";
import { aiRuleIn, checkDraft, type FactSheet, wordLimit } from "./index.js";

const SHEET: FactSheet = {
  facts: [
    {
      id: "F01",
      text: "At Northwind (Backend engineer): moved billing to Postgres; cut failed payments by 40%; saved 1,200 support tickets a month.",
    },
    { id: "F02", text: "At Contoso I owned: search on Elasticsearch, a team of 6." },
  ],
  stories: [],
  prefs: { "Phrases to avoid": "circle back, synergy" },
  rules: [],
};
const check = (answer: string, extra: Partial<Parameters<typeof checkDraft>[0]> = {}) =>
  checkDraft(
    { answer, factIds: ["F01"], question: "Why us?", maxChars: null, maxWords: null, ...extra },
    { sheet: SHEET, jobText: "Acme is hiring a payments engineer. We process 9 million invoices." },
  );
const kinds = (answer: string, extra = {}) => check(answer, extra).map(({ kind }) => kind);

describe("checkDraft", () => {
  it("passes a plain answer that repeats its facts", () => {
    expect(
      check(
        "At Northwind I moved billing to Postgres, which cut failed payments by 40% and saved 1200 tickets a month. Acme's nine million invoices look like the same problem at a larger size.",
      ),
    ).toEqual([]);
  });
  it.each([
    ["an invented number", "I cut failed payments by 60%."],
    ["an invented number in words", "I led twelve people on billing."],
    ["a number from a fact that is not cited", "I ran a team of 6."],
    ["an invented employer", "I moved billing to Postgres at Globex."],
    ["an invented tool", "I moved billing from MongoDB to Postgres."],
  ])("catches %s", (_, answer) => expect(kinds(answer)).toContain("claim"));

  it("catches a fact ID that does not exist", () => {
    expect(kinds("I moved billing to Postgres.", { factIds: ["F99"] })).toContain("claim");
  });
  it.each([
    "I am thrilled to apply, because billing is what I do.",
    "I moved billing to Postgres — it took a quarter.",
    "It was not just a migration, but a new way to bill.",
    "**Billing** is what I do.",
    "Happy to circle back on billing.",
  ])("catches machine-written style: %s", (answer) => expect(kinds(answer)).toContain("style"));

  it("holds the form's limits", () => {
    expect(kinds("I moved billing to Postgres.", { maxChars: 10 })).toEqual(["limit"]);
    expect(kinds("I moved billing to Postgres.", { maxWords: 3 })).toEqual(["limit"]);
    expect(kinds("   ")).toEqual(["limit"]);
  });
  it("allows a stock phrase the person or the question used first", () => {
    expect(
      kinds("Leverage in deals comes from price.", { question: "What does leverage mean to you?" }),
    ).toEqual([]);
  });
});

describe("aiRuleIn", () => {
  it.each([
    "Please do not use AI assistants during the application process.",
    "Write it yourself, in your own words.",
    "We want to understand your non-AI-assisted communication skills.",
  ])("finds: %s", (text) => expect(aiRuleIn(["Nothing here.", text])).toContain(text.slice(0, 20)));
  it.each(["We use AI to help doctors.", "Experience with generative AI is a plus."])(
    "ignores: %s",
    (text) => expect(aiRuleIn([text])).toBeNull(),
  );
});

it.each([
  ["Why us? (max 200 words)", 200],
  ["In 150 words or less, describe a project", 150],
  ["Answer in 100-250 words", 250],
  ["Describe a project", null],
  ["We have 200 people", null],
])("wordLimit: %s", (text, limit) => expect(wordLimit(text)).toBe(limit));
