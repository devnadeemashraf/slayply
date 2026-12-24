import { useEffect, useState } from "react";

/** Something is being worked on. Always beside words that say what. */
export const Spinner = () => <span className="sl-spin" aria-hidden="true" />;

/** The shape of what is loading. It shows only when loading takes long enough to notice. */
export function Skeleton({ rows = 3, label = "Loading" }: { rows?: number; label?: string }) {
  return (
    <div className="sl-skeleton" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, index) => (
        // Placeholders have no identity and never move.
        <span key={index} className="sl-skeleton-row">
          <span className="slot" />
          <span className="sl-skeleton-line" />
        </span>
      ))}
    </div>
  );
}

export const clockText = (ms: number): string => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/** How long it has been, so a slow answer never looks like a stuck one. */
export function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <span className="sl-elapsed" aria-hidden="true">
      {clockText(now - since)}
    </span>
  );
}

export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const part = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div
      className="sl-progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <span style={{ transform: `scaleX(${part})` }} />
    </div>
  );
}
