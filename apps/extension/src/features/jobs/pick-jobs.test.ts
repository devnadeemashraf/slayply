import type { JobRecord } from "@slayply/core";
import { describe, expect, it } from "vitest";
import { headline, pickJobs } from "./pick-jobs.js";

const job = (title: string, patch: Partial<JobRecord> = {}) =>
  ({ title, company: "Acme", location: "Pune", status: "applied", ...patch }) as JobRecord;
const JOBS = [
  job("Backend Engineer", { score: 40 }),
  job("Designer", { status: "saved" }),
  job("Platform Engineer", { score: 90, company: "Tidewater", status: "offer" }),
];
const titles = (options: Partial<Parameters<typeof pickJobs>[1]>) =>
  pickJobs(JOBS, { only: "", search: "", sort: "newest", ...options }).map(({ title }) => title);

describe("pickJobs", () => {
  it("shows everything, newest first, until asked otherwise", () => {
    expect(titles({})).toEqual(["Backend Engineer", "Designer", "Platform Engineer"]);
  });

  it("filters by status", () => {
    expect(titles({ only: "saved" })).toEqual(["Designer"]);
  });

  it("finds jobs that have every word, in any order and case", () => {
    expect(titles({ search: "tidewater ENGINEER" })).toEqual(["Platform Engineer"]);
    expect(titles({ search: "engineer berlin" })).toEqual([]);
  });

  it("puts the best match first and jobs without a score last", () => {
    expect(titles({ sort: "match" })).toEqual([
      "Platform Engineer",
      "Backend Engineer",
      "Designer",
    ]);
    expect(JOBS[0]?.title).toBe("Backend Engineer");
  });
});

describe("headline", () => {
  it("counts only what there is", () => {
    expect(headline(JOBS)).toBe("3 jobs. 1 applied, 1 offer.");
    expect(headline([job("One", { status: "saved" })])).toBe("1 job.");
  });
});
