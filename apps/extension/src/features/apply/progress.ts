import { type ApplyState, needsPerson } from "./session.js";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const waits = ({ status }: ApplyState["rows"][number]) =>
  status === "waiting" || status === "writing";

/** How far a run is: fields settled out of all, with the match as one more thing to do. */
export type Progress = { now: string; done: number; total: number };

export function progressOf({ phase, rows, match }: ApplyState): Progress | null {
  const writing = rows.filter(({ status }) => status === "writing").length;
  if (phase !== "working" && writing === 0) return null;
  const waiting = rows.some(({ status }) => status === "waiting");
  const unscored = match === null && phase === "working";
  return {
    now: waiting
      ? "Sticking in what you've got"
      : writing > 0
        ? `Writing ${plural(writing, "answer", "answers")}`
        : unscored
          ? "Sizing up your match"
          : "Checking for more questions",
    done: rows.filter((row) => !waits(row)).length + (unscored ? 0 : 1),
    total: rows.length + 1,
  };
}

/** The whole form in one line. */
export function summaryOf({ rows }: ApplyState): string {
  const filled = rows.filter(({ status }) => status === "filled").length;
  const held = rows.filter(needsPerson).length;
  const start = `${filled} of ${rows.length} in`;
  if (held > 0) return `${start}. ${plural(held, "needs you", "need you")}.`;
  return filled === rows.length ? `All ${filled} in. Give it a read.` : `${start}.`;
}
