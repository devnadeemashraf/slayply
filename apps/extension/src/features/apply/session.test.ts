import {
  type Ask,
  emptyAnswers,
  type FillValue,
  type FormField,
  type JobRead,
  type JobStatus,
  type Person,
} from "@slayply/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { JobDraft } from "../../data/job-store.js";
import {
  type FillOptions,
  type FillOutcome,
  type Page,
  PageError,
  type TabScan,
} from "../../page/tab.js";
import { createSession, type JobMemory, needsPerson, type SessionDeps } from "./session.js";

const field = (ref: string, label: string, extra: Partial<FormField> = {}): FormField => ({
  ref,
  kind: "text",
  label,
  help: "",
  options: [],
  search: false,
  required: true,
  maxChars: null,
  hint: "",
  filled: false,
  ...extra,
});
const NAME = field("0:1", "Full name");
const EMAIL = field("0:2", "Email");
const RESUME = field("0:3", "Resume", { kind: "file" });
const WHY = field("0:4", "Why do you want to work here?", { kind: "longtext" });
const GENDER = field("0:5", "Gender", { kind: "choice", options: ["Woman", "Man"] });
const FORM = [NAME, EMAIL, RESUME, WHY, GENDER];

const scan = (extra: Partial<TabScan> = {}): TabScan => ({
  key: "https://jobs.example/1",
  url: "https://jobs.example/1/apply",
  title: "Backend Engineer at Acme",
  text: "We build billing software for clinics. ".repeat(20),
  facts: { title: "Backend Engineer", company: "Acme", location: "Pune, India", salary: "" },
  fields: FORM,
  isForm: true,
  signIn: false,
  lockedFrames: [],
  ...extra,
});
const JOB: JobRead = {
  title: "Backend Engineer",
  company: "Acme",
  location: "Pune, India",
  workMode: "remote",
  salary: "",
  requirements: [
    { need: "Postgres", importance: "must", met: "yes", factIds: ["F01"] },
    { need: "Rust", importance: "nice", met: "no", factIds: [] },
  ],
  roleFit: "yes",
  seniorityFit: "yes",
  placeFit: "yes",
  dealbreakers: [],
};
const PERSON: Person = {
  sheet: {
    facts: [{ id: "F01", text: "Moved billing to Postgres at Northwind." }],
    stories: [],
    prefs: {},
    rules: [],
  },
  answers: {
    ...emptyAnswers(),
    profile: { name: "Asha Rao" },
    private: { email: "asha@example.com" },
  },
  saved: [],
  hasResumeFile: true,
};
const ANSWER = [
  "Billing is the part of your work I want to join.",
  "I moved billing to Postgres at Northwind.",
  "You build billing software, so I'd start there.",
].join("\n\n");
type Draft = { answer: string; missing: string | null };

/** A tab, an AI and stores held in memory, with a record of everything asked of them. */
function setup(
  options: { scans?: (TabScan | Error)[]; drafts?: Draft[]; memory?: JobMemory } = {},
) {
  const scans = options.scans ?? [scan()];
  const drafts = options.drafts ?? [];
  const asked: string[] = [];
  const page = {
    scan: vi.fn(async () => {
      const next = scans.length > 1 ? scans.shift() : scans[0];
      if (next instanceof Error) throw next;
      return next as TabScan;
    }),
    fill: vi.fn(
      async (_ref: string, _value: FillValue, _options: FillOptions): Promise<FillOutcome> =>
        "filled",
    ),
    undo: vi.fn(async () => ["0:1", "0:4"]),
    reveal: vi.fn(async () => undefined),
  } satisfies Page;
  const ask: Ask = async ({ name, schema, prompt }) => {
    asked.push(name);
    if (name === "job") return schema.parse(JOB);
    const ids = (tag: string) =>
      [...prompt.matchAll(new RegExp(`<${tag} id="(q\\d+)"`, "g"))].map((match) => match[1]);
    if (name === "answers") {
      return schema.parse({
        answers: ids("question").map((id) => {
          const draft = drafts.shift() ?? { answer: ANSWER, missing: null };
          const { answer, missing } = draft;
          return { id, factIds: ["F01"], options: [], paragraphs: answer.split("\n\n"), missing };
        }),
      });
    }
    return schema.parse({
      reviews: ids("answer").map((id) => ({ id, unsupported: [], fixes: [], pass: true })),
    });
  };
  const deps = {
    openPage: vi.fn(async () => page),
    loadPerson: vi.fn(async () => ({
      person: PERSON,
      file: { name: "cv.pdf", type: "application/pdf", base64: "JVBERg==" },
      resumeName: "cv.pdf",
    })),
    connect: vi.fn(async (_signal: AbortSignal, _onWait: (why: string | null) => void) => ask),
    explain: (error: unknown) => `Explained: ${(error as Error).message}`,
    isFixedInSettings: (error: unknown) => /key/.test((error as Error).message),
    remember: vi.fn(async () => undefined),
    learn: vi.fn(async (_fact: string) => undefined),
    saveJob: vi.fn(async (_id: string, _draft: JobDraft) => undefined),
    setJobStatus: vi.fn(
      async (_id: string, _status: JobStatus): Promise<JobStatus | null> => "saved",
    ),
    memory: options.memory ?? new Map(),
  } satisfies SessionDeps;
  const session = createSession(deps);
  const row = (ref: string) => session.getState().rows.find((entry) => entry.field.ref === ref);
  return { session, page, deps, asked, row };
}

