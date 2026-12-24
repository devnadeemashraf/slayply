import { nextIndex } from "@slayply/ui";
import { type KeyboardEvent, useRef, useState } from "react";
import { needsPerson, type Row } from "./session.js";

/** What a slot in the album can be. The shape says it; the colour only adds where it came from. */
type SlotState = "in" | "waiting" | "writing" | "need" | "blank" | "cleared";

const MEANING: Record<SlotState, string> = {
  in: "filled",
  waiting: "waiting",
  writing: "being written",
  need: "needs you",
  blank: "left blank",
  cleared: "taken off",
};

function stateOf(row: Row): SlotState {
  if (row.status === "filled") return "in";
  if (/^(writing|waiting|cleared)$/.test(row.status)) return row.status as SlotState;
  return needsPerson(row) ? "need" : "blank";
}

/** The same sticker element is lifted while writing and lands when filled, so it is one movement. */
function Slot({ row, number }: { row: Row; number: number }) {
  const state = stateOf(row);
  const from = row.status === "writing" ? "written" : (row.from ?? "none");
  return (
    <span className={`slot slot-${state}`} aria-hidden="true">
      {(state === "in" || state === "waiting" || state === "writing") && (
        <span className={`sticker from-${from}`}>{number}</span>
      )}
      {(state === "need" || state === "cleared") && number}
    </span>
  );
}

/** The same slot beside each answer, with the same number, so a row is easy to match to the page. */
export function Mark({ row, number }: { row: Row; number: number }) {
  return (
    <span className="mark">
      <Slot row={row} number={number} />
      <span className="unseen">{MEANING[stateOf(row)]}: </span>
    </span>
  );
}

/** The whole form at a glance: one slot per field, in page order. Pick a slot to go to its field. */
export function Slots({ rows, onPick }: { rows: readonly Row[]; onPick: (ref: string) => void }) {
  const [at, setAt] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const current = Math.min(at, rows.length - 1);
  const onKeyDown = (event: KeyboardEvent) => {
    const next = nextIndex(rows.length, current, event.key);
    if (next === null) return;
    event.preventDefault();
    setAt(next);
    (strip.current?.children[next] as HTMLElement | undefined)?.focus();
  };
  return (
    <div
      className="slots"
      role="toolbar"
      aria-label="Fields on the form"
      ref={strip}
      onKeyDown={onKeyDown}
    >
      {rows.map((row, index) => {
        const name = `${row.field.label || "Field"}, ${MEANING[stateOf(row)]}`;
        return (
          <button
            key={row.field.ref}
            type="button"
            className="slots-pick"
            title={name}
            aria-label={name}
            tabIndex={index === current ? 0 : -1}
            onClick={() => {
              setAt(index);
              onPick(row.field.ref);
            }}
          >
            <Slot row={row} number={index + 1} />
          </button>
        );
      })}
    </div>
  );
}
