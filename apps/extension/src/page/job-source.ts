import { readText } from "./dom.js";

/** Where the job description is, when it is not on the application page itself. */
export type JobSource = { url: string; read: "html" | "workable" | "greenhouse" };

/** A Greenhouse job named by an embedded form or a company's own career page. */
function greenhouseJob(url: URL): { board: string; id: string } | null {
  if (!/(^|\.)greenhouse\.io$/.test(url.hostname)) return null;
  const path = /^\/(?:embed\/)?([^/]+)\/jobs\/(\d+)/.exec(url.pathname);
  if (path?.[1] && path[2]) return { board: path[1], id: path[2] };
  const board = url.searchParams.get("for");
  const id = url.searchParams.get("token") ?? url.searchParams.get("gh_jid");
  return board && id && /^\d+$/.test(id) ? { board, id } : null;
}

export function jobSourceFor(href: string): JobSource | null {
  const url = new URL(href);
  const { hostname, origin, pathname } = url;
  if (/^jobs\.(eu\.)?lever\.co$/.test(hostname) && /\/apply\/?$/.test(pathname)) {
    return { url: origin + pathname.replace(/\/apply\/?$/, ""), read: "html" };
  }
  if (hostname === "jobs.ashbyhq.com" && /\/application\/?$/.test(pathname)) {
    return { url: origin + pathname.replace(/\/application\/?$/, ""), read: "html" };
  }
  const workable = /^\/([^/]+)\/j\/([A-Z0-9]+)/i.exec(pathname);
  if (hostname === "apply.workable.com" && workable) {
    return {
      url: `${origin}/api/v2/accounts/${workable[1]}/jobs/${workable[2]}`,
      read: "workable",
    };
  }
  const job = greenhouseJob(url);
  if (job) {
    return {
      url: `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(job.board)}/jobs/${job.id}`,
      read: "greenhouse",
    };
  }
  return null;
}

/** The same job keeps the same key on its description page and its application page. */
export function jobKey(href: string): string {
  const url = new URL(href);
  const job = greenhouseJob(url);
  if (job) return `greenhouse/${job.board}/${job.id}`;
  const path = url.pathname
    .replace(/\/(apply|application|applyManually|autofillWithResume)(\/.*)?$/, "")
    .replace(/\/$/, "");
  const id = ["gh_jid", "jobId", "job_id", "jid", "currentJobId", "id"]
    .map((name) => url.searchParams.get(name))
    .find(Boolean);
  return `${url.hostname}${path}${id ? `?${id}` : ""}`;
}

export type RemoteJob = { text: string; jsonLd: string[]; title: string; location: string };

function htmlText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const br of doc.querySelectorAll("br, p, li, h1, h2, h3, h4, div")) br.append("\n");
  return (doc.body.textContent ?? "")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

const decode = (value: string): string =>
  new DOMParser().parseFromString(value, "text/html").documentElement.textContent ?? "";

/** Reads the job description from where the site publishes it. `null` when it cannot be read. */
export async function readRemoteJob(source: JobSource): Promise<RemoteJob | null> {
  try {
    const response = await fetch(source.url, {
      credentials: source.read === "greenhouse" ? "omit" : "same-origin",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    if (source.read === "html") {
      const doc = new DOMParser().parseFromString(await response.text(), "text/html");
      const jsonLd = structuredData(doc);
      return {
        text: htmlText(doc.body.innerHTML).slice(0, 60_000),
        jsonLd,
        title: doc.title,
        location: "",
      };
    }
    const job = (await response.json()) as Record<string, unknown>;
    const text = (name: string) => (typeof job[name] === "string" ? (job[name] as string) : "");
    if (source.read === "greenhouse") {
      const place = (job.location as { name?: unknown } | undefined)?.name;
      return {
        text: htmlText(decode(text("content"))),
        jsonLd: [],
        title: text("title"),
        location: typeof place === "string" ? place : "",
      };
    }
    const place = job.location as { city?: string; country?: string } | undefined;
    return {
      text: htmlText(["description", "requirements", "benefits"].map(text).join("\n\n")),
      jsonLd: [],
      title: text("title"),
      location: [place?.city, place?.country].filter(Boolean).join(", "),
    };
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

/** The words of the page itself, without its navigation and without the form. */
export function pageText(doc: Document): string {
  const skip = (element: Element): boolean =>
    /^(NAV|HEADER|FOOTER|ASIDE)$/.test(element.tagName) ||
    /^(navigation|banner|contentinfo|dialog)$/.test(element.getAttribute("role") ?? "");
  const body = readText(doc.body, (element) => skip(element) || element.tagName === "FORM");
  const text = body.length >= 200 ? body : readText(doc.body, skip);
  return text.slice(0, 60_000);
}