describe("one click", () => {
  let run: ReturnType<typeof setup>;
  beforeEach(async () => {
    run = setup();
    await run.session.start();
  });

  it("fills what it knows, writes the open question, and asks only for the personal one", () => {
    expect(run.session.getState().rows.map(({ status, from }) => [status, from])).toEqual([
      ["filled", "profile"],
      ["filled", "profile"],
      ["filled", "profile"],
      ["filled", "written"],
      ["ask", null],
    ]);
    expect(run.page.fill).toHaveBeenCalledWith(
      "0:4",
      { type: "text", text: ANSWER },
      { own: false },
    );
    expect(run.session.getState().rows.filter(needsPerson)).toHaveLength(1);
  });

  it("attaches the resume file only to the resume field", () => {
    const files = run.page.fill.mock.calls.filter(([, , { file }]) => file);
    expect(files).toEqual([
      ["0:3", { type: "file" }, { own: false, file: expect.objectContaining({ name: "cv.pdf" }) }],
    ]);
  });

  it("scores the job and saves it with the written answer, and no private details", () => {
    expect(run.session.getState().match?.score).toBeGreaterThan(50);
    const [id, draft] = run.deps.saveJob.mock.calls[0] ?? [];
    expect(id).toMatch(/^[0-9a-f]{64}$/);
    expect(draft).toMatchObject({
      title: "Backend Engineer",
      company: "Acme",
      resumeName: "cv.pdf",
      gaps: ["Rust"],
      answers: [{ question: WHY.label, text: ANSWER }],
    });
    expect(JSON.stringify(draft)).not.toContain("asha@example.com");
  });

  it("fills and remembers the person's own answer", async () => {
    expect(await run.session.answer("0:5", ["Woman"], true)).toBeNull();
    expect(run.row("0:5")).toMatchObject({ status: "filled", from: "you" });
    expect(run.deps.remember).toHaveBeenCalledWith({
      key: "gender",
      label: "Gender",
      values: ["Woman"],
    });
  });

  it("replaces what is on the page only when the person asks it to", async () => {
    run.page.fill.mockClear();
    await run.session.answer("0:4", ["My own answer"], false);
    await run.session.rewrite("0:4", { note: "Shorter" });
    expect(run.page.fill.mock.calls.map(([, , options]) => options)).toEqual([
      { own: true },
      { own: true },
    ]);
  });

  it("does not remember an answer the person wants used once", async () => {
    await run.session.answer("0:5", ["Woman"], false);
    expect(run.deps.remember).not.toHaveBeenCalled();
  });

  it("marks the job as applied only when the person says so", async () => {
    expect(run.deps.setJobStatus).not.toHaveBeenCalled();
    await run.session.submitted();
    const id = run.deps.saveJob.mock.calls[0]?.[0];
    expect(run.deps.setJobStatus).toHaveBeenCalledWith(id, "applied");
    expect(run.session.getState().submitted).toBe(true);
  });

  it("puts the job back as it was when it was not submitted after all", async () => {
    run.deps.setJobStatus.mockResolvedValueOnce("interviewing");
    await run.session.submitted();
    await run.session.notSubmitted();
    expect(run.deps.setJobStatus).toHaveBeenLastCalledWith(expect.anything(), "interviewing");
    expect(run.session.getState().submitted).toBe(false);
    expect(run.row("0:1")?.status).toBe("filled");
  });

  it("undoes on the page and puts the same values back without asking the AI", async () => {
    await run.session.undo();
    expect(run.row("0:1")?.status).toBe("cleared");
    expect(run.row("0:2")?.status).toBe("filled");
    const asked = run.asked.length;
    await run.session.redo();
    expect(run.row("0:4")).toMatchObject({ status: "filled", from: "written" });
    expect(run.asked).toHaveLength(asked);
  });

  it("does not pay twice: a second click reuses the job and the answers", async () => {
    const asked = run.asked.length;
    await run.session.start();
    expect(run.asked).toHaveLength(asked);
    expect(run.row("0:4")).toMatchObject({ status: "filled", from: "written" });
  });
});

