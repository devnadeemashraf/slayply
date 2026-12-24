import { beforeAll, describe, expect, it, vi } from "vitest";

// The panel's "something changed" channel, which does not exist outside a browser page.
beforeAll(() => {
  vi.stubGlobal(
    "BroadcastChannel",
    class {
      postMessage() {}
    },
  );
});
const load = async () => (await import("./resume-reader.js")).createResumeReader();
const FILE = { name: "cv.pdf", size: 1, arrayBuffer: async () => new ArrayBuffer(1) };

describe("resume reader", () => {
  it("saves, reads, and says what it found", async () => {
    const reader = await load();
    const stages: (string | undefined)[] = [];
    reader.subscribe(() => stages.push(reader.getState().busy?.stage));
    const work = { keep: async () => "r1", read: vi.fn(async () => "Added 1 job.") };
    await reader.add(work, FILE);
    expect(work.read).toHaveBeenCalledWith("r1", expect.any(AbortSignal), expect.any(Function));
    expect(stages).toContain("saving");
    expect(stages).toContain("reading");
    expect(reader.getState()).toEqual({
      busy: null,
      pause: null,
      found: "Added 1 job.",
      error: null,
      inSettings: false,
    });
  });

  it("keeps the words of a failure, and forgets them when the next one starts", async () => {
    const reader = await load();
    await reader.add(
      {
        keep: async () => "r1",
        read: async () => {
          throw new Error("Out of credit.");
        },
      },
      FILE,
    );
    expect(reader.getState()).toMatchObject({ busy: null, error: "Out of credit." });
    const next = reader.again(
      { keep: async () => "", read: async () => "Nothing new." },
      "r1",
      "cv",
    );
    expect(reader.getState().error).toBeNull();
    await next;
  });

  it("shows no error when the person cancels, and reads one at a time", async () => {
    const reader = await load();
    const read = vi.fn(
      (_id: string, signal: AbortSignal) =>
        new Promise<string>((_, reject) =>
          signal.addEventListener("abort", () => reject(new Error("Aborted"))),
        ),
    );
    const work = { keep: async () => "r1", read };
    const first = reader.again(work, "r1", "cv.pdf");
    await reader.again(work, "r2", "other.pdf");
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(1));
    reader.cancel();
    await first;
    expect(reader.getState()).toMatchObject({ busy: null, found: null, error: null });
  });
});
