import { type KeyboardEvent, type ReactNode, useRef } from "react";
import { Icon, type IconName } from "./icon.js";

/** The item an arrow key moves to, wrapping round, or null for any other key. */
export function nextIndex(count: number, current: number, key: string): number | null {
  if (count <= 0) return null;
  if (key === "ArrowRight") return (current + 1) % count;
  if (key === "ArrowLeft") return (current - 1 + count) % count;
  if (key === "Home") return 0;
  return key === "End" ? count - 1 : null;
}

export function Tabs<Id extends string>({
  label,
  tabs,
  active,
  onSelect,
}: {
  label: string;
  tabs: readonly {
    id: Id;
    label: string;
    icon?: IconName;
    /** How many things are waiting there, and the words for it. */
    badge?: { count: number; words: string } | undefined;
  }[];
  active: Id;
  onSelect: (id: Id) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const onKeyDown = (event: KeyboardEvent) => {
    const current = tabs.findIndex(({ id }) => id === active);
    const target = nextIndex(tabs.length, current, event.key);
    const next = target === null ? undefined : tabs[target];
    if (target === null || !next) return;
    event.preventDefault();
    onSelect(next.id);
    (list.current?.children[target] as HTMLElement | undefined)?.focus();
  };
  return (
    <div className="sl-tabs" role="tablist" aria-label={label} ref={list} onKeyDown={onKeyDown}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          className="sl-tab"
          id={`tab-${tab.id}`}
          aria-selected={tab.id === active}
          aria-controls={`panel-${tab.id}`}
          tabIndex={tab.id === active ? 0 : -1}
          onClick={() => onSelect(tab.id)}
        >
          {/* The count takes the icon's place, so the row never changes width. */}
          {tab.badge && tab.badge.count > 0 ? (
            <span className="sl-badge" aria-hidden="true">
              {tab.badge.count}
            </span>
          ) : (
            tab.icon && <Icon name={tab.icon} />
          )}
          {tab.label}
          {tab.badge && tab.badge.count > 0 && <span className="unseen">, {tab.badge.words}</span>}
        </button>
      ))}
    </div>
  );
}

/** Stays mounted when hidden, so half-typed text survives a switch of tab. */
export function TabPanel({
  id,
  active,
  children,
}: {
  id: string;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <div role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} hidden={!active}>
      {children}
    </div>
  );
}
