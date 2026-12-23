import {
  type ContextAnswers,
  type JobRecord,
  jobRecordSchema,
  parseContextAnswers,
  parseStoredProfile,
  type ResumeFile,
  resumeFileSchema,
  type SavedAnswer,
  type StoredProfile,
  type StoredResume,
  savedAnswerSchema,
  storedResumeSchema,
} from "@slayply/core";
import type { IDBPDatabase } from "idb";
import {
  ANSWERS_STORE,
  FILES_STORE,
  JOBS_STORE,
  PROFILE_STORE,
  RECORD_KEY,
  RESUMES_STORE,
  SAVED_STORE,
  STORE_NAMES,
} from "./db.js";
import { JOB_LIMIT } from "./job-store.js";
import type { SettingsStore } from "./settings.js";

export const BACKUP_FORMAT = "slayply-backup";
/** 2 added `jobs`; 3 added `files` and `saved` and dropped `fits`. Older files are still read. */
export const BACKUP_VERSION = 3;
/** Characters, not bytes: a file this long is refused before it is parsed. */
export const BACKUP_MAX_CHARS = 100_000_000;

type Lists = {
  resumes: StoredResume[];
  files: ResumeFile[];
  jobs: JobRecord[];
  saved: SavedAnswer[];
};
export type Backup = {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  profile: StoredProfile | null;
  answers: ContextAnswers | null;
} & Lists;

export type ImportResult =
  { ok: true; resumes: number; jobs: number } | { ok: false; message: string };

type Checked<T> = { success: true; data: T } | { success: false };
type ListPart<T> = {
  store: (typeof STORE_NAMES)[number];
  what: string;
  max: number;
  check: (value: unknown) => Checked<T>;
  id: (value: T) => string;
};

const LISTS: { [K in keyof Lists]: ListPart<Lists[K][number]> } = {
  resumes: {
    store: RESUMES_STORE,
    what: "resume",
    max: 200,
    check: (value) => storedResumeSchema.safeParse(value),
    id: ({ id }) => id,
  },
  files: {
    store: FILES_STORE,
    what: "resume file",
    max: 200,
    check: (value) => resumeFileSchema.safeParse(value),
    id: ({ id }) => id,
  },
  jobs: {
    store: JOBS_STORE,
    what: "saved job",
    max: JOB_LIMIT,
    check: (value) => jobRecordSchema.safeParse(value),
    id: ({ id }) => id,
  },
  saved: {
    store: SAVED_STORE,
    what: "saved answer",
    max: 2000,
    check: (value) => savedAnswerSchema.safeParse(value),
    id: ({ key }) => key,
  },
};
const LIST_NAMES = Object.keys(LISTS) as (keyof Lists)[];

const COMMON_KEYS = ["format", "version", "exportedAt", "profile", "answers"];
const KEYS: Record<number, string[]> = {
  1: [...COMMON_KEYS, "resumes", "fits"],
  2: [...COMMON_KEYS, "resumes", "fits", "jobs"],
  3: [...COMMON_KEYS, ...LIST_NAMES],
};

/**
 * Reads every store in one transaction. API keys are never exported: a backup is made to be kept
 * and moved between devices. A record that no longer matches its schema stops the export, because
 * a backup that silently drops it would look complete and not be.
 */
export async function exportBackup(
  dbPromise: Promise<IDBPDatabase>,
  now = new Date().toISOString(),
): Promise<Backup> {
  const tx = (await dbPromise).transaction([...STORE_NAMES], "readonly");
  const [profileRaw, answersRaw, ...listsRaw] = (await Promise.all([
    tx.objectStore(PROFILE_STORE).get(RECORD_KEY),
    tx.objectStore(ANSWERS_STORE).get(RECORD_KEY),
    ...LIST_NAMES.map((name) => tx.objectStore(LISTS[name].store).getAll()),
  ])) as [unknown, unknown, ...unknown[][]];
  await tx.done;

  const read = <T>(what: string, value: unknown, check: (value: unknown) => Checked<T>): T => {
    const parsed = check(value);
    if (parsed.success) return parsed.data;
    throw new Error(`A ${what} could not be read, so nothing was exported.`);
  };
  const lists = Object.fromEntries(
    LIST_NAMES.map((name, index) => {
      const { what, check } = LISTS[name] as ListPart<unknown>;
      return [name, (listsRaw[index] ?? []).map((record) => read(what, record, check))];
    }),
  ) as Lists;
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now,
    profile: profileRaw === undefined ? null : read("profile", profileRaw, parseStoredProfile),
    answers:
      answersRaw === undefined ? null : read("set of answers", answersRaw, parseContextAnswers),
    ...lists,
  };
}

