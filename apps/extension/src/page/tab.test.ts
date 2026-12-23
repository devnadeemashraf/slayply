import type { FormField } from "@slayply/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FrameScan } from "./agent.js";
import { type FrameResult, isLinkedIn, joinFrames, openTab } from "./tab.js";

const field = (ref: string, label: string, kind: FormField["kind"] = "text"): FormField => ({
  ref,
  kind,
  label,
  help: "",
  options: [],
  search: false,
  required: true,
  maxChars: null,
  hint: "",
  filled: false,
});
const FORM = [field("1", "Name"), field("2", "Email"), field("3", "Resume", "file")];
const frame = (frameId: number, extra: Partial<FrameScan> = {}): FrameResult => ({
  frameId,
  scan: {
    url: `https://acme.example/careers/${frameId}`,
    title: "Engineer at Acme",
    text: "",
    jsonLd: [],
    siteName: "",
    location: "",
    fields: [],
    frames: [],
    stage: "unknown",
    ...extra,
  },
});
const EMBED = "https://boards.greenhouse.io/embed/job_app?for=acme&token=1";

describe("joinFrames", () => {
  it("uses the embedded form and the company page's job description", () => {
    const joined = joinFrames([
      frame(0, { text: "About the job. ".repeat(50), fields: [field("1", "Search jobs")] }),
      frame(7, { url: EMBED, text: "Apply", fields: FORM }),
    ]);
    expect(joined.isForm).toBe(true);
    expect(joined.fields.map(({ ref }) => ref)).toEqual(["7:1", "7:2", "7:3"]);
    expect(joined.text).toContain("About the job");
    expect(joined.url).toBe("https://acme.example/careers/0");
  });

  it("reports a known form site it could not read, and ignores other frames", () => {
    const joined = joinFrames([
      frame(0, { frames: [EMBED, "https://ads.example/banner", "https://notgreenhouse.io/x"] }),
    ]);
    expect(joined).toMatchObject({ isForm: false, lockedFrames: [EMBED] });
  });

  it("does not report frames once it has a form", () => {
    expect(joinFrames([frame(0, { fields: FORM, frames: [EMBED] })]).lockedFrames).toEqual([]);
  });

  it("takes a later page of an application, which asks for no name or email", () => {
    const questions = [field("1", "Have you used Kafka?")];
    expect(joinFrames([frame(0, { stage: "form", fields: questions })]).isForm).toBe(true);
    expect(joinFrames([frame(0, { fields: questions })]).isForm).toBe(false);
  });

  it("never treats a sign-in page as the application", () => {
    const joined = joinFrames([frame(0, { stage: "sign-in", fields: FORM })]);
    expect(joined).toMatchObject({ isForm: false, signIn: true });
  });

  it("fails clearly when Chrome returned nothing", () => {
    expect(() => joinFrames([])).toThrow("no-access");
  });
});

describe("openTab", () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = (url: string | undefined, results: unknown[] = []) => {
    const executeScript = vi.fn(async () => results);
    vi.stubGlobal("chrome", { tabs: { get: async () => ({ url }) }, scripting: { executeScript } });
    return executeScript;
  };

  it("never touches LinkedIn while its switch is off", async () => {
    const run = stub("https://www.linkedin.com/jobs/view/1");
    await expect(openTab(1, { linkedin: false }).scan()).rejects.toMatchObject({
      problem: "linkedin",
    });
    expect(run).not.toHaveBeenCalled();
  });

  it.each([undefined, "chrome://settings", "file:///C:/cv.html"])(
    "does not run on %s",
    async (url) => {
      const run = stub(url);
      await expect(openTab(1, { linkedin: true }).scan()).rejects.toMatchObject({
        problem: "no-access",
      });
      expect(run).not.toHaveBeenCalled();
    },
  );

  it("sends a value to the frame its field lives in", async () => {
    const run = stub("https://acme.example", [{ frameId: 7, result: { ref: "2", ok: true } }]);
    const value = { type: "text" as const, text: "Asha" };
    const page = openTab(5, { linkedin: false });
    expect(await page.fill("7:2", value, { own: false })).toBe("filled");
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({
        target: { tabId: 5, frameIds: [7] },
        args: [{ ref: "2", value, own: false }],
      }),
    );
  });

  it("tells a field the person filled in from one the page refused", async () => {
    const value = { type: "text" as const, text: "Asha" };
    const answer = (result: object) => {
      stub("https://acme.example", [{ frameId: 0, result }]);
      return openTab(5, { linkedin: false }).fill("0:2", value, { own: false });
    };
    expect(await answer({ ref: "2", ok: false, kept: true })).toBe("kept");
    expect(await answer({ ref: "2", ok: false })).toBe("refused");
  });

  it("returns undone fields with their frame", async () => {
    stub("https://acme.example", [
      { frameId: 0, result: [] },
      { frameId: 7, result: ["2", "3"] },
    ]);
    expect(await openTab(5, { linkedin: false }).undo()).toEqual(["7:2", "7:3"]);
  });
});

describe("isLinkedIn", () => {
  it("matches LinkedIn and its subdomains only", () => {
    expect(isLinkedIn("https://in.linkedin.com/jobs")).toBe(true);
    expect(isLinkedIn("https://linkedin.com.evil.example/")).toBe(false);
  });
});
