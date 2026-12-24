import { useSyncExternalStore } from "react";
import { isFixedInSettings } from "../../ai/provider.js";
import { dataChanged, type Services } from "../../panel/services.js";
import { describeMerge, keepResume, readIntoProfile } from "./import-resume.js";
import type { PdfSource } from "./pdf-extract.js";

export type ReaderState = {
  /** The resume being worked on, or null. */
  busy: { stage: "saving" | "reading"; name: string; since: number } | null;
  /** Why the AI is pausing. */
  pause: string | null;
  /** How the last one went. */
  found: string | null;
  error: string | null;
  /** The way past the error is in Settings. */
  inSettings: boolean;
};
type Work = {
  keep: (file: PdfSource & { name: string }) => Promise<string>;
  read: (id: string, signal: AbortSignal, onWait: (why: string | null) => void) => Promise<string>;
};

const IDLE: ReaderState = { busy: null, pause: null, found: null, error: null, inSettings: false };

/**
 * Reads one resume at a time. It lives outside the screens, because a slow model can take minutes
 * and the person may look at something else meanwhile.
 */
export function createResumeReader() {
  let state = IDLE;
  let controller: AbortController | null = null;
  const watchers = new Set<() => void>();
  const set = (patch: Partial<ReaderState>) => {
    state = { ...state, ...patch };
    for (const watcher of watchers) watcher();
  };

  async function run(name: string, work: Work, start: (signal: AbortSignal) => Promise<string>) {
    if (state.busy) return;
    controller = new AbortController();
    const { signal } = controller;
    set({ ...IDLE, busy: { stage: "saving", name, since: Date.now() } });
    try {
      const id = await start(signal);
      if (!signal.aborted) {
        set({ busy: { stage: "reading", name, since: Date.now() } });
        const found = await work.read(id, signal, (pause) => set({ pause }));
        set({ found });
      }
    } catch (error) {
      const { message, cause } = error as Error;
      if (!signal.aborted) set({ error: message, inSettings: isFixedInSettings(cause) });
    } finally {
      set({ busy: null, pause: null });
      dataChanged();
    }
  }

  return {
    getState: () => state,
    subscribe(watcher: () => void) {
      watchers.add(watcher);
      return () => void watchers.delete(watcher);
    },
    /** Saves the PDF, then reads it. It stays saved whatever happens next. */
    add: (work: Work, file: PdfSource & { name: string }) =>
      run(file.name, work, async () => {
        const id = await work.keep(file);
        dataChanged();
        return id;
      }),
    again: (work: Work, id: string, name: string) => run(name, work, async () => id),
    /** Stops the reading. A resume that was already saved stays saved. */
    cancel: () => controller?.abort(),
  };
}

export const workOf = (services: Services): Work => ({
  keep: (file) => keepResume(services, file),
  read: async (id, signal, onWait) =>
    describeMerge(await readIntoProfile(services, id, signal, onWait)),
});

export const resumeReader = createResumeReader();
export const useResumeReader = (): ReaderState =>
  useSyncExternalStore(resumeReader.subscribe, resumeReader.getState);
