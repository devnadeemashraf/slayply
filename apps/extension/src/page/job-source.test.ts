import { describe, expect, it } from "vitest";
import { jobKey, jobSourceFor } from "./job-source.js";

const WORKDAY = "https://acme.wd5.myworkdayjobs.com";

describe("jobSourceFor", () => {
  it.each([
    ["https://jobs.lever.co/acme/9f/apply", "https://jobs.lever.co/acme/9f"],
    ["https://jobs.ashbyhq.com/acme/9f/application", "https://jobs.ashbyhq.com/acme/9f"],
    [
      "https://apply.workable.com/acme/j/AB12/apply/",
      "https://apply.workable.com/api/v2/accounts/acme/jobs/AB12",
    ],
    [
      "https://boards.greenhouse.io/embed/job_app?for=acme&token=12",
      "https://boards-api.greenhouse.io/v1/boards/acme/jobs/12",
    ],
    [
      `${WORKDAY}/en-US/Careers/job/Pune/Engineer_R1/apply/applyManually`,
      `${WORKDAY}/wday/cxs/acme/Careers/job/Pune/Engineer_R1`,
    ],
    [
      `${WORKDAY}/Careers/job/Pune/Engineer_R1`,
      `${WORKDAY}/wday/cxs/acme/Careers/job/Pune/Engineer_R1`,
    ],
    [
      "https://jobs.smartrecruiters.com/oneclick-ui/company/Acme/publication/ab-12?dcr_ci=Acme",
      "https://api.smartrecruiters.com/v1/companies/Acme/postings/ab-12",
    ],
  ])("%s", (page, api) => {
    expect(jobSourceFor(page)?.url).toBe(api);
  });

  it.each([
    "https://jobs.lever.co/acme/9f",
    "https://acme.example/careers/12",
    "https://myworkdayjobs.com.evil.example/Careers/job/a/b_1",
  ])("has nothing to look up for %s", (page) => {
    expect(jobSourceFor(page)).toBeNull();
  });
});

describe("jobKey", () => {
  it("keeps the job identifier when it follows an apply path", () => {
    expect(jobKey("https://careers.example/apply/123/step/1")).not.toBe(
      jobKey("https://careers.example/apply/456/step/1"),
    );
    expect(jobKey("https://careers.example/apply/123/step/1")).toBe(
      jobKey("https://careers.example/apply/123/step/2"),
    );
  });
  it.each([
    ["https://jobs.lever.co/acme/9f", "https://jobs.lever.co/acme/9f/apply"],
    [
      "https://boards.greenhouse.io/acme/jobs/12",
      "https://boards.greenhouse.io/embed/job_app?for=acme&token=12",
    ],
    [
      `${WORKDAY}/Careers/job/Pune/Engineer_R1`,
      `${WORKDAY}/en-US/Careers/job/Pune/Engineer_R1/apply/applyManually`,
    ],
    [
      "https://www.linkedin.com/jobs/view/42/",
      "https://www.linkedin.com/jobs/search/?currentJobId=42&keywords=x",
    ],
  ])("is the same for %s and its application page", (job, form) => {
    expect(jobKey(job)).toBe(jobKey(form));
  });

  it("tells two jobs on one site apart", () => {
    expect(jobKey("https://acme.example/careers?gh_jid=1")).not.toBe(
      jobKey("https://acme.example/careers?gh_jid=2"),
    );
  });
});
