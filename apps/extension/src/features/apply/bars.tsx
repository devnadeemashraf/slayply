import { nextIndex } from "@slayply/ui";
import { type KeyboardEvent, useRef, useState } from "react";
import { needsPerson, type Row } from "./session.js";

/** The four heights of a postal barcode, each meaning one thing. Shape carries it, not colour. */
type Bar = "full" | "rising" | "hanging" | "short";

const MEANING: Record<Bar, string> = {
  full: "filled",
  rising: "being written",
  hanging: "needs you",
  short: "left blank",
};

function barOf(row: Row): Bar {
  if (row.status === "filled") return "full";
  if (row.status === "writing" || row.status === "waiting") return "rising";
  return needsPerson(row) ? "hanging" : "short";
}

/** The same mark beside each answer, so a row can be matched to its bar at a glance. */
export function Mark({ row }: { row: Row }) {
  const bar = barOf(row);
  return (
    <span className="mark">
      <span className={`bar bar-${bar}`} aria-hidden="true" />
      <span className="unseen">{MEANING[bar]}: </span>
    </span>
  );
}

/** The whole form at a glance: one bar per field, in page order. Pick a bar to go to its field. */
export function Bars({ rows, onPick }: { rows: readonly Row[]; onPick: (ref: string) => void }) {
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
      className="bars"
      role="toolbar"
      aria-label="Fields on the form"
      ref={strip}
      onKeyDown={onKeyDown}
    >
      {rows.map((row, index) => {
        const bar = barOf(row);
        const name = `${row.field.label || "Field"}, ${MEANING[bar]}`;
        return (
          <button
            key={row.field.ref}
            type="button"
            className="bars-slot"
            title={name}
            aria-label={name}
            tabIndex={index === current ? 0 : -1}
            onClick={() => {
              setAt(index);
              onPick(row.field.ref);
            }}
          >
            <span className={`bar bar-${bar}`} />
          </button>
        );
      })}
    </div>
  );
}
