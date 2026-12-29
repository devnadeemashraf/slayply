import { isHidden, rootsOf } from "./dom.js";

/** What the page is for: part of an application, a sign-in in front of one, or not known. */
export type Stage = "form" | "sign-in" | "unknown";

const LINKEDIN = /(^|\.)linkedin\.com$/;
/** Addresses that only ever hold a page of an application, whatever that page asks. */
const APPLICATION_URLS = [
  /^https:\/\/[^/]+\.myworkday(jobs|site)\.com\/.*\/apply(\/|$|\?)/,
  /^https:\/\/jobs\.smartrecruiters\.com\/oneclick-ui\//,
  /^https:\/\/ats\.rippling\.com\/.*\/apply(\/|$|\?)/,
  /^https:\/\/[^/]+\.icims\.com\/jobs\/\d+\/.*(candidate|questions|assessment)/,
  /^https:\/\/[^/]+\.successfactors\.(com|eu)\/.*career_ns=job_application/,
];

function easyApply(doc: Document): Element | null {
  for (const root of rootsOf(doc)) {
    for (const dialog of root.querySelectorAll(
      '[role="dialog"], dialog[open], .jobs-easy-apply-modal, .artdeco-modal:has(.jobs-easy-apply-content)',
    )) {
      if (
        isHidden(dialog) ||
        !dialog.getClientRects().length ||
        dialog.closest('[hidden], [inert], [aria-hidden="true"]')
      )
        continue;
      const title = [
        dialog.getAttribute("aria-label"),
        dialog.querySelector("h1, h2, h3")?.textContent,
      ].join(" ");
      if (
        dialog.matches('[class*="easy-apply"]') ||
        dialog.querySelector(".jobs-easy-apply-content") ||
        /\bapply to\b/i.test(title)
      )
        return dialog;
    }
  }
  return null;
}

/** The part of the page that may be read as a form. On LinkedIn, only an open Easy Apply window. */
export function formArea(doc: Document): Document | Element | null {
  return LINKEDIN.test(doc.location.hostname) ? easyApply(doc) : doc;
}

export function stageOf(doc: Document): Stage {
  const area = formArea(doc);
  if (!area) return "unknown";
  const passwords = rootsOf(area).flatMap((root) => [
    ...root.querySelectorAll('input[type="password"]'),
  ]);
  if (passwords.some((input) => input.getClientRects().length > 0 && !isHidden(input))) {
    return "sign-in";
  }
  const { href } = doc.location;
  return area !== doc || APPLICATION_URLS.some((url) => url.test(href)) ? "form" : "unknown";
}
