import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { openDatabase } from "./db.js";
import { createResumeStore, ResumeCorruptError } from "./resume-store.js";

let counter = 0;
const freshDb = () => openDatabase(`slayply-resume-test-${++counter}`);
const NEW = {
  name: "cv.pdf",
  text: "Built things. ".repeat(10).trim(),
  pageCount: 2,
  truncated: false,
  base64: btoa("%PDF-1.4"),
};

describe("resume store", () => {
  it("saves the text and the file together, and lists the newest first", async () => {
    const store = createResumeStore(freshDb());
    const first = await store.add({ ...NEW, name: "a.pdf" });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await store.add({ ...NEW, name: "b.pdf" });
    expect((await store.list()).map(({ id }) => id)).toEqual([second.id, first.id]);
    expect(first.charCount).toBe(NEW.text.length);
    expect(await store.file(first.id)).toEqual({
      id: first.id,
      name: "a.pdf",
      base64: NEW.base64,
    });
  });

  it("rejects an invalid resume or file and writes neither", async () => {
    const store = createResumeStore(freshDb());
    await expect(store.add({ ...NEW, text: "   " })).rejects.toThrow(/not valid/);
    await expect(store.add({ ...NEW, base64: "not base64!" })).rejects.toThrow(/not valid/);
    expect(await store.list()).toEqual([]);
  });

  it("still lists a version 1 resume, which has labels and no file", async () => {
    const db = await freshDb();
    const { base64: _, ...text } = NEW;
    const v1 = {
      ...text,
      id: "old",
      track: "sde",
      region: "us",
      charCount: 3,
      createdAt: "2026-10-01T00:00:00.000Z",
    };
    await db.put("resumes", v1);
    const store = createResumeStore(Promise.resolve(db));
    expect(await store.list()).toEqual([v1]);
    expect(await store.file("old")).toBeNull();
  });

  it("removes both parts", async () => {
    const store = createResumeStore(freshDb());
    const { id } = await store.add(NEW);
    await store.remove(id);
    expect(await store.list()).toEqual([]);
    expect(await store.file(id)).toBeNull();
  });

  it("stops on an unreadable record instead of hiding or overwriting it", async () => {
    const db = await freshDb();
    await db.put("resumes", { id: "bad", text: 5 });
    await expect(createResumeStore(Promise.resolve(db)).list()).rejects.toBeInstanceOf(
      ResumeCorruptError,
    );
  });
});
