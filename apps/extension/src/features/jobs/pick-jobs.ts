import type { JobRecord, JobStatus } from "@slayply/core";

export type Sort = "newest" | "match";

/** The jobs to show, for a status, some words and an order. Every word has to be in there. */
export function pickJobs(
  jobs: readonly JobRecord[],
  { only, search, sort }: { only: JobStatus | ""; search: string; sort: Sort },
): JobRecord[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = jobs.filter(({ status, title, company, location }) => {
    const text = `${title} ${company} ${location}`.toLowerCase();
    return (only === "" || status === only) && words.every((word) => text.includes(word));
  });
  // The list comes newest first, and jobs without a score go last.
  return sort === "match" ? shown.sort((a, b) => (b.score ?? -1) - (a.score ?? -1)) : shown;
}

/** "12 jobs. 5 applied, 2 interviewing." */
export function headline(jobs: readonly JobRecord[]): string {
  const count = (status: JobStatus) => jobs.filter((job) => job.status === status).length;
  const parts = (["applied", "interviewing"] as const)
    .map((status) => ({ status, many: count(status) }))
    .filter(({ many }) => many > 0)
    .map(({ status, many }) => `${many} ${status}`);
  const offers = count("offer");
  if (offers > 0) parts.push(`${offers} ${offers === 1 ? "offer" : "offers"}`);
  const start = `${jobs.length} ${jobs.length === 1 ? "job" : "jobs"}.`;
  return parts.length > 0 ? `${start} ${parts.join(", ")}.` : start;
}
