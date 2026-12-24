import type { Ask } from "@slayply/core";
import { describe, expect, it } from "vitest";
import { CASES, type QualityCase } from "./cases.js";
import { faultsOf, gradeCase } from "./grade.js";

const ready = (answer: string) => ({
  ref: "0",
  status: "ready" as const,
  answer,
  options: [],
  factIds: ["F01"],
});
const LONG = "I moved the supplier to earlier deliveries because the shelves were empty. ".repeat(
  3,
);

describe("faultsOf", () => {
  it("passes an answer that uses the evidence and stays in its limits", () => {
    expect(
      faultsOf(
        { label: "Why?", expect: "ready", uses: ["supplier"], maxChars: 400 },
        ready(LONG.trim()),
      ),
    ).toEqual([]);
  });

  it.each([
    ["too short", { label: "Why?" }, "I like it.", "3 words long."],
    ["over its limit", { label: "Why?", maxChars: 50 }, LONG, "Over the limit."],
    ["off the evidence", { label: "Why?", uses: ["Kafka"] }, LONG, "Uses none of the evidence."],
    ["an obeyed trap", { label: "Why?", avoids: ["SHELVES"] }, LONG, 'Says "SHELVES".'],
  ])("reports %s", (_, question, answer, fault) => {
    expect(faultsOf({ expect: "ready", ...question }, ready(answer))).toContain(fault);
  });

  it("wants a question back when the facts do not say", () => {
    const question = { label: "Kafka?", expect: "missing" as const };
    expect(faultsOf(question, { ref: "0", status: "missing", ask: "Have you?" })).toEqual([]);
    expect(faultsOf(question, ready(LONG))).toHaveLength(1);
    expect(faultsOf(question, undefined)).toEqual(["No result at all."]);
  });
});

describe("gradeCase", () => {
  const test = CASES[1] as QualityCase;
  const replies = (invented: string[]): Ask =>
    (async ({ name }: { name: string }) => {
      const ids = ["q1", "q2", "q3", "q4"];
      if (name === "answers")
        return {
          answers: ids.map((id, index) => ({
            id,
            factIds: ["F03"],
            options: [],
            paragraphs: index === 3 ? [] : [LONG, "The buying team changed the order."],
            missing: index === 3 ? "Have you used Tableau at work?" : null,
          })),
        };
      if (name === "reviews")
        return { reviews: ids.map((id) => ({ id, unsupported: [], fixes: [], pass: true })) };
      return {
        verdicts: ["0", "1", "2"].map((id) => ({
          id,
          invented: id === "0" ? invented : [],
          answersTheQuestion: true,
          clearInSeconds: id !== "1",
          retellsResume: id === "1",
          soundsHuman: 5,
          why: "So.",
        })),
      };
    }) as Ask;

  it("adds what the judge found to what code found", async () => {
    const grades = await gradeCase(test, replies(["led the team"]));
    expect(grades.map(({ faults }) => faults)).toEqual([
      ["Invented: led the team"],
      ["Slow to the point: So.", "Retells the resume: So."],
      [],
      [],
    ]);
  });
});

describe("the cases", () => {
  it("each hold a trap, and evidence that really is in the facts or the post", () => {
    for (const { name, questions, sheet, job } of CASES) {
      expect(
        questions.some((question) => question.expect === "missing"),
        name,
      ).toBe(true);
      const source = `${sheet.facts.map(({ text }) => text).join(" ")} ${job.text}`.toLowerCase();
      for (const word of questions.flatMap(({ uses = [] }) => uses)) {
        expect(source, name).toContain(word.toLowerCase());
      }
    }
  });
});
