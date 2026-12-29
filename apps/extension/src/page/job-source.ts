import { readText, rootsOf } from "./dom.js";
import { parseJobPosting } from "./job-facts.js";

/** The job as its site publishes it, for application pages that do not show the description. */
export type RemoteJob = { text: string; jsonLd: string[]; title: string; location: string };
export type JobSource = {
  url: string;
  /** A public API on another host is asked without cookies. */
  credentials: "omit" | "same-origin";
  read: (response: Response) => Promise<RemoteJob>;
};

const MAX_TEXT = 60_000;

const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
const string = (value: unknown): string => (typeof value === "string" ? value : "");
const joined = (...parts: unknown[]): string => parts.map(string).filter(Boolean).join(", ");

const parse = (html: string): Document => new DOMParser().parseFromString(html, "text/html");

function htmlText(html: string): string {
  const doc = parse(html);
  for (const node of doc.querySelectorAll("script,style,template,noscript,form,[contenteditable]"))
    node.remove();
  for (const br of doc.querySelectorAll("br, p, li, h1, h2, h3, h4, div")) br.append("\n");
  return (doc.body.textContent ?? "")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

async function readPage(response: Response): Promise<RemoteJob> {
  const doc = parse(await response.text());
  return {
    text: htmlText(doc.body.innerHTML).slice(0, MAX_TEXT),
    jsonLd: structuredData(doc),
    title: doc.title,
    location: "",
  };
}

async function readGreenhouse(response: Response): Promise<RemoteJob> {
  const job = record(await response.json());
  // Greenhouse sends its HTML escaped, so it is decoded once before it is read.
  const html = parse(string(job.content)).documentElement.textContent ?? "";
  return {
    text: htmlText(html),
    jsonLd: [],
    title: string(job.title),
    location: string(record(job.location).name),
  };
}

async function readWorkable(response: Response): Promise<RemoteJob> {
  const job = record(await response.json());
  const place = record(job.location);
  return {
    text: htmlText(
      [job.description, job.requirements, job.benefits].map((part) => string(part)).join("\n\n"),
    ),
    jsonLd: [],
    title: string(job.title),
    location: joined(place.city, place.country),
  };
}

async function readWorkday(response: Response): Promise<RemoteJob> {
  const body = record(await response.json());
  const job = record(body.jobPostingInfo);
  const company = string(record(body.hiringOrganization).name);
  return {
    text: [company && `Company: ${company}`, htmlText(string(job.jobDescription))]
      .filter(Boolean)
      .join("\n\n"),
    jsonLd: [],
    title: string(job.title),
    location: string(job.location),
  };
}

async function readSmartRecruiters(response: Response): Promise<RemoteJob> {
  const job = record(await response.json());
  const sections = record(record(job.jobAd).sections);
  const text = ["companyDescription", "jobDescription", "qualifications", "additionalInformation"]
    .map((name) => record(sections[name]))
    .map((section) => `${string(section.title)}\n${htmlText(string(section.text))}`)
    .join("\n\n");
  const company = string(record(job.company).name);
  return {
    text: company ? `Company: ${company}\n\n${text}` : text,
    jsonLd: [],
    title: string(job.name),
    location: string(record(job.location).fullLocation),
  };
}

/** A Greenhouse job named by an embedded form or a company's own career page. */
function greenhouseJob(url: URL): { board: string; id: string } | null {
  if (!/(^|\.)greenhouse\.io$/.test(url.hostname)) return null;
  const path = /^\/(?:embed\/)?([^/]+)\/jobs\/(\d+)/.exec(url.pathname);
  if (path?.[1] && path[2]) return { board: path[1], id: path[2] };
  const board = url.searchParams.get("for");
  const id = url.searchParams.get("token") ?? url.searchParams.get("gh_jid");
  return board && id && /^\d+$/.test(id) ? { board, id } : null;
}

/** `/en-US/Careers/job/Pune/Engineer_R1/apply` on `acme.wd5.myworkdayjobs.com`. */
function workdayJob(url: URL): { tenant: string; site: string; path: string } | null {
  if (!url.hostname.endsWith(".myworkdayjobs.com")) return null;
  const match = /^\/(?:[a-z]{2}-[A-Z]{2}\/)?([^/]+)\/job\/(.+?)(?:\/apply(?:\/.*)?)?\/?$/.exec(
    url.pathname,
  );
  const tenant = url.hostname.split(".")[0];
  return match?.[1] && match[2] && tenant ? { tenant, site: match[1], path: match[2] } : null;
}

function linkedinId(url: URL): string | null {
  if (!/(^|\.)linkedin\.com$/.test(url.hostname)) return null;
  const id =
    /^\/jobs\/view\/(?:[^/]+-)?(\d+)(?:\/|$)/.exec(url.pathname)?.[1] ??
    url.searchParams.get("currentJobId");
  return id && /^\d+$/.test(id) ? id : null;
}

/** Only a posting section is job context. A dialog, feed or sign-in response never is. */
function linkedinText(doc: Document, jsonLd: string[]): string {
  const description = string(parseJobPosting(jsonLd)?.description);
  if (description) return htmlText(description).slice(0, MAX_TEXT);
  for (const root of rootsOf(doc)) {
    const box = root.querySelector(
      "#job-details, .jobs-description__content, .jobs-description, .show-more-less-html__markup",
    );
    if (box && !box.closest('form,[role="dialog"]'))
      return readText(box, (el) => el.matches('form,[role="dialog"]')).slice(0, MAX_TEXT);
    const heading = [...root.querySelectorAll('h1,h2,h3,h4,[role="heading"]')].find(
      (el) =>
        /^about the job$/i.test(el.textContent?.trim() ?? "") &&
        !el.closest('form,[role="dialog"]'),
    );
    if (!heading) continue;
    const parts: string[] = [];
    let sibling = heading.nextElementSibling ?? heading.parentElement?.nextElementSibling;
    while (
      sibling &&
      !sibling.matches('h1,h2,h3,[role="heading"],section,aside,form,[role="dialog"]')
    ) {
      parts.push(readText(sibling, (el) => el.matches('form,[role="dialog"],aside,nav')));
      sibling = sibling.nextElementSibling;
    }
    if (parts.length) return parts.join("\n").slice(0, MAX_TEXT);
  }
  return "";
}

async function readLinkedIn(response: Response): Promise<RemoteJob> {
  const doc = parse(await response.text());
  const jsonLd = structuredData(doc);
  return { text: linkedinText(doc, jsonLd), title: doc.title, location: "", jsonLd };
}

export function jobSourceFor(href: string): JobSource | null {
  const url = new URL(href);
  const { hostname, origin, pathname } = url;
  const id = linkedinId(url);
  if (
    id &&
    url.protocol === "https:" &&
    pathname.startsWith("/jobs/") &&
    pathname !== "/jobs/view/" + id + "/"
  ) {
    return {
      url: origin + "/jobs/view/" + id + "/",
      credentials: "same-origin",
      read: readLinkedIn,
    };
  }
  if (/^jobs\.(eu\.)?lever\.co$/.test(hostname) && /\/apply\/?$/.test(pathname)) {
    return {
      url: origin + pathname.replace(/\/apply\/?$/, ""),
      credentials: "same-origin",
      read: readPage,
    };
  }
  if (hostname === "jobs.ashbyhq.com" && /\/application\/?$/.test(pathname)) {
    return {
      url: origin + pathname.replace(/\/application\/?$/, ""),
      credentials: "same-origin",
      read: readPage,
    };
  }
  const workable = /^\/([^/]+)\/j\/([A-Z0-9]+)/i.exec(pathname);
  if (hostname === "apply.workable.com" && workable) {
    return {
      url: `${origin}/api/v2/accounts/${workable[1]}/jobs/${workable[2]}`,
      credentials: "same-origin",
      read: readWorkable,
    };
  }
  const greenhouse = greenhouseJob(url);
  if (greenhouse) {
    const board = encodeURIComponent(greenhouse.board);
    return {
      url: `https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${greenhouse.id}`,
      credentials: "omit",
      read: readGreenhouse,
    };
  }
  const workday = workdayJob(url);
  if (workday) {
    return {
      url: `${origin}/wday/cxs/${workday.tenant}/${workday.site}/job/${workday.path}`,
      credentials: "same-origin",
      read: readWorkday,
    };
  }
  const smart = /^\/oneclick-ui\/company\/([^/]+)\/publication\/([\w-]+)/.exec(pathname);
  if (hostname === "jobs.smartrecruiters.com" && smart) {
    return {
      url: `https://api.smartrecruiters.com/v1/companies/${smart[1]}/postings/${smart[2]}`,
      credentials: "omit",
      read: readSmartRecruiters,
    };
  }
  return null;
}

/** The same job keeps the same key on its description page and its application page. */
export function jobKey(href: string): string {
  const url = new URL(href);
  const greenhouse = greenhouseJob(url);
  if (greenhouse) return `greenhouse/${greenhouse.board}/${greenhouse.id}`;
  const workday = workdayJob(url);
  if (workday) return `workday/${workday.tenant}/${workday.site}/${workday.path}`;
  if (/(^|\.)linkedin\.com$/.test(url.hostname)) {
    const job = linkedinId(url);
    if (job) return `linkedin/${job}`;
  }
  const path = url.pathname
    .replace(/\/(?:step|page)[/-]\d+\/?$/i, "")
    .replace(/\/(apply|application|applyManually|autofillWithResume)\/?$/, "")
    .replace(/\/$/, "");
  const id = ["gh_jid", "jobId", "job_id", "jid", "id", "requisitionId", "postingId", "vacancyId"]
    .map((name) => url.searchParams.get(name))
    .find(Boolean);
  return `${url.hostname}${path}${id ? `?${id}` : ""}`;
}

/** Reads the job description from where the site publishes it. `null` when it cannot be read. */
export async function readRemoteJob(source: JobSource): Promise<RemoteJob | null> {
  try {
    const response = await fetch(source.url, {
      credentials: source.credentials,
      ...(source.read === readLinkedIn
        ? { redirect: "error" as const, referrerPolicy: "no-referrer" as const }
        : {}),
      headers:
        source.read === readPage || source.read === readLinkedIn
          ? {}
          : { accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const job = await source.read(response);
    return source.read === readLinkedIn && !job.text.trim() ? null : job;
  } catch {
    // The page still works without its description; the panel says that it could not be read.
    return null;
  }
}

export function structuredData(doc: Document): string[] {
  return [...doc.querySelectorAll('script[type="application/ld+json"]')]
    .map((script) => script.textContent ?? "")
    .filter((block) => block.includes("JobPosting") && block.length <= 200_000)
    .slice(0, 5);
}

/** Where a page keeps one job among many other things. */
const JOB_BOX = '#job-details, .jobs-description, [data-automation-id="jobPostingDescription"]';

/** The words of the page itself, without its navigation and without the form. */
export function pageText(doc: Document): string {
  if (/(^|\.)linkedin\.com$/.test(doc.location.hostname))
    return linkedinText(doc, structuredData(doc));
  const description = string(parseJobPosting(structuredData(doc))?.description);
  if (description) return htmlText(description).slice(0, MAX_TEXT);
  const box = rootsOf(doc)
    .map((root) => root.querySelector(JOB_BOX))
    .find((element) => element !== null);
  const own = box ? readText(box) : "";
  if (own.length >= 100) return own.slice(0, MAX_TEXT);
  const skip = (element: Element): boolean =>
    /^(NAV|HEADER|FOOTER|ASIDE)$/.test(element.tagName) ||
    /^(navigation|banner|contentinfo|dialog)$/.test(element.getAttribute("role") ?? "");
  const body = readText(doc.body, (element) => skip(element) || element.tagName === "FORM");
  return body.slice(0, MAX_TEXT);
}
