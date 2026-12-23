import {
  type ResumeFile,
  resumeFileSchema,
  type StoredResume,
  storedResumeSchema,
} from "@slayply/core";
import type { IDBPDatabase } from "idb";
import { FILES_STORE, RESUMES_STORE } from "./db.js";

/** A saved resume does not match the schema. Listing stops so nothing hides or overwrites it. */
export class ResumeCorruptError extends Error {
  constructor() {
    super("A saved resume could not be read. Import a backup, or delete all data in Settings.");
    this.name = "ResumeCorruptError";
  }
}

export type NewResume = Pick<StoredResume, "name" | "text" | "pageCount" | "truncated"> & {
  base64: string;
};

function parseStored(record: unknown): StoredResume {
  const parsed = storedResumeSchema.safeParse(record);
  if (!parsed.success) throw new ResumeCorruptError();
  return parsed.data;
}

export function createResumeStore(dbPromise: Promise<IDBPDatabase>) {
  return {
    /** Newest first. */
    async list(): Promise<StoredResume[]> {
      const records: unknown[] = await (await dbPromise).getAll(RESUMES_STORE);
      return records.map(parseStored).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    /** Saves the text and the file together, or neither. */
    async add({ base64, ...input }: NewResume): Promise<StoredResume> {
      const id = crypto.randomUUID();
      const resume = storedResumeSchema.safeParse({
        ...input,
        id,
        charCount: input.text.trim().length,
        createdAt: new Date().toISOString(),
      });
      const file = resumeFileSchema.safeParse({ id, name: input.name, base64 });
      if (!resume.success || !file.success) {
        throw new Error("The resume is not valid and was not saved.");
      }
      const tx = (await dbPromise).transaction([RESUMES_STORE, FILES_STORE], "readwrite");
      await tx.objectStore(RESUMES_STORE).add(resume.data);
      await tx.objectStore(FILES_STORE).add(file.data);
      await tx.done;
      return resume.data;
    },

    /** `null` for a resume saved by version 1, which kept only the text. */
    async file(id: string): Promise<ResumeFile | null> {
      const parsed = resumeFileSchema.safeParse(await (await dbPromise).get(FILES_STORE, id));
      return parsed.success ? parsed.data : null;
    },

    async remove(id: string): Promise<void> {
      const tx = (await dbPromise).transaction([RESUMES_STORE, FILES_STORE], "readwrite");
      await tx.objectStore(RESUMES_STORE).delete(id);
      await tx.objectStore(FILES_STORE).delete(id);
      await tx.done;
    },
  };
}

export type ResumeStore = ReturnType<typeof createResumeStore>;
