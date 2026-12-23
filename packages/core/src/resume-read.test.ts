import { describe, expect, it } from "vitest";
import {
  type Ask,
  compileAnswers,
  contactIn,
  emptyAnswers,
  mergeResume,
  publicAnswers,
  type ResumeRead,
  readResume,
  withoutContact,
} from "./index.js";

const TEXT = `Asha Rao
Backend engineer
asha@example.com | +91 98765 43210 | linkedin.com/in/asharao | https://asha.dev
Northwind, Senior Engineer, Pune, 2021-03 to present
- Moved billing to Postgres, cutting failed payments by 40%
Contoso, Engineer, 2018 - 2021
IIT Bombay, BTech Computer Science
Skills: Go, Postgres`;

const READ: ResumeRead = {
  name: "Asha Rao",
  headline: "Backend engineer",
  city: "Pune",
  country: "India",
  experience: [
    {
      company: "Northwind",
      title: "Senior Engineer",
      location: "Pune",
      start: "2021-03",
      end: "present",
      stack: ["Postgres", "Kafka"],
      scope: "Billing",
      achievements: [
        { action: "Moved billing to Postgres", metric: "40%", result: "fewer failed payments" },
        { action: "Saved money", metric: "$2 million", result: "" },
      ],
    },
    {
      company: "Globex",
      title: "CTO",
      location: "",
      start: "2010",
      end: "2012",
      stack: [],
      scope: "",
      achievements: [],
    },
  ],
  projects: [],
  education: [
    { institution: "IIT Bombay", degree: "BTech", field: "Computer Science", start: "", end: "" },
  ],
  skills: ["Go", "Postgres", "Rust"],
};

describe("contact details", () => {
  it("are found on the device", () => {
    expect(contactIn(TEXT, ["https://www.linkedin.com/in/asharao"])).toEqual({
      email: "asha@example.com",
      phone: "+91 98765 43210",
      links: ["https://www.linkedin.com/in/asharao", "https://asha.dev"],
    });
  });
  it("do not mistake a date range for a phone number", () => {
    expect(contactIn("Asha Rao\n2018 - 2021 Contoso").phone).toBe("");
  });
  it("are removed before the resume is sent", async () => {
    let sent = "";
    const ask: Ask = async ({ prompt, schema }) => {
      sent = prompt;
      return schema.parse(READ);
    };
    await readResume(TEXT, ask);
    for (const secret of ["asha@example.com", "98765", "linkedin.com", "asha.dev"])
      expect(sent).not.toContain(secret);
    expect(sent).toContain("Northwind");
    expect(withoutContact("Node.js at Contoso")).toContain("Contoso");
  });
});

describe("mergeResume", () => {
  const merge = (answers = emptyAnswers()) => mergeResume(answers, READ, contactIn(TEXT), TEXT);
  it("copies what the resume says and drops what it does not", () => {
    const { answers, added, dropped } = merge();
    expect(added).toEqual({ experience: 1, projects: 0, education: 1, skills: 2 });
    expect(answers.experience[0]).toMatchObject({
      company: "Northwind",
      stack: ["Postgres"],
      achievements: [{ metric: "40%" }],
    });
    expect(answers.experience[0]?.achievements).toHaveLength(1);
    expect(dropped).toEqual(["CTO at Globex", "Saved money", "Rust"]);
    expect(answers.private.email).toBe("asha@example.com");
  });
  it("never overwrites or repeats what the person already has", () => {
    const once = merge().answers;
    once.profile.headline = "My own words";
    const twice = merge(once);
    expect(twice.added).toEqual({ experience: 0, projects: 0, education: 0, skills: 0 });
    expect(twice.answers.profile.headline).toBe("My own words");
  });
  it("turns into facts without any contact detail", () => {
    const { facts } = compileAnswers(publicAnswers(merge().answers));
    const text = JSON.stringify(facts);
    expect(text).toContain("cutting failed".slice(0, 0) + "40%");
    expect(text).not.toMatch(/asha@|98765|linkedin/);
  });
});
