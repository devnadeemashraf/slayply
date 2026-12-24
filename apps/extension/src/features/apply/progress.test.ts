import type { JobMatch } from "@slayply/core";
import { describe, expect, it } from "vitest";
import { progressOf, summaryOf } from "./progress.js";
import type { ApplyState, Row, RowStatus } from "./session.js";

const state = (statuses: RowStatus[], patch: Partial<ApplyState> = {}) =>
  ({
    phase: "working",
    match: null,
    rows: statuses.map((status) => ({ status, field: { required: true } }) as Row),
    ...patch,
  }) as ApplyState;
const match = {} as JobMatch;

describe("progressOf", () => {
  it("names the step a run is on", () => {
    expect(progressOf(state(["filled", "waiting", "writing"]))?.now).toBe(
      "Sticking in what you've got",
    );
    expect(progressOf(state(["filled", "writing", "writing"]))?.now).toBe("Writing 2 answers");
    expect(progressOf(state(["filled", "ask"]))?.now).toBe("Sizing up your match");
    expect(progressOf(state(["filled"], { match }))?.now).toBe("Checking for more questions");
  });

  it("counts settled fields, and the match as one more thing to do", () => {
    expect(progressOf(state(["filled", "ask", "writing"]))).toMatchObject({ done: 2, total: 4 });
    expect(progressOf(state(["filled", "ask"], { match }))).toMatchObject({ done: 3, total: 3 });
  });

  it("is silent when nothing is running, but follows one answer being rewritten", () => {
    expect(progressOf(state(["filled", "ask"], { phase: "done" }))).toBeNull();
    expect(progressOf(state(["filled", "writing"], { phase: "done" }))?.now).toBe(
      "Writing 1 answer",
    );
  });
});

describe("summaryOf", () => {
  it.each([
    [["filled", "ask"], "1 of 2 in. 1 needs you."],
    [["filled", "ask", "held"], "1 of 3 in. 2 need you."],
    [["filled", "filled"], "All 2 in. Give it a read."],
    [["filled", "blank"], "1 of 2 in."],
  ] as [RowStatus[], string][])("%j says %s", (statuses, words) => {
    expect(summaryOf(state(statuses))).toBe(words);
  });
});
