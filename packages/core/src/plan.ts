import { matchOption } from "./choose.js";
import { type ContextAnswers, OPTION_LABELS } from "./context-answers.js";
import { countryIn } from "./countries.js";
import type { FactSheet } from "./facts.js";
import type { FillValue, FormField } from "./form.js";
import { requiresSalaryReview } from "./salary.js";
import { type SavedAnswer, savedKey } from "./saved-answers.js";
import {
  type IdentityTopic,
  isDialCode,
  isIdentity,
  isRepeated,
  isSensitive,
  type RepeatedTopic,
  type Topic,
  topicOf,
} from "./topics.js";

/** Everything Slayply knows about the person filling the form. */
export type Person = {
  sheet: FactSheet;
  answers: ContextAnswers | null;
  saved: readonly SavedAnswer[];
  hasResumeFile: boolean;
};

export type Place = { country: string | null; company: string };

/** What happens to one field, decided without the AI. */
export type Step = { field: FormField; topic: Topic } & (
  | { action: "fill"; value: FillValue; from: "profile" | "saved" }
  /** Only the person can answer. `key` is where the answer will be remembered, if it can be. */
  | { action: "ask"; key: string | null; why: string }
  | { action: "write" }
  /** The true answer depends on the job's country, which is not known yet. */
  | { action: "wait" }
  | { action: "skip"; why: string }
);

const present = (value: string | undefined): string | null => value?.trim() || null;

function link(answers: ContextAnswers, pattern: RegExp): string | null {
  return answers.private.links?.find((url) => pattern.test(url)) ?? null;
}

function identityValue(topic: IdentityTopic, answers: ContextAnswers): string | null {
  const { profile, private: contact, experience, education } = answers;
  const names = (profile.name ?? "").trim().split(/\s+/).filter(Boolean);
  const job = experience.find((entry) => entry.end === "present") ?? experience[0];
  const study = education[0];
  switch (topic) {
    case "fullName":
      return present(profile.name);
    case "firstName":
      return names[0] ?? null;
    case "lastName":
      return names.length > 1 ? (names.at(-1) ?? null) : null;
    case "middleName":
      return names.length > 2 ? names.slice(1, -1).join(" ") : null;
    case "email":
      return present(contact.email);
    case "phone":
      return present(contact.phone);
    case "linkedin":
      return link(answers, /linkedin\.com/i);
    case "github":
      return link(answers, /github\.com/i);
    case "website":
      return (
        contact.links?.find((url) => !/linkedin\.com|github\.com|twitter\.com|x\.com/i.test(url)) ??
        null
      );
    case "city":
      return [profile.city, profile.country].filter(Boolean).join(", ") || null;
    case "country":
      return present(profile.country);
    case "address":
      return present(contact.address);
    case "postalCode":
      return null;
    case "currentCompany":
      return present(job?.company);
    case "currentTitle":
      return present(job?.title);
    case "school":
      return present(study?.institution);
    case "degree":
      return present(study?.degree);
    case "fieldOfStudy":
      return present(study?.field);
  }
}

const CURRENCY: Record<string, string> = {
  "United States": "USD",
  "United Kingdom": "GBP",
  India: "INR",
  Canada: "CAD",
  Australia: "AUD",
  Singapore: "SGD",
  "United Arab Emirates": "AED",
  "Saudi Arabia": "SAR",
  Qatar: "QAR",
  Switzerland: "CHF",
  Japan: "JPY",
  Poland: "PLN",
  Sweden: "SEK",
  Germany: "EUR",
  France: "EUR",
  Netherlands: "EUR",
  Ireland: "EUR",
  Spain: "EUR",
  Portugal: "EUR",
  Italy: "EUR",
};

function salaryValue(field: FormField, answers: ContextAnswers, place: Place): string | null {
  const { salaryMin, salaryMax, salaryCurrency, salaryPeriod } = answers.targets;
  const currency = salaryCurrency?.trim().toUpperCase();
  const local = place.country === null ? undefined : CURRENCY[place.country];
  // An amount in another currency would be badly wrong, so the person is asked instead.
  const comparable = currency !== undefined && (local === undefined || local === currency);
  if (field.kind === "number") return comparable && salaryMin ? String(salaryMin) : null;
  const canned = present(answers.canned.salary);
  if (canned) return canned;
  if (!comparable || (!salaryMin && !salaryMax)) return null;
  const amount = [salaryMin, salaryMax]
    .filter((value) => value !== undefined)
    .map((value) => value.toLocaleString("en-US"))
    .join(" to ");
  return `${currency} ${amount}${salaryPeriod ? ` per ${OPTION_LABELS.salaryPeriod[salaryPeriod]}` : ""}`;
}

function repeatedValue(
  topic: RepeatedTopic,
  field: FormField,
  answers: ContextAnswers,
  place: Place,
): string | null {
  const { profile, canned } = answers;
  switch (topic) {
    case "noticePeriod":
      return present(canned.noticePeriod) ?? present(profile.noticePeriod);
    case "startDate":
      return present(canned.startDate);
    case "salary":
      return salaryValue(field, answers, place);
    case "relocation":
      if (field.kind !== "choice" && present(canned.relocation)) return present(canned.relocation);
      return profile.relocation ? OPTION_LABELS.relocation[profile.relocation] : null;
    case "heardFrom":
    case "workedHereBefore":
      return null;
  }
}

