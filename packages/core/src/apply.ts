import type { Ask } from "./ask.js";
import { countryIn } from "./countries.js";
import type { FormField } from "./form.js";
import {
  JOB_READ_SYSTEM,
  type JobInfo,
  type JobMatch,
  jobReadPrompt,
  jobReadSchema,
  scoreMatch,
} from "./job.js";
import { type Person, type Place, planField, type Step } from "./plan.js";
import { type Written, writeAnswers } from "./write.js";

export type ApplyInput = {
  pageTitle: string;
  jobText: string;
  /** Read from the page's own data; the AI's reading fills in what is empty. */
  known: Pick<JobInfo, "title" | "company" | "location" | "salary">;
  fields: readonly FormField[];
  person: Person;
  /** From an earlier page of the same application, so the job is not read twice. */
  job?: { info: JobInfo; match: JobMatch };
};

export type ApplyEvents = {
  /** A decision that needed no AI. Arrives first, so the form starts filling at once. */
  onStep(step: Step): void;
  onJob(job: JobInfo, match: JobMatch): void;
  onWritten(result: Written): void;
};

/** Job posts shorter than this are a form with no description, so there is nothing to score. */
export const MIN_JOB_TEXT = 200;

/**
 * One click, start to finish: fill what is known, read the job, and write the rest. The job is read
 * and the answers are written at the same time, so the slower of the two sets the wait.
 */
export async function runApplication(
  input: ApplyInput,
  ask: Ask,
  events: ApplyEvents,
): Promise<void> {
  const { person, known, fields } = input;
  const place: Place = { country: countryIn(known.location), company: known.company };
  const waiting: FormField[] = [];
  const toWrite: FormField[] = [];
  for (const field of fields) {
    const step = planField(field, person, place, false);
    if (step.action === "wait") waiting.push(field);
    else if (step.action === "write") toWrite.push(field);
    if (step.action !== "wait") events.onStep(step);
  }

  const readJob = async () => {
    let info: JobInfo = { ...known, workMode: "unknown" };
    try {
      if (input.job) {
        info = input.job.info;
        events.onJob(info, input.job.match);
        return;
      }
      if (input.jobText.trim().length < MIN_JOB_TEXT) return;
      const read = await ask({
        name: "job",
        effort: "medium",
        schema: jobReadSchema,
        system: JOB_READ_SYSTEM,
        prompt: jobReadPrompt({
          pageTitle: input.pageTitle,
          jobText: input.jobText,
          sheet: person.sheet,
          answers: person.answers,
        }),
      });
      info = {
        title: known.title || read.title,
        company: known.company || read.company,
        location: known.location || read.location,
        salary: known.salary || read.salary,
        workMode: read.workMode,
      };
      events.onJob(info, scoreMatch(read, person.sheet));
    } finally {
      // Whether or not the job could be read, every field gets a decision.
      const where: Place = { country: countryIn(info.location), company: info.company };
      for (const field of waiting) events.onStep(planField(field, person, where, true));
    }
  };

  const write = async () => {
    if (toWrite.length === 0) return;
    const job = {
      title: known.title || input.pageTitle,
      company: known.company,
      text: input.jobText,
    };
    await writeAnswers({ fields: toWrite, sheet: person.sheet, job }, ask, events.onWritten);
  };

  // Let both finish before reporting a failure, so one failing never throws away the other.
  const results = await Promise.allSettled([readJob(), write()]);
  for (const result of results) if (result.status === "rejected") throw result.reason;
}
