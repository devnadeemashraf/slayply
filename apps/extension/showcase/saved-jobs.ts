import type { JobRecord } from "@slayply/core";

const DAY = 24 * 60 * 60 * 1000;

/** Made-up applications at made-up employers, saved a few days apart. */
export const SAVED_JOBS: JobRecord[] = (
  [
    ["Platform Engineer", "Lanternfish Energy", "Berlin, Germany", "interviewing", 88],
    ["Backend Engineer, Ledger", "Copperline Bank", "Remote, India", "applied", 84],
    ["Staff Software Engineer", "Juniper & Vale", "Bengaluru, India", "rejected", 58],
    ["Payments Engineer", "Marrow Street Goods", "Mumbai, India", "offer", 91],
  ] as const
).map(([title, company, location, status, score], index) => {
  const at = new Date(Date.now() - (index * 3 + 2) * DAY).toISOString();
  return {
    id: `made-up-${index}`,
    title,
    company,
    location,
    jd: "",
    status,
    resumeName: "asha-rao.pdf",
    answers: [],
    savedAt: at,
    updatedAt: at,
    score,
  };
});
