import { type FillValue, type FormField, isApplicationForm } from "@slayply/core";
import type { FillFile, FillResult, FrameScan, ScanOptions } from "./agent.js";
import { type JobFacts, jobFacts } from "./job-facts.js";
import { jobKey } from "./job-source.js";

/** The panel's side of the page agent: injects it, talks to it, and joins its frames into one form. */

export type TabScan = {
  /** The same for every page of one application. */
  key: string;
  url: string;
  title: string;
  text: string;
  facts: JobFacts;
  fields: FormField[];
  step?: string;
  historyCard?: boolean;
  isForm: boolean;
  /** The site wants the person to sign in before it shows the form. */
  signIn: boolean;
  /** Embedded application forms that Chrome does not let the extension read yet. */
  lockedFrames: string[];
};

/** `kept`: the person had filled the field in themselves, so it was left alone. */
export type FillOutcome = "filled" | "kept" | "refused";
export type FillOptions = {
  file?: FillFile;
  /** The person asked for this very value, so it may replace what they typed on the page. */
  own: boolean;
};

export type Page = {
  scan(options?: ScanOptions): Promise<TabScan>;
  fill(ref: string, value: FillValue, options: FillOptions): Promise<FillOutcome>;
  undo(): Promise<string[]>;
  reveal(ref: string): Promise<void>;
};

export type PageProblem = "no-access" | "linkedin";
export class PageError extends Error {
  constructor(readonly problem: PageProblem) {
    super(problem);
    this.name = "PageError";
  }
}

const FORM_HOSTS =
  /(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|gem\.com|myworkdayjobs\.com|myworkdaysite\.com|icims\.com|smartrecruiters\.com|recruitee\.com|teamtailor\.com|breezy\.hr|personio\.(de|com)|zohorecruit\.(com|in|eu)|rippling\.com|dover\.com|jobvite\.com|bamboohr\.com|applytojob\.com|successfactors\.(com|eu))$/;

export const isLinkedIn = (url: string): boolean =>
  /^https:\/\/([\w-]+\.)*linkedin\.com\//.test(url);

export type FrameResult = { frameId: number; scan: FrameScan };

/** One form from many frames. The frame that holds the application wins over the page around it. */
export function joinFrames(frames: readonly FrameResult[]): TabScan {
  const withRefs = frames.map(({ frameId, scan }) => ({
    ...scan,
    frameId,
    fields: scan.fields.map((field) => ({ ...field, ref: `${frameId}:${field.ref}` })),
  }));
  const top = withRefs.find(({ frameId }) => frameId === 0) ?? withRefs[0];
  if (!top) throw new PageError("no-access");
  const form = withRefs
    .filter(
      ({ fields, stage }) =>
        stage !== "sign-in" &&
        (isApplicationForm(fields) || (stage === "form" && fields.length > 0)),
    )
    .sort((a, b) => b.fields.length - a.fields.length)[0];
  const main = form ?? top;
  const longest = [main, top].sort((a, b) => b.text.length - a.text.length)[0] ?? main;
  const open = new Set(withRefs.map(({ url }) => url));
  return {
    key: jobKey(main.url),
    ...(main.step ? { step: main.frameId + ":" + main.step } : {}),
    ...(main.historyCard ? { historyCard: true } : {}),
    url: top.url,
    title: main.title || top.title,
    text: longest.text,
    facts: jobFacts({
      title: main.title,
      text: longest.text,
      jsonLd: withRefs.flatMap(({ jsonLd }) => jsonLd),
      location: main.location || top.location,
    }),
    fields: form ? form.fields : withRefs.flatMap(({ fields }) => fields),
    isForm: form !== undefined,
    signIn: form === undefined && withRefs.some(({ stage }) => stage === "sign-in"),
    lockedFrames: form
      ? []
      : top.frames.filter((url) => !open.has(url) && FORM_HOSTS.test(new URL(url).hostname)),
  };
}

export function openTab(tabId: number, options: { linkedin: boolean }): Page {
  const inFrame = (ref: string) => {
    const [frame = "0", inner = ""] = ref.split(":");
    return { target: { tabId, frameIds: [Number(frame)] }, inner };
  };

  return {
    async scan(scanOptions: ScanOptions = {}) {
      const { url } = await chrome.tabs.get(tabId);
      // Chrome only tells an extension the address of a tab it may read.
      if (!url || !/^https?:/.test(url)) throw new PageError("no-access");
      if (isLinkedIn(url) && !options.linkedin) throw new PageError("linkedin");
      const target = isLinkedIn(url) ? { tabId, frameIds: [0] } : { tabId, allFrames: true };
      try {
        await chrome.scripting.executeScript({ target, files: ["/page-agent.js"] });
      } catch {
        // The browser's own pages, the web store, and tabs that moved on since the click.
        throw new PageError("no-access");
      }
      const results = await chrome.scripting.executeScript({
        target,
        func: (opts) => globalThis.slayplyAgent?.scan(opts) ?? null,
        args: [scanOptions],
      });
      return joinFrames(
        results.flatMap(({ frameId, result }) =>
          result ? [{ frameId, scan: result as FrameScan }] : [],
        ),
      );
    },

    async fill(ref, value, options) {
      const { target, inner } = inFrame(ref);
      const [first] = await chrome.scripting.executeScript({
        target,
        func: (command) => globalThis.slayplyAgent?.fill(command) ?? null,
        args: [{ ref: inner, value, ...options }],
      });
      const result = first?.result as FillResult | null;
      if (result?.kept) return "kept";
      return result?.ok ? "filled" : "refused";
    },

    async undo() {
      const results = await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: () => globalThis.slayplyAgent?.undo() ?? null,
      });
      return results.flatMap(({ frameId, result }) =>
        ((result as string[] | null) ?? []).map((ref) => `${frameId}:${ref}`),
      );
    },

    async reveal(ref) {
      const { target, inner } = inFrame(ref);
      await chrome.scripting.executeScript({
        target,
        func: (id) => globalThis.slayplyAgent?.reveal(id) ?? null,
        args: [inner],
      });
    },
  };
}
