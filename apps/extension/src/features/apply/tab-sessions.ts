import { useEffect, useRef, useState } from "react";
import { CLICK_KEY, isClick } from "./click.js";
import type { Session } from "./session.js";

/**
 * One application per tab. The panel shows the tab in front, and a click on the toolbar icon
 * starts that tab's session.
 */
export function useTabSession(
  create: (tabId: number) => Session,
  onClick: () => void,
): Session | null {
  const clicked = useRef(onClick);
  clicked.current = onClick;
  const [sessions] = useState(() => new Map<number, Session>());
  const [tabId, setTabId] = useState<number | null>(null);

  useEffect(() => {
    let windowId = -1;
    let handled = 0;
    const forTab = (id: number): Session => {
      const session = sessions.get(id) ?? create(id);
      sessions.set(id, session);
      return session;
    };
    const show = (id: number) => {
      forTab(id);
      setTabId(id);
    };
    const take = (click: unknown) => {
      if (!isClick(click) || click.windowId !== windowId || click.at <= handled) return;
      handled = click.at;
      clicked.current();
      show(click.tabId);
      void forTab(click.tabId).start();
    };
    const onStored = (changes: Record<string, chrome.storage.StorageChange>) =>
      take(changes[CLICK_KEY]?.newValue);
    const onActivated = (info: { tabId: number; windowId: number }) => {
      if (info.windowId === windowId) show(info.tabId);
    };
    const onUpdated = (id: number, change: { status?: string }) => {
      if (change.status === "loading") sessions.get(id)?.pageChanged();
    };
    const onRemoved = (id: number) => {
      sessions.get(id)?.stop();
      sessions.delete(id);
    };

    chrome.storage.session.onChanged.addListener(onStored);
    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onRemoved.addListener(onRemoved);
    void (async () => {
      windowId = (await chrome.windows.getCurrent()).id ?? -1;
      const [tab] = await chrome.tabs.query({ active: true, windowId });
      if (tab?.id !== undefined) show(tab.id);
      const stored = (await chrome.storage.session.get(CLICK_KEY))[CLICK_KEY];
      // The click that opened this panel. An older one belongs to a panel since closed.
      if (isClick(stored) && Date.now() - stored.at < 10_000) take(stored);
    })();
    return () => {
      chrome.storage.session.onChanged.removeListener(onStored);
      chrome.tabs.onActivated.removeListener(onActivated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
    };
  }, [create, sessions]);

  return tabId === null ? null : (sessions.get(tabId) ?? null);
}
