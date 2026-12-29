import {
  type Ask,
  aiRuleIn,
  type FillValue,
  type FormField,
  type JobInfo,
  type JobMatch,
  type JobStatus,
  LIMITS,
  type Person,
  runApplication,
  type SavedAnswer,
  type Step,
  type Topic,
  valueFor,
  type WriteInput,
  type Written,
  writeAnswers,
} from "@slayply/core";
import type { JobDraft } from "../../data/job-store.js";
import type { FillFile } from "../../page/agent.js";
import {
  type FillOutcome,
  type Page,
  PageError,
  type PageProblem,
  type TabScan,
} from "../../page/tab.js";

export type RowStatus =
  /** Not decided yet. */
  | "waiting"
  | "writing"
  | "filled"
  /** Only the person can answer. */
  | "ask"
  /** The writer needs a fact it does not have. */
  | "missing"
  /** Written, but it did not pass its checks. */
  | "held"
  /** Slayply had a value and the page would not take it. */
  | "refused"
  /** Taken off the page again by undo. */
  | "cleared"
  | "blank";

/** What the person wants changed about an answer, and the text to change. */
export type Change = Pick<WriteInput, "note" | "depth" | "current">;

export type Row = {
  field: FormField;
  topic: Topic | null;
  status: RowStatus;
  from: "profile" | "saved" | "written" | "you" | "page" | null;
  value: FillValue | null;
  note: string;
  /** Where the person's answer will be remembered, if it can be. */
  key: string | null;
  /** The facts a written answer rests on, in the person's words. */
  basis: string[];
};

export type ApplyState = {
  phase: "idle" | "reading" | "working" | "done";
  /** Why there is no form to show. */
  problem: PageProblem | "locked" | "sign-in" | "not-a-form" | null;
  lockedFrames: string[];
  /** What the page itself says about the job, shown until the AI has read it. */
  page: { url: string; title: string; where: string } | null;
  job: JobInfo | null;
  match: JobMatch | null;
  rows: Row[];
  /** What the employer says about using AI, in their words. */
  aiRule: string | null;
  error: string | null;
  /** The way past the error is in Settings. */
  inSettings: boolean;
  /** When this run started, for showing how long it has been. */
  startedAt: number;
  /** The record of this application in Jobs, once there is one. */
  jobId: string | null;
  /** Why nothing is happening for a while, such as a pause the AI provider asked for. */
  pause: string | null;
  submitted: boolean;
};

export type SessionDeps = {
  openPage(): Promise<Page>;
  loadPerson(): Promise<{ person: Person; file: FillFile | null; resumeName: string }>;
  /** `onWait` is told why the AI is pausing, and `null` when it carries on. */
  connect(signal: AbortSignal, onWait: (why: string | null) => void): Promise<Ask>;
  explain(error: unknown): string;
  /** Whether Settings is where the error gets fixed. */
  isFixedInSettings(error: unknown): boolean;
  remember(answer: Omit<SavedAnswer, "updatedAt">): Promise<void>;
  learn(fact: string): Promise<void>;
  saveJob(id: string, draft: JobDraft): Promise<void>;
  /** Returns the status the job had before. */
  setJobStatus(id: string, status: JobStatus): Promise<JobStatus | null>;
  /** What was read and written for each job while the panel is open. Shared between tabs. */
  memory: JobMemory;
};

type Remembered = {
  job?: { info: JobInfo; match: JobMatch };
  /** The fullest description seen, because later pages of a form often leave it out. */
  text: string;
  written: Map<string, Extract<Written, { status: "ready" }>>;
};
export type JobMemory = Map<string, Remembered>;

const EMPTY: ApplyState = {
  phase: "idle",
  problem: null,
  lockedFrames: [],
  page: null,
  job: null,
  match: null,
  rows: [],
  aiRule: null,
  error: null,
  inSettings: false,
  startedAt: 0,
  jobId: null,
  pause: null,
  submitted: false,
};

const OUTCOME_NOTE: Record<FillOutcome, string> = {
  filled: "",
  kept: "You already filled this in, so Slayply left it alone. Its version is here.",
  refused: "The page wouldn't take this one. Copy it across yourself.",
};
type PutOptions = { file?: FillFile | null; signal?: AbortSignal; own?: boolean };

const questionKey = ({ kind, label, options }: FormField): string =>
  [kind, label, ...options].join("\n");

/** The words of a value, for showing, copying and saving. */
export function valueText(value: FillValue | null): string {
  if (!value) return "";
  if (value.type === "text") return value.text;
  if (value.type === "choose") return value.options.join(", ");
  return value.type === "check" ? (value.on ? "Yes" : "No") : "Resume attached";
}