describe("a field the person filled in while Slayply was writing", () => {
  it("counts as filled by them, with the written answer kept in the panel", async () => {
    const run = setup();
    run.page.fill.mockImplementation(async (ref) => (ref === "0:4" ? "kept" : "filled"));
    await run.session.start();
    expect(run.row("0:4")).toMatchObject({
      status: "filled",
      from: "page",
      value: { type: "text", text: ANSWER },
    });
    expect(run.row("0:4")?.note).toContain("left it alone");
    // What was not sent is not recorded as the answer that was sent.
    expect(run.deps.saveJob.mock.calls[0]?.[1].answers).toEqual([]);
  });
});

describe("answers that need the person", () => {
  it("offers the actual choices when facts cannot decide a preference", async () => {
    const choice = field("0:4", "What job do you prefer?", {
      kind: "choice",
      options: ["Stable", "Flexible"],
    });
    const run = setup({
      scans: [scan({ fields: [NAME, EMAIL, choice] })],
      drafts: [{ answer: "", missing: "Which job do you prefer?" }],
    });
    await run.session.start();
    expect(run.row("0:4")).toMatchObject({ status: "ask", field: choice });
  });
  it("asks for a missing fact, saves it, and writes the answer with it", async () => {
    const run = setup({
      drafts: [{ answer: "", missing: "Which billing systems have you built?" }],
    });
    await run.session.start();
    expect(run.row("0:4")).toMatchObject({
      status: "missing",
      note: "Which billing systems have you built?",
    });
    await run.session.tell("0:4", "Invoicing for clinics.");
    expect(run.deps.learn).toHaveBeenCalledWith(
      "Which billing systems have you built? Invoicing for clinics.",
    );
    expect(run.row("0:4")).toMatchObject({ status: "filled", from: "written" });
  });

  it("holds back an answer that keeps failing its checks instead of filling it", async () => {
    const invented = { answer: "I cut costs by 73% at Northwind.", missing: null };
    const run = setup({ drafts: [invented, invented, invented, invented] });
    await run.session.start();
    expect(run.row("0:4")?.status).toBe("held");
    expect(run.page.fill.mock.calls.some(([ref]) => ref === "0:4")).toBe(false);
    await run.session.answer("0:4", ["I cut costs at Northwind."], false);
    expect(run.row("0:4")).toMatchObject({ status: "filled", from: "you" });
  });

  it("explains an answer that does not fit the field", async () => {
    const short = { ...WHY, maxChars: 10 };
    const run = setup({ scans: [scan({ fields: [NAME, EMAIL, RESUME, short] })] });
    await run.session.start();
    expect(await run.session.answer("0:4", ["x".repeat(11)], false)).toBe(
      "Keep it under 10 characters.",
    );
    expect(await run.session.answer("0:4", [" "], false)).toBe("Enter an answer first.");
  });

  it("shows the value when the page refuses it", async () => {
    const run = setup();
    run.page.fill.mockResolvedValue("refused");
    await run.session.start();
    expect(run.row("0:1")).toMatchObject({
      status: "refused",
      value: { type: "text", text: "Asha Rao" },
    });
  });
});

