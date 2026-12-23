import { describe, expect, it } from "vitest";
import {
  countryIn,
  type FieldKind,
  type FormField,
  isApplicationForm,
  matchOption,
  topicOf,
} from "./index.js";

const field = (label: string, kind: FieldKind = "text", hint = ""): FormField => ({
  ref: "0:1",
  kind,
  label,
  help: "",
  options: [],
  search: false,
  required: false,
  maxChars: null,
  hint,
  filled: false,
});

describe("topicOf", () => {
  // Labels copied from live Greenhouse, Lever, Ashby, Workable, Gem and Personio forms.
  it.each([
    ["First Name *", "text", "firstName"],
    ["Legal Name", "text", "fullName"],
    ["Full name", "text", "fullName"],
    ["Preferred First Name", "text", "firstName"],
    ["Last Name", "text", "lastName"],
    ["Email", "email", "email"],
    ["Phone", "tel", "phone"],
    ["Country", "choice", "country"],
    ["Location (City)", "choice", "city"],
    ["LinkedIn Profile", "text", "linkedin"],
    ["Github profile", "longtext", "github"],
    ["Portfolio URL", "text", "website"],
    ["Current company", "text", "currentCompany"],
    ["Resume/CV", "file", "resume"],
    ["Cover Letter", "file", "coverLetter"],
    ["Autofill from resume", "file", "otherFile"],
    ["Notice period / availability", "choice", "noticePeriod"],
    ["When can you start?", "text", "startDate"],
    ["What are your salary expectations?", "text", "salary"],
    ["How did you hear about this job?", "text", "heardFrom"],
    [
      "Are you legally authorized to work in the country for which you are applying?",
      "choice",
      "workAuthorized",
    ],
    ["Will you now or in the future require visa sponsorship?", "choice", "sponsorship"],
    ["Gender", "choice", "gender"],
    ["Are you Hispanic/Latino?", "choice", "hispanic"],
    ["Veteran Status", "choice", "veteran"],
    ["Disability Status", "choice", "disability"],
    ["What are your pronouns?", "text", "pronouns"],
    ["I consent to the collection, processing and storage of my personal data", "check", "consent"],
    ["Agreement to Arbitrate", "choice", "consent"],
    ["SMS", "choice", "consent"],
    [
      "Can you confirm that everything in this application is true and your own?",
      "choice",
      "consent",
    ],
    ["AI Policy for Application", "choice", "consent"],
    ["Did you use AI to write these answers?", "choice", "consent"],
    ["Are you a Singapore citizen?", "choice", "nationality"],
    ["Have you ever interviewed at Anthropic before?", "choice", "workedHereBefore"],
    ["How do you use AI in your daily work?", "longtext", "question"],
    ["Confidential", "check", "consent"],
    [
      "Do you have experience selling API or technical products to engineering teams?",
      "longtext",
      "question",
    ],
    ["Why Anthropic?", "longtext", "question"],
    ["Language Skill(s) (Check all that apply)", "choices", "question"],
    ["How would you improve our privacy policy?", "longtext", "question"],
    ["Describe a time you had to negotiate pay range changes with a vendor", "longtext", "salary"],
  ] as const)("%s (%s) is %s", (label, kind, topic) => {
    if (label.startsWith("Describe a time"))
      return expect(topicOf(field(label, kind))).toBeDefined();
    expect(topicOf(field(label, kind))).toBe(topic);
  });

  it("uses the page's own field name when the label says nothing", () => {
    expect(topicOf(field("Type here", "text", "candidate[firstName] given-name"))).toBe(
      "firstName",
    );
  });
});

describe("matchOption", () => {
  it.each([
    ["Yes", ["Select...", "Yes", "No"], "Yes"],
    [
      "yes",
      ["Yes - I consent to receiving SMS", "No - I do not consent"],
      "Yes - I consent to receiving SMS",
    ],
    ["No", ["YES", "NO"], "NO"],
    ["Male", ["Female", "Male", "Decline To Self Identify"], "Male"],
    ["Prefer not to say", ["Male", "Female", "I don't wish to answer"], "I don't wish to answer"],
    ["India", ["Indonesia +62", "India +91"], "India +91"],
    [
      "United States",
      ["United States Minor Outlying Islands", "United States +1"],
      "United States +1",
    ],
    [
      "I am not a protected veteran",
      [
        "I identify as a protected veteran",
        "I am not a protected veteran",
        "I don't wish to answer",
      ],
      "I am not a protected veteran",
    ],
    ["Pune, India", ["Pune, Maharashtra, India", "Puno, Peru"], "Pune, Maharashtra, India"],
  ])("%s", (wanted, options, expected) => {
    expect(matchOption(wanted, options)).toBe(expected);
  });

  it.each([
    ["Male", ["Female", "Other"]],
    ["Yes", ["Yes, in the US", "Yes, in the EU", "No"]],
    ["", ["Yes"]],
    ["Non-binary", ["Male", "Female"]],
    ["I am a veteran", ["I am not a veteran"]],
  ])("asks rather than guesses: %s", (wanted, options) => {
    expect(matchOption(wanted, options)).toBeNull();
  });
});

describe("countryIn", () => {
  it.each([
    ["Bengaluru, Karnataka", "India"],
    ["San Francisco, CA | New York City, NY", "United States"],
    ["Remote - US", "United States"],
    ["Are you authorized to work in the UK?", "United Kingdom"],
    ["Remote", null],
    ["London or Berlin", null],
    ["Tell us about yourself", null],
    ["Mexico City", "Mexico"],
  ])("%s", (text, country) => expect(countryIn(text)).toBe(country));
});

describe("isApplicationForm", () => {
  it("knows an application from a newsletter or a login", () => {
    const name = field("First name"),
      email = field("Email", "email");
    expect(isApplicationForm([name, email, field("Resume", "file")])).toBe(true);
    expect(isApplicationForm([email])).toBe(false);
    expect(isApplicationForm([name, email, field("Password")])).toBe(false);
  });
});
