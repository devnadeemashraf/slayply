import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { openDatabase } from "./db.js";
import { createSavedStore } from "./saved-store.js";

let counter = 0;
const freshDb = () => openDatabase(`slayply-saved-test-${++counter}`);

describe("saved answers", () => {
  it("keeps one answer per key, and forgets it when asked", async () => {
    const store = createSavedStore(freshDb());
    await store.put({ key: "gender", label: "Gender", values: ["Woman"] });
    await store.put({ key: "gender", label: "Gender", values: ["Decline to answer"] });
    expect(await store.list()).toMatchObject([{ key: "gender", values: ["Decline to answer"] }]);
    await store.remove("gender");
    expect(await store.list()).toEqual([]);
  });

  it("refuses an answer that is too long and skips one it cannot read", async () => {
    const db = freshDb();
    const store = createSavedStore(db);
    await expect(store.put({ key: "k", label: "", values: ["x".repeat(5001)] })).rejects.toThrow(
      /too long/,
    );
    await (await db).put("saved", { key: "bad", values: 3 });
    expect(await store.list()).toEqual([]);
  });
});