export const serializeBackup = (backup: Backup): string => JSON.stringify(backup, null, 2);

type Parsed = { ok: true; backup: Backup } | { ok: false; message: string };

/** Everything is checked before the first write; messages never repeat what is in the file. */
function parseBackup(text: string): Parsed {
  const fail = (message: string): Parsed => ({ ok: false, message });
  const notValid = (what: string) =>
    fail(`A ${what} in that file is not valid; nothing was imported.`);
  if (text.length > BACKUP_MAX_CHARS) return fail("That file is too large to be a Slayply backup.");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return fail("That file is not valid JSON.");
  }
  const unknownFile = fail("That file is not a Slayply backup this version can read.");
  if (typeof json !== "object" || json === null || Array.isArray(json)) return unknownFile;
  const record = json as Record<string, unknown>;
  const expected = KEYS[Number(record.version)];
  const keys = Object.keys(record);
  // Unknown keys are refused, which also rejects a hostile `__proto__` entry.
  if (record.format !== BACKUP_FORMAT || !expected) return unknownFile;
  if (keys.length !== expected.length || !expected.every((key) => keys.includes(key))) {
    return unknownFile;
  }
  const { exportedAt } = record;
  if (typeof exportedAt !== "string" || Number.isNaN(Date.parse(exportedAt))) return unknownFile;

  let profile: StoredProfile | null = null;
  if (record.profile !== null) {
    const parsed = parseStoredProfile(record.profile);
    if (!parsed.success) return notValid("profile");
    profile = parsed.data;
  }
  let answers: ContextAnswers | null = null;
  if (record.answers !== null) {
    const parsed = parseContextAnswers(record.answers);
    if (!parsed.success) return notValid("set of answers");
    answers = parsed.data;
  }

  const lists: Record<string, unknown[]> = {};
  for (const name of LIST_NAMES) {
    const { what, max, check, id } = LISTS[name] as ListPart<unknown>;
    const raw = expected.includes(name) ? record[name] : [];
    if (!Array.isArray(raw) || raw.length > max) return unknownFile;
    const values: unknown[] = [];
    for (const entry of raw) {
      const parsed = check(entry);
      if (!parsed.success) return notValid(what);
      values.push(parsed.data);
    }
    if (new Set(values.map(id)).size !== values.length) {
      return fail("That file repeats an entry; nothing was imported.");
    }
    lists[name] = values;
  }
  return {
    ok: true,
    backup: {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt,
      profile,
      answers,
      ...(lists as Lists),
    },
  };
}

/**
 * Replaces all stored data with the file's, in one transaction: either every store is replaced or
 * none is. A restore is not a merge, so it cannot bring back items removed since.
 */
export async function importBackup(
  dbPromise: Promise<IDBPDatabase>,
  text: string,
): Promise<ImportResult> {
  const parsed = parseBackup(text);
  if (!parsed.ok) return parsed;
  const { backup } = parsed;

  const tx = (await dbPromise).transaction([...STORE_NAMES], "readwrite");
  // Attached now so a failure before `await tx.done` is never reported as unhandled.
  const finished = tx.done.catch(() => undefined);
  try {
    await Promise.all(STORE_NAMES.map((name) => tx.objectStore(name).clear()));
    if (backup.profile) await tx.objectStore(PROFILE_STORE).put(backup.profile, RECORD_KEY);
    if (backup.answers) await tx.objectStore(ANSWERS_STORE).put(backup.answers, RECORD_KEY);
    for (const name of LIST_NAMES) {
      for (const entry of backup[name]) await tx.objectStore(LISTS[name].store).put(entry);
    }
    await tx.done;
  } catch {
    try {
      tx.abort();
    } catch {
      // Already finished or aborted.
    }
    await finished;
    return { ok: false, message: "The backup could not be written; nothing was changed." };
  }
  return { ok: true, resumes: backup.resumes.length, jobs: backup.jobs.length };
}

/**
 * Clears the settings and every store. The keys go first because they are the most sensitive, and
 * every step runs even if an earlier one fails, so the caller can say the wipe was incomplete.
 */
export async function wipeLocalData(
  dbPromise: Promise<IDBPDatabase>,
  settings: SettingsStore,
): Promise<void> {
  const results = await Promise.allSettled([
    settings.wipe(),
    dbPromise.then(async (db) => {
      const tx = db.transaction([...STORE_NAMES], "readwrite");
      await Promise.all(STORE_NAMES.map((name) => tx.objectStore(name).clear()));
      await tx.done;
    }),
  ]);
  if (results.some(({ status }) => status === "rejected")) {
    throw new Error("Some data could not be deleted. Reload the panel and try again.");
  }
}
