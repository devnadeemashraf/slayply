import { type SavedAnswer, savedAnswerSchema } from "@slayply/core";
import type { IDBPDatabase } from "idb";
import { SAVED_STORE } from "./db.js";

/** Answers the person gave once and wants reused. They stay on the device and never reach the AI. */
export function createSavedStore(dbPromise: Promise<IDBPDatabase>) {
  return {
    /** Newest first. A record that cannot be read is skipped: the question is simply asked again. */
    async list(): Promise<SavedAnswer[]> {
      const records: unknown[] = await (await dbPromise).getAll(SAVED_STORE);
      return records
        .flatMap((record) => {
          const parsed = savedAnswerSchema.safeParse(record);
          return parsed.success ? [parsed.data] : [];
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },

    async put(answer: Omit<SavedAnswer, "updatedAt">): Promise<void> {
      const parsed = savedAnswerSchema.safeParse({
        ...answer,
        updatedAt: new Date().toISOString(),
      });
      if (!parsed.success) throw new Error("That answer is too long to remember.");
      await (await dbPromise).put(SAVED_STORE, parsed.data);
    },

    async remove(key: string): Promise<void> {
      await (await dbPromise).delete(SAVED_STORE, key);
    },
  };
}

export type SavedStore = ReturnType<typeof createSavedStore>;
