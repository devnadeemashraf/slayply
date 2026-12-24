import {
  addProfileItem,
  emptyStoredProfile,
  type FactSheet,
  type Person,
  toFactSheet,
} from "@slayply/core";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createAnswersStore } from "../data/answers-store.js";
import { openDatabase } from "../data/db.js";
import { createJobStore } from "../data/job-store.js";
import { createProfileStore } from "../data/profile-store.js";
import { createResumeStore } from "../data/resume-store.js";
import { createSavedStore } from "../data/saved-store.js";
import { createSettingsStore, type Settings } from "../data/settings.js";
import type { FillFile } from "../page/agent.js";

export function createServices() {
  const db = openDatabase();
  return {
    db,
    profile: createProfileStore(db),
    answers: createAnswersStore(db),
    resumes: createResumeStore(db),
    jobs: createJobStore(db),
    saved: createSavedStore(db),
    settings: createSettingsStore(chrome.storage.local),
  };
}
export type Services = ReturnType<typeof createServices>;

/** Everything Slayply knows about the person, read fresh for each application. */
export async function loadPerson(
  services: Services,
): Promise<{ person: Person; file: FillFile | null; resumeName: string }> {
  const [profile, answers, saved, resumes, { resumeId }] = await Promise.all([
    services.profile.load(),
    services.answers.load(),
    services.saved.list(),
    services.resumes.list(),
    services.settings.load(),
  ]);
  const resume = resumes.find(({ id }) => id === resumeId) ?? resumes[0];
  const stored = resume ? await services.resumes.file(resume.id) : null;
  const sheet: FactSheet = toFactSheet(profile ?? emptyStoredProfile(""));
  return {
    person: { sheet, answers, saved, hasResumeFile: stored !== null },
    file: stored && { name: stored.name, type: "application/pdf", base64: stored.base64 },
    resumeName: resume?.name ?? "",
  };
}

/** Adds something the person just said to their facts. */
export async function learnFact({ profile }: Services, text: string): Promise<void> {
  const now = new Date().toISOString();
  const added = addProfileItem(
    (await profile.load()) ?? emptyStoredProfile(now),
    "fact",
    text,
    now,
  );
  if (!added.ok) throw new Error(added.message);
  await profile.save(added.profile);
}

// One counter for "something stored has changed". Panels in other windows hear it too.
let version = 0;
const watchers = new Set<() => void>();
const channel = new BroadcastChannel("slayply");
function announce(): void {
  version++;
  for (const watcher of watchers) watcher();
}
channel.onmessage = announce;
export function dataChanged(): void {
  announce();
  channel.postMessage(0);
}
function watch(watcher: () => void): () => void {
  watchers.add(watcher);
  return () => watchers.delete(watcher);
}

const problemOf = (error: unknown): string =>
  error instanceof Error ? error.message : "Something went wrong. Reload the panel.";

/** What `load` returns, read again whenever stored data changes. `load` must keep its identity. */
export function useStored<T>(load: () => Promise<T>): { data: T | null; error: string | null } {
  const current = useSyncExternalStore(watch, () => version);
  const [state, setState] = useState<{ data: T | null; error: string | null }>({
    data: null,
    error: null,
  });
  // A new version means read again.
  useEffect(() => {
    let live = true;
    load().then(
      (data) => live && setState({ data, error: null }),
      (error: unknown) => live && setState({ data: null, error: problemOf(error) }),
    );
    return () => {
      live = false;
    };
  }, [load, current]);
  return state;
}

/** The keys that start Slayply, as the person's own Chrome has them. "" when none are set. */
export function useShortcut(): string {
  const [keys, setKeys] = useState("Alt+Shift+S");
  useEffect(() => {
    let live = true;
    void chrome.commands.getAll().then((all) => {
      const mine = all.find(({ name }) => name === "_execute_action");
      if (live && mine) setKeys(mine.shortcut ?? "");
    });
    return () => {
      live = false;
    };
  }, []);
  return keys;
}

/** Whether the icon is on the toolbar, checked again when the person comes back to the panel. */
export function usePinned(): boolean | null {
  const [pinned, setPinned] = useState<boolean | null>(null);
  useEffect(() => {
    const check = () =>
      void chrome.action
        .getUserSettings()
        .then(({ isOnToolbar }) => setPinned(isOnToolbar ?? null))
        .catch(() => undefined);
    check();
    const timer = setInterval(check, 1500);
    return () => clearInterval(timer);
  }, []);
  return pinned;
}

/** True while a promise started here is still running, for a button's busy state. */
export function useBusy(): [boolean, <T>(task: () => Promise<T>) => Promise<T>] {
  const [running, setRunning] = useState(0);
  const run = useCallback(async <T,>(task: () => Promise<T>): Promise<T> => {
    setRunning((count) => count + 1);
    try {
      return await task();
    } finally {
      setRunning((count) => count - 1);
    }
  }, []);
  return [running > 0, run];
}

/** Runs one change at a time and keeps what went wrong, in words, next to the control. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (task: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await task();
      dataChanged();
      return true;
    } catch (caught) {
      setError(problemOf(caught));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { run, busy, error };
}

type Panel = { services: Services; settings: Settings };
const PanelContext = createContext<Panel | null>(null);

export function PanelProvider({ children, ...panel }: Panel & { children: ReactNode }) {
  return <PanelContext.Provider value={panel}>{children}</PanelContext.Provider>;
}

export function usePanel(): Panel {
  const panel = useContext(PanelContext);
  if (!panel) throw new Error("usePanel needs a PanelProvider");
  return panel;
}

/**
 * For a part of the screen that swaps one set of controls for another. When the control in use is
 * swapped away, the focus moves to the part itself, never to a new button a second press would hit.
 */
export function useKeptFocus<T extends HTMLElement>(shown: unknown) {
  const part = useRef<T>(null);
  const last = useRef(shown);
  useEffect(() => {
    if (last.current === shown) return;
    last.current = shown;
    if (document.activeElement === document.body) part.current?.focus({ preventScroll: true });
  }, [shown]);
  return part;
}