async function jobId(key: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Rows that need the person, in page order. */
export const needsPerson = ({ status, field }: Row): boolean =>
  status === "ask" ||
  status === "missing" ||
  status === "held" ||
  (status === "refused" && field.required);

/**
 * One application in one tab. It holds the state the panel draws and nothing else: the page, the
 * AI and the stores are passed in, so every path runs in tests without a browser or a network.
 */
export function createSession(deps: SessionDeps) {
  let state = EMPTY;
  let page: Page | null = null;
  let scan: TabScan | null = null;
  let controller: AbortController | null = null;
  let statusBefore: JobStatus | null = null;
  let facts = new Map<string, string>();
  // The page can work one list at a time, so fields are filled one after another.
  let filling: Promise<unknown> = Promise.resolve();
  const listeners = new Set<() => void>();

  function set(patch: Partial<ApplyState>): void {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  }
  const setRow = (ref: string, patch: Partial<Row>) =>
    set({ rows: state.rows.map((row) => (row.field.ref === ref ? { ...row, ...patch } : row)) });
  const rowOf = (ref: string) => state.rows.find((row) => row.field.ref === ref);

  const fail = (error: unknown) =>
    set({ error: deps.explain(error), inSettings: deps.isFixedInSettings(error) });

  const onWait = (pause: string | null) => set({ pause });

  const factsFor = (ids: string[]) => ids.flatMap((id) => facts.get(id) ?? []);

  async function load() {
    const loaded = await deps.loadPerson();
    const { sheet } = loaded.person;
    facts = new Map([...sheet.facts, ...sheet.stories].map(({ id, text }) => [id, text]));
    return loaded;
  }

  function memoryFor(key: string): Remembered {
    const known = deps.memory.get(key);
    if (known) return known;
    const fresh: Remembered = { text: "", written: new Map() };
    deps.memory.set(key, fresh);
    return fresh;
  }

  /** Puts a value on the page and records whether the page took it. */
  function put(
    ref: string,
    value: FillValue,
    from: Row["from"],
    { file, signal, own = false }: PutOptions = {},
  ): Promise<void> {
    const task = filling.then(async () => {
      if (signal?.aborted || !page) return;
      const outcome = await page
        .fill(ref, value, { own, ...(value.type === "file" && file ? { file } : {}) })
        .catch((): FillOutcome => "refused");
      setRow(ref, {
        value,
        from: outcome === "kept" ? "page" : from,
        status: outcome === "refused" ? "refused" : "filled",
        note: OUTCOME_NOTE[outcome],
      });
    });
    filling = task;
    return task;
  }

  function onStep(step: Step, file: FillFile | null, signal: AbortSignal): void {
    const { ref } = step.field;
    const { topic } = step;
    if (signal.aborted) return;
    if (step.action === "fill") {
      setRow(ref, { topic });
      void put(ref, step.value, step.from, { file, signal });
    } else if (step.action === "ask") {
      setRow(ref, { topic, status: "ask", note: step.why, key: step.key });
    } else if (step.action === "write") {
      setRow(ref, { topic, status: "writing" });
    } else if (step.action === "skip") {
      setRow(ref, {
        topic,
        note: step.why,
        ...(step.field.filled ? { status: "filled", from: "page" } : { status: "blank" }),
      });
    }
  }

  function onWritten(result: Written, signal: AbortSignal, own = false): void {
    if (signal.aborted) return;
    const row = rowOf(result.ref);
    if (!row) return;
    if (result.status === "missing") {
      setRow(result.ref, {
        status: row.field.options.length ? "ask" : "missing",
        note: result.ask,
        value: null,
      });
    } else if (result.status === "blank") {
      setRow(result.ref, { status: "blank", note: "Optional, and nothing true worth adding." });
    } else {
      const texts = result.options.length > 0 ? result.options : [result.answer];
      const value = valueFor(row.field, texts) ?? { type: "text", text: texts.join(", ") };
      if (result.status === "held") {
        const note = result.problems.join(" ");
        setRow(result.ref, { status: "held", value, note, basis: factsFor(result.factIds) });
      } else {
        if (scan) memoryFor(scan.key).written.set(questionKey(row.field), result);
        setRow(result.ref, { basis: factsFor(result.factIds) });
        void put(result.ref, value, "written", { signal, own });
      }
    }
  }

  async function keepJob(resumeName: string): Promise<void> {
    if (!scan) return;
    const { job, match } = state;
    const title = job?.title || scan.facts.title || scan.title;
    if (!title) return;
    const id = await jobId(scan.key);
    await deps.saveJob(id, {
      title: title.slice(0, 500),
      company: job?.company || scan.facts.company,
      location: job?.location || scan.facts.location,
      jd: memoryFor(scan.key).text.slice(0, LIMITS.jdChars),
      resumeName,
      url: scan.url.slice(0, 2048),
      salary: job?.salary || scan.facts.salary,
      ...(match
        ? {
            score: match.score,
            gaps: match.requirements
              .filter(({ met }) => met !== "yes")
              .map(({ need }) => need.slice(0, 500))
              .slice(0, 20),
          }
        : {}),
      answers: state.rows
        .filter(
          ({ status, from, field }) =>
            status === "filled" &&
            (from === "written" || (from === "you" && field.kind === "longtext")),
        )
        .map(({ field, value }) => ({
          question: field.label.slice(0, 5000),
          text: valueText(value),
        })),
    });
    set({ jobId: id });
  }

  const newRow = (field: FormField): Row => ({
    field,
    topic: null,
    status: "waiting",
    from: null,
    value: null,
    note: "",
    key: null,
    basis: [],
  });

  async function fillFields(
    fields: FormField[],
    found: TabScan,
    loaded: Awaited<ReturnType<SessionDeps["loadPerson"]>>,
    signal: AbortSignal,
  ): Promise<void> {
    const memory = memoryFor(found.key);
    const reused = new Set<string>();
    for (const field of fields) {
      const known = memory.written.get(questionKey(field));
      if (!known || field.filled) continue;
      reused.add(field.ref);
      onWritten({ ...known, ref: field.ref }, signal);
    }
    await runApplication(
      {
        pageTitle: found.title,
        jobText: memory.text,
        known: found.facts,
        fields: fields.filter(({ ref }) => !reused.has(ref)),
        person: loaded.person,
        ...(memory.job ? { job: memory.job } : {}),
      },
      // Connected only when there is something to ask, so known answers fill without waiting.
      async (question) => (await deps.connect(signal, onWait))(question),
      {
        onStep: (step) => onStep(step, loaded.file, signal),
        onJob: (info, match) => {
          memory.job = { info, match };
          if (!signal.aborted) set({ job: info, match });
        },
        onWritten: (result) => onWritten(result, signal),
      },
    );
    await filling;
  }

  async function work(fields: FormField[], found: TabScan): Promise<void> {
    controller = new AbortController();
    const { signal } = controller;
    const memory = memoryFor(found.key);
    if (found.text.length > memory.text.length) memory.text = found.text;
    set({
      phase: "working",
      startedAt: state.phase === "reading" ? state.startedAt : Date.now(),
      problem: null,
      error: null,
      aiRule: aiRuleIn([
        ...fields.map(({ label, help }) => `${label}\n${help}`),
        ...memory.text.split("\n"),
      ]),
      rows: fields.map(newRow),
    });

    let resumeName = "";
    try {
      const loaded = await load();
      resumeName = loaded.resumeName;
      await fillFields(fields, found, loaded, signal);
      // An answer can reveal more questions ("If yes, …"), so look again until nothing is new.
      for (let pass = 0; pass < 2 && fields.length > 0 && !signal.aborted && page; pass++) {
        const known = new Set(state.rows.map(({ field }) => field.ref));
        const later = (await page.scan()).fields.filter(({ ref }) => !known.has(ref));
        if (later.length === 0 || signal.aborted) break;
        set({ rows: [...state.rows, ...later.map(newRow)] });
        await fillFields(later, found, loaded, signal);
      }
    } catch (error) {
      if (!signal.aborted) fail(error);
    }
    if (controller?.signal !== signal) return;
    await filling;
    // Whatever is still open now was not written; the person can write it or try again.
    set({
      phase: "done",
      rows: state.rows.map((row) =>
        row.status === "waiting" || row.status === "writing"
          ? { ...row, status: row.field.required ? "held" : "blank", note: "Not written yet." }
          : row,
      ),
    });
    await keepJob(resumeName).catch(fail);
  }

  async function writeOne(row: Row, change: Change = {}): Promise<void> {
    if (!scan) return;
    const { ref } = row.field;
    if (!state.rows.some(({ status }) => status === "writing")) set({ startedAt: Date.now() });
    setRow(ref, { status: "writing", note: "" });
    set({ error: null });
    if (!controller || controller.signal.aborted) controller = new AbortController();
    const { signal } = controller;
    // Puts the row back as it was, so nothing the person had is lost. Not after a new run began.
    const giveBack = () => {
      if (controller?.signal === signal && rowOf(ref)?.status === "writing") setRow(ref, row);
    };
    try {
      const { person, resumeName } = await load();
      const ask = await deps.connect(signal, onWait);
      await writeAnswers(
        {
          fields: [row.field],
          sheet: person.sheet,
          job: {
            title: state.job?.title || scan.title,
            company: state.job?.company ?? "",
            text: memoryFor(scan.key).text,
          },
          ...change,
        },
        ask,
        (result) => onWritten(result, signal, true),
      );
      if (signal.aborted) {
        giveBack();
        return;
      }
      await filling;
      await keepJob(resumeName);
    } catch (error) {
      giveBack();
      if (!signal.aborted) fail(error);
    }
  }

  return {
    getState: () => state,
    /** Only pay read directly from the page can be called a posted range. */
    salaryJob: () =>
      scan && { ...scan.facts, title: scan.facts.title || state.job?.title || scan.title },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** Reads the page and fills it. `anyway` skips the check that it looks like an application. */
    async start({ anyway = false } = {}): Promise<void> {
      if (state.phase === "reading" || state.phase === "working") return;
      controller?.abort();
      controller = null;
      set({ ...EMPTY, phase: "reading", startedAt: Date.now() });
      try {
        page = await deps.openPage();
        scan = await page.scan();
      } catch (error) {
        const problem = error instanceof PageError ? error.problem : "no-access";
        set({ phase: "idle", problem });
        return;
      }
      const seen = deps.memory.has(scan.key);
      set({
        page: {
          url: scan.url,
          title: scan.facts.title || scan.title,
          where: [scan.facts.company, scan.facts.location, scan.facts.salary]
            .filter(Boolean)
            .join(", "),
        },
      });
      if (scan.isForm || ((seen || anyway) && !scan.signIn && scan.fields.length > 0)) {
        await work(scan.fields, scan);
        return;
      }
      const problem = scan.signIn ? "sign-in" : "not-a-form";
      set({
        phase: "idle",
        problem: scan.lockedFrames.length > 0 ? "locked" : problem,
        lockedFrames: scan.lockedFrames,
      });
    },

    /** Scores a job page that has no form on it. */
    async score(): Promise<void> {
      if (scan && state.phase === "idle") await work([], scan);
    },

    stop(): void {
      controller?.abort();
    },

    /** The person's own answer to a field. Returns what is wrong with it, or `null`. */
    async answer(ref: string, values: string[], remember: boolean): Promise<string | null> {
      const row = rowOf(ref);
      if (!row) return "That field isn't on the page any more.";
      const value = valueFor(row.field, values);
      if (!value) {
        const { maxChars } = row.field;
        return maxChars !== null && (values[0]?.length ?? 0) > maxChars
          ? `Keep it under ${maxChars} characters.`
          : "Enter an answer first.";
      }
      await put(ref, value, "you", { own: row.topic !== "salary" });
      setRow(ref, { basis: [] });
      if (remember && row.key) {
        try {
          await deps.remember({ key: row.key, label: row.field.label.slice(0, 1000), values });
        } catch (error) {
          fail(error);
        }
      }
      return null;
    },

    /** Saves the missing fact to the profile, then writes the answer with it. */
    async tell(ref: string, reply: string): Promise<void> {
      const row = rowOf(ref);
      if (!row || reply.trim() === "") return;
      try {
        await deps.learn(`${row.note} ${reply.trim()}`);
      } catch (error) {
        fail(error);
        return;
      }
      await writeOne(row);
    },

    /** Writes the answer again with a change: a request in words, or more or less detail. */
    async rewrite(ref: string, change: Change): Promise<void> {
      const row = rowOf(ref);
      if (row && row.topic !== "salary") await writeOne(row, change);
    },

    /** Takes everything off the page again. Returns how many fields were cleared. */
    async undo(): Promise<void> {
      if (!page) return;
      const cleared = new Set(await page.undo().catch(() => []));
      set({
        rows: state.rows.map((row) =>
          cleared.has(row.field.ref) ? { ...row, status: "cleared", note: "" } : row,
        ),
      });
    },

    /** Puts back what undo took off, without asking the AI again. */
    async redo(): Promise<void> {
      const { file } = await deps.loadPerson();
      for (const { field, value, from, status } of state.rows) {
        if (status === "cleared" && value) await put(field.ref, value, from, { file });
      }
    },

    async reveal(ref: string): Promise<void> {
      await page?.reveal(ref).catch(() => undefined);
    },

    async submitted(): Promise<void> {
      if (!scan) return;
      try {
        const id = await jobId(scan.key);
        statusBefore = await deps.setJobStatus(id, "applied");
        set({ submitted: true, jobId: id });
      } catch (error) {
        fail(error);
      }
    },

    /** Takes back a "submitted" pressed too early. What is on the page stays there. */
    async notSubmitted(): Promise<void> {
      if (!state.submitted || !state.jobId) return;
      try {
        await deps.setJobStatus(state.jobId, statusBefore ?? "saved");
        set({ submitted: false });
      } catch (error) {
        fail(error);
      }
    },
  };
}

export type Session = ReturnType<typeof createSession>;
