import type { PageScan } from "@slayply/core";

export type JobFacts = { title: string; company: string; location: string; salary: string };

const FIELD_MAX = 120;
const CURRENCY = "(?:[$£€₹]|USD|EUR|GBP|CAD|AUD|INR)";
const AMOUNT = String.raw`${CURRENCY}\s?\d[\d,.]*\s?[kK]?`;
const PERIOD = String.raw`(?:\s?(?:\/|per\s|a\s)\s?(?:yr|year|hour|hr|month|annum))?`;
const RANGE = new RegExp(
  String.raw`${AMOUNT}\s?(?:-|–|—|to)\s?(?:${CURRENCY})?\s?\d[\d,.]*\s?[kK]?${PERIOD}`,
  "i",
);
const SALARY_LINE = /(salary|compensation|pay|base|range)/i;

const clean = (value: unknown): string =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, FIELD_MAX) : "";

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

function findJobPosting(node: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 4) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findJobPosting(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const record = asRecord(node);
  if (!record) return null;
  const type = record["@type"];
  if (type === "JobPosting" || (Array.isArray(type) && type.includes("JobPosting"))) return record;
  return findJobPosting(record["@graph"], depth + 1);
}

export function parseJobPosting(blocks: readonly string[]): Record<string, unknown> | null {
  for (const block of blocks) {
    try {
      const found = findJobPosting(JSON.parse(block));
      if (found) return found;
    } catch {
      // Malformed page data is ignored; the AI still reads the page's text.
    }
  }
  return null;
}

function structuredLocation(posting: Record<string, unknown>): string {
  const place = Array.isArray(posting.jobLocation) ? posting.jobLocation[0] : posting.jobLocation;
  const address = asRecord(asRecord(place)?.address);
  const parts = [address?.addressLocality, address?.addressRegion, address?.addressCountry]
    .map(clean)
    .filter((part) => part !== "");
  if (parts.length > 0) return parts.join(", ");
  return posting.jobLocationType === "TELECOMMUTE" ? "Remote" : "";
}

function structuredSalary(posting: Record<string, unknown>): string {
  const salary = asRecord(posting.baseSalary);
  const value = asRecord(salary?.value);
  if (!salary || !value) return "";
  const min = Number(value.minValue);
  const max = Number(value.maxValue);
  const format = (amount: number) => amount.toLocaleString("en-US");
  const unit = { YEAR: "per year", MONTH: "per month", HOUR: "per hour" }[
    clean(value.unitText).toUpperCase() as "YEAR"
  ];
  const range =
    min > 0 && max > 0 ? `${format(min)} to ${format(max)}` : max > 0 ? format(max) : "";
  return range === "" ? "" : [clean(salary.currency), range, unit].filter(Boolean).join(" ");
}

/** A pay range on a line that talks about pay. A lone amount ("$5 million raised") never counts. */
function salaryFromText(text: string): string {
  for (const line of text.split("\n")) {
    const match = SALARY_LINE.test(line) ? RANGE.exec(line) : null;
    if (match) return clean(match[0]);
  }
  return "";
}

/** "Backend Engineer at Acme" is clear. "Acme - Backend Engineer" is not, so the AI settles it. */
function splitTitle(pageTitle: string): { title: string; company: string } {
  const linkedin = /^(?:\(\d+\) )?([^|]+)\s*\|\s*([^|]+)\s*\|\s*LinkedIn$/i.exec(pageTitle);
  if (linkedin) return { title: clean(linkedin[1]), company: clean(linkedin[2]) };
  const at = /^(?:job application for )?(.{2,100}?)\s+(?:at|@)\s+(.{2,60}?)(?:\s+[|–—-]\s+.*)?$/i;
  const match = at.exec(pageTitle);
  return match ? { title: clean(match[1]), company: clean(match[2]) } : { title: "", company: "" };
}

/** What the page states outright. Anything unclear stays empty and is read by the AI instead. */
export function jobFacts(
  page: Pick<PageScan, "title" | "text" | "jsonLd"> & { location: string },
): JobFacts {
  const posting = parseJobPosting(page.jsonLd);
  const fromTitle = splitTitle(clean(page.title));
  return {
    title: clean(posting?.title) || fromTitle.title,
    company: clean(asRecord(posting?.hiringOrganization)?.name) || fromTitle.company,
    location: (posting ? structuredLocation(posting) : "") || clean(page.location),
    salary: (posting ? structuredSalary(posting) : "") || salaryFromText(page.text),
  };
}
