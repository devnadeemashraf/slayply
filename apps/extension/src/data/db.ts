import { type IDBPDatabase, openDB } from "idb";

const DB_VERSION = 6;

export const PROFILE_STORE = "profile";
export const ANSWERS_STORE = "answers";
export const RESUMES_STORE = "resumes";
export const FILES_STORE = "files";
export const JOBS_STORE = "jobs";
export const SAVED_STORE = "saved";
/** The key of the one record in `profile` and in `answers`. */
export const RECORD_KEY = "current";

/** Every object store. Export, import and wipe all walk this list. */
export const STORE_NAMES = [
  PROFILE_STORE,
  ANSWERS_STORE,
  RESUMES_STORE,
  FILES_STORE,
  JOBS_STORE,
  SAVED_STORE,
] as const;

/**
 * Opens the extension's database. Upgrades never touch a record the person made; version 6 adds
 * resume files and saved answers, and drops `fits`, which only cached version 1's results.
 */
export function openDatabase(name = "slayply"): Promise<IDBPDatabase> {
  return openDB(name, DB_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) db.createObjectStore(PROFILE_STORE);
      if (oldVersion < 2) db.createObjectStore(ANSWERS_STORE);
      if (oldVersion < 3) db.createObjectStore(RESUMES_STORE, { keyPath: "id" });
      if (oldVersion < 5) db.createObjectStore(JOBS_STORE, { keyPath: "id" });
      if (oldVersion < 6) {
        db.createObjectStore(FILES_STORE, { keyPath: "id" });
        db.createObjectStore(SAVED_STORE, { keyPath: "key" });
        if (db.objectStoreNames.contains("fits")) db.deleteObjectStore("fits");
      }
    },
    // A second panel running a newer version must be able to upgrade.
    blocking(_current, _blocked, event) {
      (event.target as IDBDatabase).close();
    },
  });
}
