import { createContext, type ReactNode, useContext, useMemo, useState } from "react";

export const TAB_IDS = ["apply", "jobs", "profile", "settings"] as const;
export type TabId = (typeof TAB_IDS)[number];

/** Where the panel is: one tab, and at most one screen opened inside each tab. */
export type Place = { tab: TabId; screens: Partial<Record<TabId, string>> };

/** Opens a tab, or a screen in it. Choosing the tab you are already on goes back to its first page. */
export function goTo(place: Place, tab: TabId, screen?: string): Place {
  if (screen === undefined && place.tab !== tab) return { ...place, tab };
  const { [tab]: _closed, ...others } = place.screens;
  return { tab, screens: screen === undefined ? others : { ...others, [tab]: screen } };
}

type Nav = {
  tab: TabId;
  screenOf: (tab: TabId) => string | null;
  go: (tab: TabId, screen?: string) => void;
};
const NavContext = createContext<Nav | null>(null);

export function NavProvider({ children }: { children: ReactNode }) {
  const [place, setPlace] = useState<Place>({ tab: "apply", screens: {} });
  const nav = useMemo<Nav>(
    () => ({
      tab: place.tab,
      screenOf: (tab) => place.screens[tab] ?? null,
      go: (tab, screen) => setPlace((current) => goTo(current, tab, screen)),
    }),
    [place],
  );
  return <NavContext.Provider value={nav}>{children}</NavContext.Provider>;
}

export function useNav(): Nav {
  const nav = useContext(NavContext);
  if (!nav) throw new Error("useNav needs a NavProvider");
  return nav;
}