describe("the page", () => {
  it("ignores an invalid posting snapshot when reopening the panel", async () => {
    const run = setup();
    const session = createSession({
      ...run.deps,
      restorePosting: async () => ({ key: scan().key, text: 42, posting: {} }),
    });
    await session.start();
    expect(run.asked).toContain("job");
  });
  it("routes requests for the posting away from candidate facts even if a partial posting was found", async () => {
    const letter = field("0:8", "Cover letter", { kind: "longtext" });
    const run = setup({
      scans: [scan({ fields: [letter] })],
      drafts: [
        {
          answer: "",
          missing: "Could you share the job description so I can tailor the cover letter?",
        },
      ],
    });
    await run.session.start();
    expect(run.row(letter.ref)?.needsPosting).toBe(true);
    await run.session.tell(letter.ref, "Updated posting");
    expect(run.deps.learn).not.toHaveBeenCalled();
    expect(run.deps.saveJob.mock.calls.at(-1)?.[1].jd).toBe("Updated posting");
  });
  it("asks for unreadable questions and classifies a supplied personal label before calling the writer", async () => {
    const unknown = field("0:8", "Unlabelled field", { missingLabel: true });
    const run = setup({ scans: [scan({ fields: [unknown] })] });
    await run.session.start();
    expect(run.row(unknown.ref)).toMatchObject({ status: "missing", needsQuestion: true });
    await run.session.tell(unknown.ref, "Nationality");
    expect(run.row(unknown.ref)).toMatchObject({ topic: "nationality", status: "ask" });
    expect(run.asked).not.toContain("answers");
    expect(run.deps.learn).not.toHaveBeenCalled();
  });
  it("keeps the first posting through later steps and never fills a different step during follow-up", async () => {
    const first = scan({ key: "linkedin/42", step: "2", fields: [NAME] });
    const next = scan({
      key: "linkedin/42",
      step: "3",
      text: "Form instructions. ".repeat(100),
      fields: [EMAIL],
    });
    const run = setup({ scans: [first, next, next] });
    await run.session.start();
    expect(run.row(EMAIL.ref)).toBeUndefined();
    await run.session.start();
    expect(run.row(EMAIL.ref)?.status).toBe("filled");
    expect(run.asked.filter((name) => name === "job")).toHaveLength(1);
    expect(run.deps.saveJob.mock.calls.at(-1)?.[1].jd).toBe(first.text);
    expect(run.page.scan).toHaveBeenLastCalledWith({ fieldsOnly: true });
  });
  it("uses a pasted posting only for this job and never teaches it as a candidate fact", async () => {
    const letter = field("0:8", "Cover letter", { kind: "longtext" });
    const run = setup({ scans: [scan({ key: "linkedin/42", text: "", fields: [letter] })] });
    await run.session.start();
    expect(run.asked).toEqual([]);
    expect(run.row(letter.ref)).toMatchObject({ status: "missing", needsPosting: true });
    await run.session.tell(letter.ref, scan().text);
    expect(run.deps.learn).not.toHaveBeenCalled();
    expect(run.row(letter.ref)?.status).toBe("filled");
    expect(run.deps.saveJob.mock.calls.at(-1)?.[1].jd).toBe(scan().text);
  });
  it("retains a posting read before the form opens without spending an AI call", async () => {
    const memory: JobMemory = new Map();
    const post = setup({
      memory,
      scans: [scan({ key: "linkedin/42", isForm: false, fields: [] })],
    });
    await post.session.start();
    expect(post.asked).toEqual([]);
    const run = setup({ memory, scans: [scan({ key: "linkedin/42", text: "", fields: [WHY] })] });
    await run.session.start();
    expect(run.asked).toContain("job");
    expect(run.deps.saveJob.mock.calls[0]?.[1].jd).toBe(scan().text);
  });
  it("fills questions that appear after an earlier answer", async () => {
    const more = field("0:9", "First name");
    const run = setup({ scans: [scan(), scan({ fields: [...FORM, more] })] });
    await run.session.start();
    expect(run.row("0:9")).toMatchObject({ status: "filled", from: "profile" });
  });

  it("spends nothing on a page that is not an application until told to", async () => {
    const run = setup({ scans: [scan({ isForm: false, fields: [NAME] })] });
    await run.session.start();
    expect(run.session.getState()).toMatchObject({ phase: "idle", problem: "not-a-form" });
    expect(run.asked).toEqual([]);
    await run.session.score();
    expect(run.asked).toEqual(["job"]);
    expect(run.session.getState()).toMatchObject({ phase: "done", problem: null });
    expect(run.page.fill).not.toHaveBeenCalled();
  });

  it("carries on with a later page of the same application, using its job description", async () => {
    const memory: JobMemory = new Map();
    await setup({ memory }).session.start();
    const run = setup({
      memory,
      scans: [
        scan({ isForm: false, text: "Page 2 of 3", fields: [{ ...WHY, label: "Why now?" }] }),
      ],
    });
    await run.session.start();
    expect(run.asked).not.toContain("job");
    expect(run.row("0:4")?.status).toBe("filled");
    expect(run.deps.saveJob.mock.calls[0]?.[1].jd).toContain("billing software");
  });

  it.each([
    [new PageError("no-access"), "no-access"],
    [new PageError("linkedin"), "linkedin"],
  ])("says why it cannot read the page (%s)", async (error, problem) => {
    const run = setup({ scans: [error] });
    await run.session.start();
    expect(run.session.getState()).toMatchObject({ phase: "idle", problem });
  });

  it("points at an embedded form it is not allowed to read", async () => {
    const lockedFrames = ["https://boards.greenhouse.io/embed/job_app"];
    const run = setup({ scans: [scan({ isForm: false, fields: [], lockedFrames })] });
    await run.session.start();
    expect(run.session.getState()).toMatchObject({ problem: "locked", lockedFrames });
  });
});

