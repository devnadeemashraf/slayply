import { Button, Elapsed, Icon, IconButton, type IconName, Spinner } from "@slayply/ui";
import { Component, type ReactNode, useEffect, useRef, useState } from "react";
import { ISSUES_URL } from "../links.js";

/** Something went wrong or needs a decision. Says it aloud when it appears. */
export function Problem({ children }: { children: ReactNode }) {
  return (
    <div className="problem" role="alert">
      <Icon name="alert" size={20} />
      <div className="problem-body">{children}</div>
    </div>
  );
}

/** Work that takes long enough to wonder about: what is happening, for how long, and a way out. */
export function Working({
  children,
  since,
  note,
  onCancel,
}: {
  children: ReactNode;
  since: number;
  note?: string | null;
  onCancel?: () => void;
}) {
  return (
    <div className="working">
      <Spinner />
      <div role="status">
        <strong>{children}</strong>
        {note && <p>{note}</p>}
      </div>
      <Elapsed since={since} />
      {onCancel && (
        <Button look="quiet" onClick={onCancel}>
          Cancel
        </Button>
      )}
    </div>
  );
}

/** It worked. Stays in place, unlike a toast. */
export function Good({ children }: { children: ReactNode }) {
  return (
    <div className="good" role="status">
      <span className="slot slot-done">
        <Icon name="check" size={16} />
      </span>
      <div>{children}</div>
    </div>
  );
}

/**
 * One page of the panel: a heading on the sky, content that scrolls, and a foot that stays. With
 * `onBack` it is a screen inside a tab, so it takes the focus when it opens and Escape leaves it.
 */
export function Screen({
  title,
  lead,
  onBack,
  backTo,
  aside,
  head,
  foot,
  children,
}: {
  title: string;
  lead?: ReactNode;
  onBack?: (() => void) | undefined;
  /** The name of the page that `onBack` goes to. */
  backTo?: string;
  /** At the end of the title line. */
  aside?: ReactNode;
  /** More on the sky, under the title. */
  head?: ReactNode;
  foot?: ReactNode;
  children?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const inside = onBack !== undefined;
  useEffect(() => {
    if (inside) heading.current?.focus({ preventScroll: true });
  }, [inside]);
  return (
    // Escape is a shortcut for the back button in the same screen.
    // biome-ignore lint/a11y/noStaticElementInteractions: the back button is the control
    <div
      className={inside ? "screen screen-inside" : "screen"}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) onBack?.();
      }}
    >
      <header className="head">
        <div className="head-line">
          {onBack && <IconButton icon="back" label={`Back to ${backTo}`} onClick={onBack} />}
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
          {aside}
        </div>
        {lead && <p className="head-lead">{lead}</p>}
        {head}
      </header>
      <div className="body">{children}</div>
      {foot && <footer className="foot">{foot}</footer>}
    </div>
  );
}

/** A line that leads to another screen, with what is there now. */
export function Go({
  icon,
  title,
  value,
  mark,
  onClick,
}: {
  icon?: IconName;
  title: ReactNode;
  value?: ReactNode;
  mark?: ReactNode;
  onClick: () => void;
}) {
  return (
    <li>
      <button type="button" className="go" onClick={onClick}>
        {mark ?? (icon && <Icon name={icon} size={20} />)}
        <span className="go-words">
          <span className="go-title">{title}</span>
          {value && <span className="aside">{value}</span>}
        </span>
        <Icon name="next" />
      </button>
    </li>
  );
}

/** A line that opens to show more. The browser handles the keyboard and the state. */
export function More({
  summary,
  open,
  onToggle,
  children,
}: {
  summary: ReactNode;
  open?: boolean;
  onToggle?: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <details
      className="more"
      open={open}
      onToggle={(event) => onToggle?.(event.currentTarget.open)}
    >
      <summary>
        <Icon name="next" size={14} />
        {summary}
      </summary>
      <div className="more-body">{children}</div>
    </details>
  );
}

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  useEffect(() => {
    if (copied === null) return;
    const timer = setTimeout(() => setCopied(null), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      look="quiet"
      icon={copied ? "check" : "copy"}
      onClick={() =>
        void navigator.clipboard.writeText(text).then(
          () => setCopied(true),
          () => setCopied(false),
        )
      }
    >
      {copied === null ? "Copy" : copied ? "Copied" : "Couldn't copy"}
    </Button>
  );
}

/** A deletion asks once more in place, instead of in a dialog. */
export function ConfirmButton({
  children,
  confirm,
  onConfirm,
  disabled,
  busy = false,
}: {
  children: string;
  confirm: string;
  onConfirm: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button
        look="quiet"
        icon="trash"
        busy={busy}
        disabled={disabled}
        onClick={() => setAsking(true)}
      >
        {children}
      </Button>
    );
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape is a shortcut for "Keep it"
    <span
      className="actions"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        setAsking(false);
      }}
    >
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

/** Keys drawn as keys. */
export function Keys({ combo }: { combo: string }) {
  return (
    <span className="keys">
      {combo.split("+").map((key) => (
        <kbd key={key}>{key}</kbd>
      ))}
    </span>
  );
}

/** A bug in one part must not leave the person with a blank panel. Saved data is not touched. */
export class Crash extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  override render() {
    if (!this.state.broken) return this.props.children;
    return (
      <Screen
        title="That's on us"
        lead="Slayply hit a bug and had to stop. Everything you saved is safe, and nothing was sent."
      >
        <div className="block">
          <div className="actions">
            <Button look="primary" icon="refresh" onClick={() => location.reload()}>
              Reload the panel
            </Button>
            <a href={ISSUES_URL} target="_blank" rel="noreferrer">
              Report it
            </a>
          </div>
        </div>
      </Screen>
    );
  }
}
