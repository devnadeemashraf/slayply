import { describe, it, expect } from "vitest";
import { emptyAnswers, type FormField, planField, topicOf, type Person } from "./index.js";
import { salaryAdvice } from "./salary.js";
const label = "What is the minimum salary that you would accept in British £ ONLY and per month?*";
const field: FormField = {
  label,
  kind: "text",
  help: "",
  hint: "",
  ref: "1",
  filled: false,
  required: true,
  options: [],
  maxChars: null,
  search: false,
};
const job = {
  title: "Senior Backend Engineer",
  location: "London",
  salary: "GBP 48,000 to 72,000 per year",
  company: "Here",
};
const now = Date.UTC(2026, 11, 29);
const answers = {
  ...emptyAnswers(),
  experience: [
    { entryId: 1, title: "Backend Engineer", start: "2020-01", end: "2025-01" },
    { entryId: 2, title: "Software developer", start: "2021-01", end: "2022-01" },
  ],
};
const person: Person = {
  answers: {
    ...answers,
    targets: { salaryMin: 80000, salaryCurrency: "GBP", salaryPeriod: "year" },
  },
  sheet: { facts: [], stories: [], prefs: {}, rules: [] },
  hasResumeFile: false,
  saved: [
    {
      key: "salary:United Kingdom",
      values: ["90000"],
      label: "Expected salary",
      updatedAt: new Date(now).toISOString(),
    },
  ],
};
describe("salary approval", () => {
  it.each([
    label,
    "Desired monthly pay (GBP)",
    "Minimum annual compensation",
    "What is your current salary?",
    "Expected salary in GBP per annum",
  ])("never writes or reuses an amount for %s", (label) => {
    expect(
      planField({ ...field, label }, person, { company: "Here", country: "United Kingdom" }, true),
    ).toMatchObject({ action: "ask", key: null, topic: "salary" });
  });
  it("uses the posted band, counts overlapping roles once and converts to monthly pounds", () => {
    const result = salaryAdvice(field, job, answers, [], now);
    expect(result).toMatchObject({ amount: 5000, currency: "GBP", period: "month", months: 60 });
    expect(salaryAdvice(field, job, emptyAnswers(), [], now)?.amount).toBe(4000);
    expect(salaryAdvice(field, job, person.answers, [], now)).toMatchObject({
      amount: 6667,
      aboveBand: true,
    });
  });
  it("uses published role data for a missing band, with a dated source", () => {
    const advice = salaryAdvice(field, { ...job, salary: "" }, answers, [], now);
    expect(advice?.url).toContain("nationalcareers.service.gov.uk/job-profiles/software-developer");
    expect(advice?.source).toContain("2026");
    expect(advice?.amount).toBe(4375);
  });
  it("prefers recent comparable postings to the national guide", () => {
    const history = ["A", "B", "C", "D"].map((company, i) => ({
      ...job,
      company,
      savedAt: i === 3 ? "2023-01-01" : new Date(now).toISOString(),
      salary: i === 3 ? "£10k - £20k per year" : "£48k - £72k per year",
    }));
    const advice = salaryAdvice(field, { ...job, salary: "" }, answers, history, now);
    expect(advice?.source).toContain("3");
    expect(advice?.amount).toBe(5000);
  });
  it.each([
    "Current salary",
    "Expected hourly pay",
    "Minimum salary GBP or USD per month",
    "Minimum net salary GBP per month",
    "Previous compensation",
    "Minimum salary per month or per year",
  ])("does not guess for %s", (label) => {
    expect(salaryAdvice({ ...field, label }, job, answers, [], now)).toBeNull();
  });
  it("converts monthly offers to annual amounts without exchanging currencies", () => {
    const annual = { ...field, label: "Minimum annual salary in EUR" };
    expect(
      salaryAdvice(annual, { ...job, salary: "€4,000 to €6,000 per month" }, answers, [], now)
        ?.amount,
    ).toBe(60000);
    expect(salaryAdvice(annual, job, answers, [], now)).toBeNull();
  });
  it("does not use ambiguous pay units or stale benchmarks", () => {
    for (const salary of ["£48 to £72k per year", "GBP 48000 to XYZ 72000 per year"]) {
      expect(
        salaryAdvice(field, { ...job, title: "Unknown", salary }, answers, [], now),
      ).toBeNull();
    }
    expect(salaryAdvice(field, { ...job, salary: "" }, answers, [], Date.UTC(2028, 0))).toBeNull();
    expect(
      salaryAdvice(
        { ...field, label: "Minimum salary in GBP or $ per month" },
        job,
        answers,
        [],
        now,
      ),
    ).toBeNull();
  });
  it("uses a local minimum on its own when no comparable jobs exist", () => {
    expect(
      salaryAdvice(field, { ...job, title: "Editor", salary: "" }, person.answers, [], now),
    ).toMatchObject({ amount: 6667, source: "Your profile minimum" });
  });
  it("rejects unsupported or missing evidence and respects existing values", () => {
    expect(topicOf(field)).toBe("salary");
    for (const salary of [
      "USD 48000 to 72000 per year",
      "£48-£72 an hour",
      "£72k to £48k per year",
      "£40k - £60k",
      "",
    ])
      expect(
        salaryAdvice(field, { ...job, title: "Unknown", salary }, answers, [], now),
      ).toBeNull();
    expect(
      planField({ ...field, filled: true }, person, { country: null, company: "" }, true).action,
    ).toBe("skip");
  });
});
