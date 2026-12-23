import { Button } from "@slayply/ui";
import { type ReactNode, useEffect, useState } from "react";

/** Something went wrong or needs a decision. Says it aloud when it appears. */
export function Problem({ children }: { children: ReactNode }) {
  return (
    <div className="problem" role="alert">
      {children}
    </div>
  );
}

/** A line that opens to show more. The browser handles the keyboard and the state. */
export function More({
  summary,
  open,
  children,
}: {
  summary: ReactNode;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details className="more" open={open}>
      <summary>
        <svg className="more-arrow" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.75" />
        </svg>
        {summary}
      </summary>
      <div className="more-body">{children}</div>
    </details>
  );
}

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      look="quiet"
      onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}
    >
      {copied ? "Copied" : "Copy"}
    </Button>
  );
}

/** A deletion asks once more in place, instead of in a dialog. */
export function ConfirmButton({
  children,
  confirm,
  onConfirm,
  disabled,
}: {
  children: string;
  confirm: string;
  onConfirm: () => void;
  disabled?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button look="quiet" disabled={disabled} onClick={() => setAsking(true)}>
        {children}
      </Button>
    );
  }
  return (
    <span className="actions">
      <Button
        look="danger"
        autoFocus
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        {confirm}
      </Button>
      <Button look="quiet" onClick={() => setAsking(false)}>
        Keep it
      </Button>
    </span>
  );
}

/** The mark, drawn with the product's own slots: three in, one to go. */
export function Album() {
  return (
    <div className="album" aria-hidden="true">
      {["profile", "you", "written"].map((from, index) => (
        <span key={from} className="slot">
          <span className={`sticker from-${from}`}>{index + 1}</span>
        </span>
      ))}
      <span className="slot slot-need">4</span>
    </div>
  );
}
