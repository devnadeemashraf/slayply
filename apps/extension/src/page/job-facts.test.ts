import { describe, expect, it } from "vitest";
import { jobFacts } from "./job-facts.js";

const page = (extra: Partial<Parameters<typeof jobFacts>[0]> = {}) => ({
  title: "",
  text: "",
  jsonLd: [],
  location: "",
  ...extra,
});
const posting = JSON.stringify({
  "@graph": [
    { "@type": "Organization", name: "Someone else" },
    {
      "@type": "JobPosting",
      title: "Senior Platform Engineer",
      hiringOrganization: { name: "Acme Robotics" },
      jobLocation: [{ address: { addressLocality: "Berlin", addressCountry: "DE" } }],
      baseSalary: {
        currency: "EUR",
        value: { minValue: 85000, maxValue: 110000, unitText: "YEAR" },
      },
    },
  ],
});

describe("jobFacts", () => {
  it("prefers the page's structured data", () => {
    expect(jobFacts(page({ title: "Careers at Other", jsonLd: ["{broken", posting] }))).toEqual({
      title: "Senior Platform Engineer",
      company: "Acme Robotics",
      location: "Berlin, DE",
      salary: "EUR 85,000 to 110,000 per year",
    });
  });

  it.each([
    ["Job Application for Account Executive at Anthropic", "Account Executive", "Anthropic"],
    ["Paid Growth Lead, International @ Ramp", "Paid Growth Lead, International", "Ramp"],
    ["Staff Data Engineer at Northwind | Careers", "Staff Data Engineer", "Northwind"],
  ])("splits the title %s", (title, role, company) => {
    expect(jobFacts(page({ title }))).toMatchObject({ title: role, company });
  });

  it("leaves an unclear title empty instead of guessing which half is the company", () => {
    expect(jobFacts(page({ title: "Palantir - Business Partner" }))).toMatchObject({
      title: "",
      company: "",
    });
  });

  it("takes a salary range only from a line about pay", () => {
    expect(jobFacts(page({ text: "Base salary: €90,000 – €115,000 per year" })).salary).toBe(
      "€90,000 – €115,000 per year",
    );
    expect(jobFacts(page({ text: "We raised $5 million to $9 million" })).salary).toBe("");
  });
});
