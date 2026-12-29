import { describe, expect, it } from "vitest";
import {
  type ApplyEvents,
  type Ask,
  emptyAnswers,
  type FormField,
  type JobMatch,
  type JobRead,
  jobReadSchema,
  type Person,
  planField,
  runApplication,
  type SavedAnswer,
  type Step,
  savedKey,
  scoreMatch,
  type Written,
  wireSchema,
  writeAnswers,
} from "./index.js";

const answers = {
  ...emptyAnswers(),
  profile: { name: "Asha K Rao", city: "Pune", country: "India", noticePeriod: "60 days" },
  private: {
    email: "asha@example.com",
    phone: "+91 98765 43210",
    links: ["https://www.linkedin.com/in/asha", "https://asha.dev"],
  },
  targets: {
    roles: ["Backend engineer"],
    salaryMin: 4000000,
    salaryCurrency: "INR",
    salaryPeriod: "year" as const,
  },
};
const saved = (key: string, ...values: string[]): SavedAnswer => ({
  key,
  label: key,
  values,
  updatedAt: "2026-12-24T00:00:00.000Z",
});
const person = (extra: Partial<Person> = {}): Person => ({
  sheet: {
    facts: [{ id: "F01", text: "At Northwind: moved billing to Postgres." }],
    stories: [],
    prefs: {},
    rules: ["Never claim a degree"],
  },
  answers,
  saved: [],
  hasResumeFile: true,
  ...extra,
});
let next = 0;
const field = (label: string, extra: Partial<FormField> = {}): FormField => ({
  ref: `0:${++next}`,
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
it("matches a unique international phone prefix locally and asks on ambiguity", () => {
  const code = (options: string[]) =>
    planField(
      field("Phone country code", { kind: "choice", options }),
      person(),
      { country: "Germany", company: "" },
      true,
    );
  expect(code(["Germany (+49)", "India (+91)"])).toMatchObject({
    topic: "phone",
    action: "fill",
    value: { type: "choose", options: ["India (+91)"] },
  });
  expect(code(["First (+91)", "Second (+91)"])).toMatchObject({ topic: "phone", action: "ask" });
});
const YES_NO = { kind: "choice" as const, options: ["Yes", "No"] };

const JOB: JobRead = {
  title: "Backend Engineer",
  company: "Acme",
  location: "Berlin, Germany",
  workMode: "hybrid",
  salary: "",
  requirements: [
    { need: "Postgres", importance: "must", met: "yes", factIds: ["F01"] },
    { need: "Rust", importance: "nice", met: "no", factIds: [] },
  ],
  roleFit: "yes",
  seniorityFit: "unknown",
  placeFit: "no",
  dealbreakers: [],
};
type Draft = {
  id: string;
  factIds: string[];
  options: string[];
  paragraphs: string[];
  missing: string | null;
};
const draft = (id: string, extra: Partial<Draft>): Draft => ({
  id,
  factIds: ["F01"],
  options: [],
  paragraphs: [],
  missing: null,
  ...extra,
});
const review = (id: string, unsupported: string[] = [], fixes: string[] = []) => ({
  id,
  unsupported,
  fixes,
  pass: unsupported.length + fixes.length === 0,
});

/** A scripted AI: each question name has a queue of replies. Unscripted reviews pass. */
function scripted(script: {
  job?: JobRead | Error;
  answers?: (Draft[] | Error)[];
  reviews?: (ReturnType<typeof review>[] | Error)[];
}) {
  const prompts: { name: string; text: string }[] = [];
  const ask: Ask = async ({ name, schema, system, prompt }) => {
    prompts.push({ name, text: `${system}\n${prompt}` });
    if (name === "job") {
      if (script.job instanceof Error) throw script.job;
      return schema.parse(script.job ?? JOB);
    }
    const next = name === "answers" ? script.answers?.shift() : script.reviews?.shift();
    if (next instanceof Error) throw next;
    if (name === "answers") return schema.parse({ answers: next ?? [] });
    const ids = [...prompt.matchAll(/<answer id="(q\d+)"/g)].map((match) => match[1] ?? "");
    return schema.parse({ reviews: next ?? ids.map((id) => review(id)) });
  };
  return { ask, prompts };
}

async function run(
  fields: FormField[],
  who: Person,
  ai: ReturnType<typeof scripted>,
  location = "",
) {
  const steps: Step[] = [];
  const written: Written[] = [];
  let match: JobMatch | undefined;
  const events: ApplyEvents = {
    onStep: (step) => void steps.push(step),
    onJob: (_, found) => {
      match = found;
    },
    onWritten: (result) => void written.push(result),
  };
  const known = { title: "", company: "", location, salary: "" };
  const error = await runApplication(
    {
      pageTitle: "Acme",
      jobText: "Acme needs a backend engineer. ".repeat(12),
      known,
      fields,
      person: who,
    },
    ai.ask,
    events,
  ).catch((e: unknown) => e);
  const step = (label: string) => steps.find((entry) => entry.field.label === label);
  return { steps, step, written, match, error };
}

describe("fields that need no AI", () => {
  it("fills identity, resume and repeated answers from the profile", async () => {
    const ai = scripted({});
    const { step } = await run(
      [
        field("First Name"),
        field("Last Name"),
        field("Email", { kind: "email" }),
        field("Phone", { kind: "tel" }),
        field("LinkedIn Profile"),
        field("Website"),
        field("Resume/CV", { kind: "file" }),
        field("Notice period"),
        field("Country", { kind: "choice", options: ["Indonesia +62", "India +91"] }),
      ],
      person(),
      ai,
    );
    const value = (label: string) => {
      const found = step(label);
      return found?.action === "fill" ? found.value : found?.action;
    };
    expect(value("First Name")).toEqual({ type: "text", text: "Asha" });
    expect(value("Last Name")).toEqual({ type: "text", text: "Rao" });
    expect(value("Email")).toEqual({ type: "text", text: "asha@example.com" });
    expect(value("LinkedIn Profile")).toEqual({
      type: "text",
      text: "https://www.linkedin.com/in/asha",
    });
    expect(value("Website")).toEqual({ type: "text", text: "https://asha.dev" });
    expect(value("Resume/CV")).toEqual({ type: "file" });
    expect(value("Notice period")).toEqual({ type: "text", text: "60 days" });
    expect(value("Country")).toEqual({ type: "choose", options: ["India +91"] });
  });

  it("leaves a filled field alone and skips optional unknowns", async () => {
    const { step } = await run(
      [field("Email", { filled: true }), field("Zip code", { required: false })],
      person(),
      scripted({}),
    );
    expect(step("Email")?.action).toBe("skip");
    expect(step("Zip code")?.action).toBe("skip");
  });
});

describe("personal and legal questions", () => {
  const AUTH = "Are you legally authorized to work in the country for which you are applying?";
  it("asks when nothing is saved, and never shows them to the AI", async () => {
    const ai = scripted({});
    const { step } = await run(
      [
        field(AUTH, YES_NO),
        field("Gender", { kind: "choice", options: ["Male", "Female"], required: false }),
        field("I agree to the privacy policy", { kind: "check" }),
      ],
      person(),
      ai,
    );
    expect(step(AUTH)).toMatchObject({ action: "ask", key: "workAuthorized:Germany" });
    expect(step("Gender")?.action).toBe("ask");
    expect(step("I agree to the privacy policy")?.action).toBe("ask");
    expect(
      ai.prompts.some(({ text }) => /legally authorized|Gender|privacy policy/.test(text)),
    ).toBe(false);
  });

  it("reuses a work permission answer only for the same country", async () => {
    const who = person({ saved: [saved("workAuthorized:India", "Yes")] });
    expect((await run([field(AUTH, YES_NO)], who, scripted({}))).step(AUTH)?.action).toBe("ask");
    expect(
      (await run([field(AUTH, YES_NO)], who, scripted({}), "Bengaluru")).step(AUTH),
    ).toMatchObject({ action: "fill", from: "saved" });
  });

  it("has nowhere to remember it when the country is unknown", async () => {
    const { step } = await run(
      [field(AUTH, YES_NO)],
      person(),
      scripted({ job: { ...JOB, location: "Remote" } }),
    );
    expect(step(AUTH)).toMatchObject({ action: "ask", key: null });
  });

  it("does not give a salary in the wrong currency", async () => {
    const salary = field("What are your salary expectations?");
    expect((await run([salary], person(), scripted({}), "Berlin")).step(salary.label)?.action).toBe(
      "ask",
    );
    expect((await run([salary], person(), scripted({}), "Pune")).step(salary.label)).toMatchObject({
      action: "fill",
      value: { type: "text", text: "INR 4,000,000 per year" },
    });
  });

  it("reuses a salary the person typed only for the same country", async () => {
    const salary = field("What are your salary expectations?");
    const who = person({ saved: [saved("salary:United States", "USD 150,000")] });
    expect((await run([salary], who, scripted({}), "Berlin")).step(salary.label)).toMatchObject({
      action: "ask",
      key: "salary:Germany",
    });
    expect(
      (await run([salary], who, scripted({}), "Austin, United States")).step(salary.label),
    ).toMatchObject({ action: "fill", value: { type: "text", text: "USD 150,000" } });
  });

  it("keeps an agreement by its exact wording, whoever the employer is", () => {
    const key = (label: string, company: string) =>
      savedKey("consent", { label }, { country: null, company });
    expect(key("I agree to Acme's terms", "Acme")).toBe(key("I agree to Globex's terms", "Globex"));
    expect(key("I agree to Acme's terms", "Acme")).not.toBe(key("I agree to arbitration", "Acme"));
  });
});

describe("written answers", () => {
  const WHY = field("Why Acme?", { kind: "longtext" });
  const good = [
    "Billing is the part of Acme I want to work on.",
    "I moved billing to Postgres at Northwind.",
    "Acme needs a backend engineer for that work, so I'd start there.",
  ];
  const text = good.join("\n\n");

  it("accepts a draft that passes both checks", async () => {
    const ai = scripted({ answers: [[draft("q1", { paragraphs: good })]] });
    const { written } = await run([WHY], person(), ai);
    expect(written).toEqual([
      { ref: WHY.ref, status: "ready", answer: text, options: [], factIds: ["F01"] },
    ]);
    expect(ai.prompts.find(({ name }) => name === "answers")?.text).toContain(
      "Never claim a degree",
    );
  });

  it("sends an invented number back with the reason, then accepts the fix", async () => {
    const ai = scripted({
      answers: [
        [draft("q1", { paragraphs: ["I cut costs by 70%."] })],
        [draft("q1", { paragraphs: good })],
      ],
    });
    const { written } = await run([WHY], person(), ai);
    expect(written[0]?.status).toBe("ready");
    const drafts = ai.prompts.filter(({ name }) => name === "answers");
    expect(drafts).toHaveLength(2);
    expect(drafts[1]?.text).toContain("not in the facts you cited: 70");
  });

  it("holds an answer the reviewer keeps rejecting, instead of filling it", async () => {
    const rejected = [review("q1", ["“led the team” is not in F01"])];
    const ai = scripted({
      answers: [1, 2, 3].map(() => [draft("q1", { paragraphs: good })]),
      reviews: [rejected, rejected, rejected],
    });
    const { written } = await run([WHY], person(), ai);
    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject({
      status: "held",
      problems: [expect.stringContaining("led the team")],
    });
  });

  it.each([
    [
      "the check",
      { answers: [[draft("q1", { paragraphs: good })]], reviews: [new Error("limit")] },
    ],
    [
      "a rewrite",
      {
        answers: [[draft("q1", { paragraphs: good })], new Error("limit")],
        reviews: [[review("q1", ["“led the team” is not in F01"])]],
      },
    ],
  ])("hands over the draft when %s fails, and never as finished", async (_name, script) => {
    const { written, error } = await run([WHY], person(), scripted(script));
    expect(error).toEqual(new Error("limit"));
    expect(written).toEqual([
      expect.objectContaining({
        status: "held",
        answer: text,
        problems: expect.arrayContaining([expect.stringContaining("Read it before you use it")]),
      }),
    ]);
  });

  it("keeps the other answers when one group of questions fails", async () => {
    const many = Array.from({ length: 11 }, (_, index) =>
      field(`Question ${index}`, { kind: "longtext" }),
    );
    const ai = scripted({
      answers: [new Error("limit"), [draft("q1", { paragraphs: good })]],
    });
    const { written, error } = await run(many, person(), ai);
    expect(error).toEqual(new Error("limit"));
    expect(written).toEqual([expect.objectContaining({ ref: many[10]?.ref, status: "ready" })]);
  });

  it("does not hold a true answer over style alone", async () => {
    const picky = [review("q1", [], ["Tighten the opening."])];
    const again = () => [draft("q1", { paragraphs: good })];
    const { written } = await run(
      [WHY],
      person(),
      scripted({ answers: [again(), again(), again()], reviews: [picky, picky, picky] }),
    );
    expect(written[0]?.status).toBe("ready");
  });

  it("polishes a true answer once, and keeps it when the rewrite is worse", async () => {
    const picky = [review("q1", [], ["Tighten the opening."])];
    for (const worse of [
      [draft("q1", { paragraphs: ["I cut costs by 70%."] })],
      [draft("q1", { missing: "Why Acme?" })],
      [],
      new Error("limit"),
    ]) {
      const ai = scripted({
        answers: [[draft("q1", { paragraphs: good })], worse],
        reviews: [picky],
      });
      const { written } = await run([WHY], person(), ai);
      expect(written).toEqual([expect.objectContaining({ status: "ready", answer: text })]);
      expect(ai.prompts.filter(({ name }) => name === "answers")).toHaveLength(2);
    }
  });

  it("types every answer out, whatever characters the AI used", async () => {
    const fancy = [
      "Billing — that\u2019s the part of Acme I want to work on…",
      "**I moved billing** to Postgres at Northwind -- live.",
      "• I\u2019d start with “backend” work.",
    ];
    const ai = scripted({ answers: [[draft("q1", { paragraphs: fancy })]] });
    const { written } = await run([WHY], person(), ai);
    expect(written).toMatchObject([
      {
        status: "ready",
        answer: [
          "Billing, that's the part of Acme I want to work on...",
          "I moved billing to Postgres at Northwind, live.",
          'I\'d start with "backend" work.',
        ].join("\n\n"),
      },
    ]);
  });

  it("sends an answer back once when it has lost its shape", async () => {
    const ai = scripted({
      answers: [
        [draft("q1", { paragraphs: ["I moved billing to Postgres."] })],
        [draft("q1", { paragraphs: good })],
      ],
    });
    const { written } = await run([WHY], person(), ai);
    expect(written[0]).toMatchObject({ status: "ready", answer: text });
    expect(ai.prompts.filter(({ name }) => name === "answers")[1]?.text).toContain(
      "It has 1 paragraphs. Follow the format: 3.",
    );
  });

  it("changes the answer that is there when asked for more depth", async () => {
    const ai = scripted({ answers: [[draft("q1", { paragraphs: good })]] });
    const job = { title: "Backend Engineer", company: "Acme", text: "Billing at Acme." };
    await writeAnswers(
      { fields: [WHY], sheet: person().sheet, job, depth: "deeper", current: "My own words." },
      ai.ask,
      () => {},
    );
    expect(ai.prompts[0]?.text).toContain("<current_answer>\nMy own words.\n</current_answer>");
    expect(ai.prompts[0]?.text).toContain("asked for more depth");
  });

  it("asks the person when a fact is missing", async () => {
    const { written } = await run(
      [WHY],
      person(),
      scripted({ answers: [[draft("q1", { missing: "Have you used Acme?", factIds: [] })]] }),
    );
    expect(written).toEqual([{ ref: WHY.ref, status: "missing", ask: "Have you used Acme?" }]);
  });

  it("shows the writer every option in a long fixed list", async () => {
    const options = [...Array.from({ length: 90 }, (_, i) => "Database " + i), "PostgreSQL"];
    const pick = field("Which database do you know?", { kind: "choice", options });
    const ai = scripted({ answers: [[draft("q1", { options: ["PostgreSQL"] })]] });
    await run([pick], person(), ai);
    const request = ai.prompts.find((item) => item.name === "answers");
    expect(options.every((option) => request?.text.includes("- " + option))).toBe(true);
  });

  it("only picks listed options that a fact supports", async () => {
    const pick = field("Which database do you know?", {
      kind: "choice",
      options: ["PostgreSQL", "MySQL"],
    });
    const ai = scripted({
      answers: [[draft("q1", { options: ["Oracle"] })], [draft("q1", { options: ["postgresql"] })]],
    });
    const { written } = await run([pick], person(), ai);
    expect(written).toEqual([
      { ref: pick.ref, status: "ready", answer: "", options: ["PostgreSQL"], factIds: ["F01"] },
    ]);
  });

  it("still finishes the answers when the job cannot be read", async () => {
    const AUTH = field("Are you authorized to work here?", YES_NO);
    const ai = scripted({
      job: new Error("provider down"),
      answers: [[draft("q1", { paragraphs: good })]],
    });
    const { written, step, error } = await run([WHY, AUTH], person(), ai);
    expect(written[0]?.status).toBe("ready");
    expect(step(AUTH.label)?.action).toBe("ask");
    expect(error).toMatchObject({ message: "provider down" });
  });
});

describe("scoreMatch", () => {
  const sheet = person().sheet;
  it("weighs must-haves above nice-to-haves and ignores targets that were not set", () => {
    const match = scoreMatch({ ...JOB, placeFit: "unknown" }, sheet);
    expect(match.score).toBe(Math.round(((0.75 * 70 + 12) / 82) * 100));
    expect(match.band).toBe("strong");
  });
  it("does not count a requirement whose fact does not exist", () => {
    const read = {
      ...JOB,
      requirements: [
        { need: "Go", importance: "must" as const, met: "yes" as const, factIds: ["F77"] },
      ],
    };
    expect(scoreMatch(read, sheet).requirements[0]).toMatchObject({ met: "no", factIds: [] });
  });
  it("caps a job that hits a dealbreaker", () => {
    expect(scoreMatch({ ...JOB, dealbreakers: ["On-site five days"] }, sheet)).toMatchObject({
      score: 30,
      band: "weak",
    });
  });
});

it("produces a schema every provider accepts", () => {
  const json = JSON.stringify(wireSchema(jobReadSchema));
  expect(json).toContain('"additionalProperties":false');
  expect(json).not.toMatch(/oneOf|minimum|maximum|minLength|maxItems|\$schema/);
});
