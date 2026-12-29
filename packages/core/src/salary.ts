import type { ContextAnswers } from "./context-answers.js";
import { countryIn } from "./countries.js";
import type { FormField } from "./form.js";
import type { JobRecord } from "./job-record.js";
import { plain } from "./text.js";

type Job = Pick<JobRecord, "title" | "location" | "salary" | "company">;
type Band = { low: number; high: number };
type Evidence = Band & { source: string; url?: string };

const HISTORY = /\b(current|previous|last|past|earning|earn now|history|earned)\b/i;
const MONTH = /\b(month|monthly|mo)\b/i;
const YEAR = /\b(annual|annually|year|yearly|annum|yr)\b/i;
const OTHER =
  /\b(hour|hourly|hr|day|daily|week|weekly|fortnight|net|take.home|after.tax|equity|bonus|ote|total compensation|ctc)\b/i;
const CODES =
  /\b(GBP|USD|EUR|INR|CAD|AUD|NZD|AED|SAR|SGD|CHF|JPY|PLN|SEK|QAR|ZAR|PKR|BDT|PHP|HKD|CNY|BRL)\b/gi;

function currencies(text: string) {
  const found = new Set((text.match(CODES) ?? []).map((code) => code.toUpperCase()));
  if (/£|\bpounds?\b/i.test(text)) found.add("GBP");
  if (/€|\beuros?\b/i.test(text)) found.add("EUR");
  if (/₹|\brupees?\b/i.test(text)) found.add("INR");
  return [...found];
}

/** A saved answer scoped to a country cannot establish a period or a personal minimum. */
export function requiresSalaryReview(field: FormField): boolean {
  const text = field.label + " " + field.help;
  return (
    field.kind === "number" ||
    HISTORY.test(text) ||
    MONTH.test(text) ||
    YEAR.test(text) ||
    OTHER.test(text) ||
    currencies(text).length > 0 ||
    /[$¥]|\b(minimum|min|lowest|least|accept|floor|willing)\b/i.test(text)
  );
}

// National Careers Service job profiles, checked 29 Dec 2026. Each slug is also the
// citation shown beside the estimate. These are starter and experienced salaries.
const GUIDES: [RegExp, string, number, number][] = [
  [
    /\b(software|back ?end|front ?end|full ?stack|mobile) (engineer|developer)\b/,
    "software-developer",
    30000,
    75000,
  ],
  [/\bweb developer\b/, "web-developer", 27000, 60000],
  [/\bdata analyst\b/, "data-analyst-statistician", 28000, 65000],
  [/\bdata scientist\b/, "data-scientist", 32000, 83000],
  [/\bit project manager\b/, "it-project-manager", 37000, 70000],
  [/\bbusiness analyst\b/, "business-analyst", 23000, 55000],
  [/\bmarketing executive\b/, "marketing-executive", 23000, 50000],
  [/\bgraphic designer\b/, "graphic-designer", 25000, 40000],
  [/\bit support technician\b/, "it-support-technician", 24000, 36000],
];

const guideFor = (title: string) => GUIDES.find(([pattern]) => pattern.test(plain(title)));
const role = (title: string) =>
  plain(title)
    .replace(/\b(senior|junior|lead|staff|sr|jr|principal)\b/g, "")
    .trim();

/** Count each full calendar month only once, even with concurrent jobs. */
function relatedMonths(title: string, answers: ContextAnswers | null, now: number) {
  const guide = guideFor(title);
  const date = new Date(now);
  const current = date.getUTCFullYear() * 12 + date.getUTCMonth();
  const month = (s: string) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5) || 1) - 1;
  const months = new Set<number>();
  for (const { title: past, start, end } of answers?.experience ?? []) {
    if (!past || !start || !end || !role(title)) continue;
    if (guide ? guideFor(past) !== guide : role(past) !== role(title)) continue;
    const until = end === "present" ? current : Math.min(month(end), current);
    const first = month(start);
    if (first < current - 12 * 80) continue;
    for (let m = first; m < until; m++) months.add(m);
  }
  return months.size;
}

// Parse only ranges with a stated currency and period. No exchange rates, hourly
// assumptions or guesses about what a bare dollar sign means.
const RANGE =
  /^([A-Z]{3}|[£€₹])\s*([\d,]+)(k?)\s*(?:to|[-–—])\s*(?:\1)?\s*([\d,]+)\3\s*(?:per\s+|a\s+|\/\s*)?(year|yr|annum|annually|month|monthly)$/i;