describe("failures", () => {
  it("keeps what was filled when the AI cannot be reached", async () => {
    const run = setup();
    run.deps.connect.mockRejectedValue(new Error("no credit"));
    await run.session.start();
    expect(run.session.getState()).toMatchObject({ phase: "done", error: "Explained: no credit" });
    expect(run.row("0:1")?.status).toBe("filled");
    expect(run.row("0:4")).toMatchObject({ status: "held", value: null });
  });

  it("says why it is waiting, and stops saying so", async () => {
    const { session, deps } = setup();
    const connect = deps.connect.getMockImplementation() as typeof deps.connect;
    const seen: (string | null)[] = [];
    session.subscribe(() => {
      const { pause } = session.getState();
      if (pause !== (seen.at(-1) ?? null)) seen.push(pause);
    });
    deps.connect.mockImplementation(async (signal, onWait) => {
      const ask = await connect(signal, onWait);
      return async (question) => {
        onWait("Gemini wants a pause.");
        await Promise.resolve();
        onWait(null);
        return ask(question);
      };
    });
    await session.start();
    expect(seen[0]).toBe("Gemini wants a pause.");
    expect(session.getState()).toMatchObject({ phase: "done", pause: null });
  });

  it("says nothing about a rewrite that a new start has cancelled", async () => {
    const { session, deps } = setup();
    await session.start();
    const failing: Ask = () => Promise.reject(new Error("cancelled"));
    deps.connect.mockImplementationOnce(async (signal) => {
      await new Promise((resolve) => signal.addEventListener("abort", resolve));
      return failing;
    });
    const rewriting = session.rewrite("0:4", { note: "Shorter" });
    await vi.waitFor(() => expect(deps.connect).toHaveBeenCalledTimes(4));
    await session.start();
    await rewriting;
    expect(session.getState()).toMatchObject({ phase: "done", error: null });
  });

  it("stops filling when told to, and shows no error for it", async () => {
    const run = setup();
    run.deps.connect.mockImplementation(async (signal) => {
      run.session.stop();
      signal.throwIfAborted();
      throw new Error("unreachable");
    });
    await run.session.start();
    expect(run.session.getState()).toMatchObject({ phase: "done", error: null });
    expect(run.row("0:4")?.status).not.toBe("filled");
  });

  it("puts a row back when a rewrite fails", async () => {
    const run = setup();
    await run.session.start();
    const before = run.row("0:4");
    run.deps.connect.mockRejectedValue(new Error("offline"));
    await run.session.rewrite("0:4", { note: "Shorter" });
    expect(run.row("0:4")).toEqual(before);
    expect(run.session.getState().error).toBe("Explained: offline");
  });
});

describe("stopping one answer", () => {
  it("puts the row back as it was when a rewrite is stopped", async () => {
    const run = setup();
    await run.session.start();
    const before = run.row("0:4");
    expect(before?.status).toBe("filled");
    const connected = run.deps.connect.mock.calls.length;
    run.deps.connect.mockImplementationOnce(
      (signal) =>
        new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason))),
    );
    const rewriting = run.session.rewrite("0:4", { note: "Shorter" });
    await vi.waitFor(() => expect(run.deps.connect).toHaveBeenCalledTimes(connected + 1));
    expect(run.row("0:4")?.status).toBe("writing");
    run.session.stop();
    await rewriting;
    expect(run.row("0:4")).toEqual(before);
    expect(run.session.getState().error).toBeNull();
  });

  it("says when Settings is where the problem gets fixed", async () => {
    const run = setup();
    run.deps.connect.mockRejectedValue(new Error("no key"));
    await run.session.start();
    expect(run.session.getState()).toMatchObject({
      error: "Explained: no key",
      inSettings: true,
    });
  });
});