/** Turns known text into something this field accepts, or `null` when it does not fit. */
export function valueFor(field: FormField, texts: readonly string[]): FillValue | null {
  const text = texts[0]?.trim() ?? "";
  if (text === "") return null;
  if (field.kind === "file") return null;
  if (field.kind === "check") return { type: "check", on: /^(yes|true|on)$/i.test(text) };
  if (field.kind === "choice" || field.kind === "choices") {
    // Nothing to compare with yet: the page shows its options only while typing.
    if (field.search && field.options.length === 0) return { type: "choose", options: [text] };
    const picked = texts.map((wanted) => matchOption(wanted, field.options));
    if (picked.some((option) => option === null)) return null;
    const options = picked as string[];
    return { type: "choose", options: field.kind === "choice" ? options.slice(0, 1) : options };
  }
  if (field.kind === "number") {
    const digits = text.replace(/[^\d.]/g, "");
    return digits === "" ? null : { type: "text", text: digits };
  }
  if (field.kind === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  if (field.maxChars !== null && text.length > field.maxChars) return null;
  return { type: "text", text };
}

const WHY: Partial<Record<Topic, string>> = {
  consent: "You're the one agreeing, so read it first.",
  workAuthorized: "Depends on the country, so this one's yours.",
  sponsorship: "Depends on the country, so this one's yours.",
  otherFile: "Add this file on the page.",
  coverLetter: "Add this file on the page.",
  resume: "Add your resume as a PDF in Profile, or attach it on the page.",
};

/**
 * Decides every field that does not need writing. Personal and legal questions are filled only
 * from an answer the person saved, and are never passed on to the AI.
 */
export function planField(
  field: FormField,
  person: Person,
  place: Place,
  countryIsFinal: boolean,
): Step {
  const topic = topicOf(field);
  const base = { field, topic };
  if (field.filled) return { ...base, action: "skip", why: "Already filled in." };

  if (topic === "phone" && isDialCode(field)) {
    const phone = person.answers?.private.phone?.replace(/[\s().-]/g, "").replace(/^00/, "+");
    const matches = field.options.filter((option) => {
      const code = /\+\d{1,4}\b/.exec(option)?.[0];
      return code && phone?.startsWith(code);
    });
    if (matches.length === 1)
      return {
        ...base,
        action: "fill",
        value: { type: "choose", options: matches },
        from: "profile",
      };
    return {
      ...base,
      action: "ask",
      key: null,
      why: "Choose the calling code for your phone number.",
    };
  }
  if (field.kind === "file") {
    if (topic === "resume" && person.hasResumeFile) {
      return { ...base, action: "fill", value: { type: "file" }, from: "profile" };
    }
    return field.required || topic === "resume"
      ? { ...base, action: "ask", key: null, why: WHY[topic] ?? "Add this file on the page." }
      : { ...base, action: "skip", why: "Optional file." };
  }
  if (topic === "question" || topic === "coverLetter") {
    // A question someone already answered by hand, word for word, is not written again.
    const key = savedKey("question", field, place);
    const saved = person.saved.find((entry) => entry.key === key);
    const value = saved ? valueFor(field, saved.values) : null;
    return value ? { ...base, action: "fill", value, from: "saved" } : { ...base, action: "write" };
  }

  if (topic === "salary" && requiresSalaryReview(field)) {
    return { ...base, action: "ask", key: null, why: "Review the amount before filling it in." };
  }
  const perCountry = topic === "workAuthorized" || topic === "sponsorship" || topic === "salary";
  const named = countryIn(field.label);
  if (perCountry && named === null && place.country === null && !countryIsFinal) {
    return { ...base, action: "wait" };
  }
  const where: Place = { ...place, country: named ?? place.country };

  const key = savedKey(topic, field, where);
  const saved = key === null ? undefined : person.saved.find((entry) => entry.key === key);
  const fromSaved = saved ? valueFor(field, saved.values) : null;
  if (fromSaved) return { ...base, action: "fill", value: fromSaved, from: "saved" };

  if ((topic === "workAuthorized" || topic === "sponsorship") && field.kind === "longtext") {
    const value = valueFor(field, [person.answers?.canned.visa ?? ""]);
    if (value) return { ...base, action: "fill", value, from: "profile" };
  }
  if (!isSensitive(topic) && person.answers) {
    const known = isIdentity(topic)
      ? identityValue(topic, person.answers)
      : isRepeated(topic)
        ? repeatedValue(topic, field, person.answers, where)
        : null;
    const value = known === null ? null : valueFor(field, [known]);
    if (value) return { ...base, action: "fill", value, from: "profile" };
  }
  if (!field.required && !isSensitive(topic) && !isRepeated(topic)) {
    return { ...base, action: "skip", why: "Optional, and not in your profile." };
  }
  return {
    ...base,
    action: "ask",
    key,
    why:
      WHY[topic] ??
      (isSensitive(topic) ? "Personal, so this one's yours." : "Not in your profile yet."),
  };
}
