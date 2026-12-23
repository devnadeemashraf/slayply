import type { ContextAnswers, StoredProfile } from "@slayply/core";
import { type AnswersStore, StaleAnswersError } from "../../data/answers-store.js";
import { sanitizeAnswers, validateAnswers } from "./questionnaire-state.js";

export type SaveOutcome =
  | { status: "saved"; profile: StoredProfile; warnings: string[] }
  | { status: "unchanged" }
  /** Saved, except for fields that failed validation and were left out of the stored copy. */
  | { status: "partial"; profile: StoredProfile | null; dropped: string[] }
  | { status: "invalid"; errors: Record<string, string> }
  | { status: "stale" | "error"; message: string };

/** Two copies are "the same" when everything but the revision matches. */
const fingerprint = (answers: ContextAnswers) => JSON.stringify({ ...answers, revision: 0 });

/**
 * Saves questionnaire answers one at a time. It tracks the stored revision itself, so a field
 * edited while a save is running is picked up by the next save instead of racing it, and it
 * never writes a draft that fails validation or one that has not changed.
 */
export function createDraftSaver(store: AnswersStore) {
  let revision = 0;
  let lastSaved = "";
  let queue: Promise<unknown> = Promise.resolve();

  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  };

  const failure = (error: unknown): { status: "stale" | "error"; message: string } => ({
    status: error instanceof StaleAnswersError ? "stale" : "error",
    message: error instanceof Error ? error.message : "Something went wrong.",
  });

  return {
    /** Call once with whatever was loaded (or fresh answers when nothing was stored). */
    init(loaded: ContextAnswers): void {
      revision = loaded.revision;
      lastSaved = fingerprint(loaded);
    },

    save(answers: ContextAnswers): Promise<SaveOutcome> {
      return serial(async () => {
        // One invalid field must not stop everything else from being saved.
        const sanitized = sanitizeAnswers(answers);
        if (!sanitized) return { status: "invalid", errors: validateAnswers(answers) };
        const { clean, dropped } = sanitized;
        if (fingerprint(clean) === lastSaved) {
          return dropped.length > 0
            ? { status: "partial", profile: null, dropped }
            : { status: "unchanged" };
        }
        try {
          const saved = await store.save({ ...clean, revision });
          revision = saved.answers.revision;
          lastSaved = fingerprint(saved.answers);
          const { profile, warnings } = saved;
          return dropped.length > 0
            ? { status: "partial", profile, dropped }
            : { status: "saved", profile, warnings };
        } catch (error) {
          return failure(error);
        }
      });
    },

    /** The revision a caller should show or store; mainly for tests. */
    get revision(): number {
      return revision;
    },
  };
}

export type DraftSaver = ReturnType<typeof createDraftSaver>;