function annualBand(text: string, currency: string): Band | null {
  const match = RANGE.exec(text.trim());
  if (!match || currencies(text).join() !== currency) return null;
  const multiplier = (match[3] ? 1000 : 1) * (MONTH.test(match[5] ?? "") ? 12 : 1);
  const amount = (s: string) =>
    /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s) ? Number(s.replaceAll(",", "")) * multiplier : 0;
  const low = amount(match[2] ?? "");
  const high = amount(match[4] ?? "");
  return low > 0 && high >= low && high <= 1_000_000_000 ? { low, high } : null;
}

function median(values: number[]) {
  values.sort((a, b) => a - b);
  const i = Math.floor(values.length / 2);
  return ((values[i] ?? 0) + (values[values.length % 2 ? i : i - 1] ?? 0)) / 2;
}

function evidence(
  job: Job,
  currency: string,
  history: readonly (Job & { savedAt: string })[],
  now: number,
): Evidence | null {
  const posted = annualBand(job.salary ?? "", currency);
  if (posted) return { ...posted, source: "This job's posted range" };
  const country = countryIn(job.location);
  const matches: Band[] = [];
  for (const other of history) {
    const age = now - Date.parse(other.savedAt);
    if (
      !(age >= 0 && age <= 180 * 86400000) ||
      !country ||
      country !== countryIn(other.location) ||
      !job.title ||
      plain(job.title) !== plain(other.title) ||
      plain(job.company) === plain(other.company)
    )
      continue;
    const band = annualBand(other.salary ?? "", currency);
    if (band) matches.push(band);
  }
  if (matches.length >= 3)
    return {
      low: median(matches.map((b) => b.low)),
      high: median(matches.map((b) => b.high)),
      source: `Median range from ${matches.length} saved jobs with this title and country in the last 180 days`,
    };
  const guide = guideFor(job.title);
  if (
    !guide ||
    currency !== "GBP" ||
    (country && country !== "United Kingdom") ||
    now >= Date.UTC(2027, 11, 30)
  )
    return null;
  const [, slug, low, high] = guide;
  return {
    low,
    high,
    source: "National Careers Service, England · " + slug.replaceAll("-", " ") + " · Dec 2026",
    url: "https://nationalcareers.service.gov.uk/job-profiles/" + slug,
  };
}

/** A review-only starting point, calculated locally without current or past pay. */
export function salaryAdvice(
  field: FormField,
  job: Job,
  answers: ContextAnswers | null,
  history: readonly (Job & { savedAt: string })[],
  now: number,
) {
  const text = field.label + " " + field.help;
  if (
    !["text", "longtext", "number"].includes(field.kind) ||
    field.filled ||
    HISTORY.test(text) ||
    OTHER.test(text) ||
    (MONTH.test(text) && YEAR.test(text))
  )
    return null;
  const requested = currencies(text);
  const posted = currencies(job.salary ?? "");
  const currency =
    requested[0] ?? posted[0] ?? (countryIn(job.location) === "United Kingdom" ? "GBP" : undefined);
  if (
    !currency ||
    requested.length > 1 ||
    (!requested.length && posted.length > 1) ||
    (text.includes("$") &&
      !["USD", "AUD", "CAD", "NZD", "HKD", "SGD"].includes(requested[0] ?? "")) ||
    (text.includes("¥") && !["JPY", "CNY"].includes(requested[0] ?? ""))
  )
    return null;
  const period = MONTH.test(text) ? "month" : "year";
  const divisor = period === "month" ? 12 : 1;
  const band = evidence(job, currency, history, now);
  const target = answers?.targets;
  const floor =
    target?.salaryCurrency?.trim().toUpperCase() === currency &&
    target.salaryPeriod &&
    target.salaryMin &&
    (!target.salaryMax || target.salaryMax >= target.salaryMin)
      ? target.salaryMin * (target.salaryPeriod === "month" ? 12 : 1)
      : 0;
  if (!band && !floor) return null;
  const months = relatedMonths(job.title, answers, now);
  // Each full year moves ten percent of the way through the band, up to its midpoint.
  const estimate = band
    ? band.low + ((band.high - band.low) * Math.min(5, Math.floor(months / 12))) / 10
    : 0;
  const amount = Math.ceil(Math.max(floor, estimate) / divisor);
  if (
    !amount ||
    amount > 1_000_000_000 ||
    (field.maxChars !== null && String(amount).length > field.maxChars)
  )
    return null;
  return {
    amount,
    currency,
    period,
    months,
    low: band?.low,
    high: band?.high,
    source: band?.source ?? "Your profile minimum",
    url: band?.url,
    floor,
    aboveBand: !!band && floor > band.high,
  };
}
