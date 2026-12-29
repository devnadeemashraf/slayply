import {
  countryIn,
  type FieldKind,
  type FillValue,
  type FormField,
  isPlaceholder,
  matchOption,
  MIN_JOB_TEXT,
  type PageScan,
  plain,
} from "@slayply/core";
import { ancestors, key, press, rootsOf, typeInto, until, wait } from "./dom.js";
import { jobKey, jobSourceFor, pageText, readRemoteJob, structuredData } from "./job-source.js";
import { describe, kindOf, partsOf } from "./labels.js";
import { chooseInMenu, chosenIn, clearMenu, menuCanSearch, readMenu } from "./menus.js";
import { formArea, type Stage, stageOf } from "./stage.js";
import { type DateParts, findWidgets, type Widget } from "./widgets.js";

/**
 * Runs inside the page, in the extension's own isolated world. It reads the form and fills the
 * fields it is told to. It has no key, makes no AI call, and has no way to submit: nothing in
 * these files clicks a submit button or touches a captcha.
 */

export type FrameScan = Omit<PageScan, "lockedFrames"> & {
  frames: string[];
  location: string;
  stage: Stage;
  step?: string;
  historyCard?: boolean;
};
export type FillFile = { name: string; type: string; base64: string };
export type FillCommand = {
  ref: string;
  value: FillValue;
  file?: FillFile;
  /** The person asked for this very value, so it may replace what they typed on the page. */
  own?: boolean;
};
/** `kept`: the person filled the field in meanwhile, so it was left alone. */
export type FillResult = { ref: string; ok: boolean; kept?: true };

export type ScanOptions = { fieldsOnly?: boolean; reuseKey?: string };
type Known = { step: string; widget: Widget; label: string; kind: FieldKind };

const known = new Map<string, Known>();
const refs = new WeakMap<Element, string>();
/** What each field held right after Slayply filled it, to tell its own work from the person's. */
const filledByUs = new Map<string, string>();
/** Everything the person has clicked or typed in. Events made by a script are not trusted. */
const touched = new WeakSet<EventTarget>();
let counter = 0;

for (const type of ["keydown", "mousedown", "click", "paste", "drop"]) {
  document.addEventListener(
    type,
    (event) => {
      const [target] = event.composedPath();
      if (event.isTrusted && target) touched.add(target);
    },
    { capture: true, passive: true },
  );
}

function refFor(element: Element): string {
  const existing = refs.get(element);
  if (existing) return existing;
  const ref = String(++counter);
  refs.set(element, ref);
  return ref;
}

function selectable(option: HTMLOptionElement): boolean {
  return (
    option.value !== "" && !option.matches(":disabled, [hidden]") && !isPlaceholder(option.text)
  );
}

function hasValue(widget: Widget): boolean {
  switch (widget.type) {
    case "text": {
      const value = widget.element.value.trim();
      // A phone box that starts with its country code is still empty.
      return value !== "" && !/^\+\d{0,4}$/.test(value);
    }
    case "rich":
      return (widget.element.textContent ?? "").trim() !== "";
    case "select":
      return [...widget.element.selectedOptions].some(
        (option) => option.value !== "" && !isPlaceholder(option.text),
      );
    case "menu":
      return chosenIn(widget.element) !== "";
    case "options":
      return widget.options.some(({ element }) => isOn(element));
    case "check":
      return widget.element.checked;
    case "file":
      return (widget.element.files?.length ?? 0) > 0;
    case "date":
      return Object.values(widget.parts).every((part) => part.value.trim() !== "");
  }
}

const isOn = (element: HTMLElement): boolean =>
  (element as HTMLInputElement).checked === true ||
  element.getAttribute("aria-pressed") === "true" ||
  element.getAttribute("aria-checked") === "true";

/** The widget's value as one string, only ever compared with an earlier one. */
function stateOf(widget: Widget): string {
  switch (widget.type) {
    case "text":
      return widget.element.value;
    case "rich":
      return widget.element.textContent ?? "";
    case "select":
      return [...widget.element.selectedOptions].map(({ value }) => value).join("\n");
    case "menu":
      return chosenIn(widget.element);
    case "options":
      return widget.options.map(({ element }) => isOn(element)).join();
    case "check":
      return String(widget.element.checked);
    case "file":
      return [...(widget.element.files ?? [])].map(({ name }) => name).join("\n");
    case "date":
      return Object.values(widget.parts)
        .map(({ value }) => value)
        .join("-");
  }
}

/** True when the person put the present value there, not Slayply and not the page itself. */
function isTheirs(widget: Widget, ref: string): boolean {
  if (!hasValue(widget) || stateOf(widget) === filledByUs.get(ref)) return false;
  return partsOf(widget).some((part) =>
    [part, ...ancestors(part, 3)].some((element) => touched.has(element)),
  );
}

/** Distinguish re-rendered controls from another modal or another page of the wizard. */
function stepOf(area: Document | Element | null): string {
  const progress = area?.querySelector('progress,[role="progressbar"],[aria-current="step"]');
  const stage =
    progress?.getAttribute("value") ??
    progress?.getAttribute("aria-valuenow") ??
    progress?.textContent?.trim() ??
    "";
  return [jobKey(location.href), area instanceof Element ? refFor(area) : "", stage].join("|");
}

function look(): { widget: Widget; ref: string; description: ReturnType<typeof describe> }[] {
  const area = formArea(document);
  const step = stepOf(area);
  const widgets = area ? findWidgets(area) : [];
  const elements = widgets.flatMap(partsOf);
  return widgets.map((widget) => {
    const anchor = partsOf(widget)[0] ?? widget.element;
    const description = describe(widget, elements);
    let ref = refFor(anchor);
    const prior = known.get(ref);
    if (
      prior &&
      (prior.step !== step || prior.label !== description.label || prior.kind !== kindOf(widget))
    ) {
      refs.delete(anchor);
      ref = refFor(anchor);
    }
    known.set(ref, { step, widget, label: description.label, kind: kindOf(widget) });
    return { widget, ref, description };
  });
}

/** Long enough for a form that is still being drawn, short enough for a page that has none. */
const FORM_WAIT_MS = 2500;

async function scan(options: ScanOptions = {}): Promise<FrameScan> {
  const url = location.href;
  const skipJob = options.fieldsOnly || options.reuseKey === jobKey(url);
  await until(() => {
    const area = formArea(document);
    return area && findWidgets(area).length > 0 ? true : null;
  }, FORM_WAIT_MS);
  const area = formArea(document);
  const step = stepOf(area);
  const fields: FormField[] = [];
  for (const { widget, ref, description } of look()) {
    const filled = hasValue(widget);
    let options: string[] = [];
    if (widget.type === "select") {
      options = [...widget.element.options].filter(selectable).map((option) => option.text.trim());
    } else if (widget.type === "options") {
      options = widget.options.map(({ label }) => label);
    } else if (widget.type === "menu" && !filled) {
      options = await readMenu(widget.element);
    }
    fields.push({
      ref,
      kind: kindOf(widget),
      ...description,
      options,
      search: widget.type === "menu" && menuCanSearch(widget.element),
      filled,
    });
  }

  const own = skipJob ? "" : pageText(document);
  const source =
    skipJob || (jobKey(url).startsWith("linkedin/") && own.trim().length >= MIN_JOB_TEXT)
      ? null
      : jobSourceFor(url);
  const remote = source ? await readRemoteJob(source) : null;
  if (jobKey(url) !== jobKey(location.href) || stepOf(formArea(document)) !== step)
    throw new Error("Application changed during scan");
  return {
    url,
    step,
    historyCard:
      area instanceof Element &&
      fields.length === 0 &&
      !!area.querySelector('button[aria-label*="work experience" i]'),
    title: remote?.title || document.title,
    text: remote && remote.text.length >= MIN_JOB_TEXT ? remote.text : own,
    jsonLd: skipJob ? [] : [...(remote?.jsonLd ?? []), ...structuredData(document)],
    siteName:
      document.querySelector<HTMLMetaElement>('meta[property="og:site_name"]')?.content.trim() ??
      "",
    location: remote?.location ?? "",
    stage: stageOf(document),
    fields,
    frames: [...document.querySelectorAll("iframe")]
      .filter(
        (frame) => frame.src.startsWith("https:") && frame.getBoundingClientRect().height > 100,
      )
      .map((frame) => frame.src),
  };
}

/** The live widget behind a ref, found again by its question when the page has redrawn itself. */
function resolve(ref: string): Widget | null {
  const entry = known.get(ref);
  if (!entry || stepOf(formArea(document)) !== entry.step) return null;
  if (partsOf(entry.widget)[0]?.isConnected) {
    const area = formArea(document);
    if (!area) return null;
    if (area !== document && !rootsOf(area).some((root) => root.contains(entry.widget.element)))
      return null;
    const anchor = partsOf(entry.widget)[0];
    if (anchor && (refs.get(anchor) !== ref || anchor.closest("[hidden],[inert]"))) return null;
    if (
      anchor?.matches(
        'textarea, input:not([type="checkbox"],[type="radio"],[type="file"]),[contenteditable]',
      )
    ) {
      const others = findWidgets(area).flatMap(partsOf);
      if (!others.includes(anchor) || describe(entry.widget, others).label !== entry.label)
        return null;
    }
    return entry.widget;
  }
  const again = look().filter(
    ({ widget, description }) => kindOf(widget) === entry.kind && description.label === entry.label,
  );
  const only = again.length === 1 ? again[0] : undefined;
  if (!only) return null;
  refs.set(partsOf(only.widget)[0] ?? only.widget.element, ref);
  known.set(ref, { ...entry, widget: only.widget });
  return only.widget;
}

function toFile({ name, type, base64 }: FillFile): File {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  return new File([bytes], name, { type });
}

function leave(element: HTMLElement): void {
  element.dispatchEvent(new Event("change", { bubbles: true }));
  element.blur();
  element.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
}

async function setOn(element: HTMLElement, on: boolean): Promise<boolean> {
  if (isOn(element) === on) return true;
  element.click();
  await wait(30);
  if (isOn(element) === on) return true;
  const label = (element as HTMLInputElement).labels?.[0];
  if (label) label.click();
  else press(element);
  return (await until(() => (isOn(element) === on ? true : null), 500)) ?? false;
}

/**
 * Some plain text boxes only keep a value picked from their own suggestions (Lever's location).
 * They empty themselves otherwise, so type again, wait for the list, and pick the match.
 */
async function pickSuggestion(
  element: HTMLInputElement | HTMLTextAreaElement,
  text: string,
): Promise<boolean> {
  const box = [...ancestors(element, 3)].at(-1);
  if (!box) return false;
  const query = text.split(",")[0]?.trim().toLowerCase() ?? "";
  for (const typed of new Set([text, text.split(",")[0]?.trim() ?? text])) {
    element.focus({ preventScroll: true });
    typeInto(element, typed);
    // Lever starts its search on a key press, not on the input event.
    key(element, typed.at(-1) ?? "");
    const leaves = () =>
      [...box.querySelectorAll<HTMLElement>("li, div, a, span")].filter(
        (el) =>
          el.childElementCount === 0 &&
          el.getClientRects().length > 0 &&
          el.innerText.toLowerCase().includes(query) &&
          el.innerText.length < 120,
      );
    const options = await until(() => (leaves().length > 0 ? leaves() : null), 2500);
    const texts = options?.map((option) => option.innerText.trim()) ?? [];
    const match = bestOption(text, texts) ?? (texts.length === 1 ? texts[0] : null);
    const option = options?.find((el) => el.innerText.trim() === match);
    if (!option) continue;
    press(option);
    await wait(50);
    if (element.value.trim() !== "") return true;
  }
  return false;
}

/** Types a date such as 2027-02-01 into its boxes, as much of it as the form asks for. */
async function setDate(parts: DateParts, text: string): Promise<boolean> {
  const date = /^(?<year>\d{4})-(?<month>\d{2})(?:-(?<day>\d{2}))?$/.exec(text.trim())?.groups;
  if (!date) return false;
  const names = Object.keys(parts) as (keyof DateParts)[];
  if (names.some((name) => !date[name])) return false;
  for (const name of names) {
    const input = parts[name] as HTMLInputElement;
    input.focus({ preventScroll: true });
    typeInto(input, date[name] as string);
    leave(input);
  }
  await wait(20);
  return names.every((name) => Number(parts[name]?.value) === Number(date[name]));
}

async function apply(widget: Widget, { value, file }: FillCommand): Promise<boolean> {
  if (widget.type === "file") {
    if (value.type !== "file" || !file) return false;
    const transfer = new DataTransfer();
    transfer.items.add(toFile(file));
    widget.element.files = transfer.files;
    widget.element.dispatchEvent(new Event("input", { bubbles: true }));
    widget.element.dispatchEvent(new Event("change", { bubbles: true }));
    // Many sites upload at once and then empty or replace the box, so either outcome is a success.
    await wait(100);
    return (
      !widget.element.isConnected ||
      widget.element.files.length > 0 ||
      pageShows(widget.element, file.name)
    );
  }
  if (value.type === "text") {
    if (widget.type === "text") {
      const { element } = widget;
      element.focus({ preventScroll: true });
      typeInto(element, value.text);
      leave(element);
      await wait(20);
      const now = element.value.replace(/\r\n/g, "\n");
      if (now !== value.text && element.type !== "tel") return pickSuggestion(element, value.text);
      // A phone box may reformat what it was given; the digits must still be there.
      const digits = (text: string) => text.replace(/\D/g, "");
      return (
        now === value.text ||
        (element.type === "tel" && now !== "" && digits(value.text).endsWith(digits(now).slice(-7)))
      );
    }
    if (widget.type === "date") return setDate(widget.parts, value.text);
    if (widget.type === "rich") {
      widget.element.focus({ preventScroll: true });
      document.execCommand("selectAll");
      document.execCommand("insertText", false, value.text);
      leave(widget.element);
      // The editor turns line breaks into its own markup, so only the letters can be compared.
      const letters = (text: string) => text.replace(/\s+/g, "");
      return letters(widget.element.textContent ?? "") === letters(value.text);
    }
    return false;
  }
  if (value.type === "check") return widget.type === "check" && setOn(widget.element, value.on);
  if (value.type !== "choose") return false;

  if (widget.type === "select") {
    const texts = [...widget.element.options]
      .filter(selectable)
      .map((option) => option.text.trim());
    const wanted = value.options.map((option) => matchOption(option, texts));
    if (
      (!widget.element.multiple && wanted.length !== 1) ||
      wanted.some((name) => texts.filter((t) => t === name).length !== 1)
    )
      return false;
    for (const option of widget.element.options) {
      if (selectable(option) && wanted.includes(option.text.trim())) option.selected = true;
      else if (widget.element.multiple) option.selected = false;
    }
    widget.element.dispatchEvent(new Event("input", { bubbles: true }));
    leave(widget.element);
    await wait(30);
    const selected = [...widget.element.selectedOptions].map((option) => option.text.trim());
    return wanted.every((name) => name !== null && selected.includes(name));
  }
  if (widget.type === "options") {
    const labels = widget.options.map(({ label }) => label);
    const wanted = value.options.map((option) => matchOption(option, labels));
    if (
      (!widget.many && wanted.length !== 1) ||
      wanted.some((name) => labels.filter((t) => t === name).length !== 1)
    )
      return false;
    for (const { element, label } of widget.options) {
      if (wanted.includes(label) && !(await setOn(element, true))) return false;
    }
    return true;
  }
  if (widget.type === "menu") {
    for (const option of value.options) {
      if (!(await chooseInMenu(widget.element, option, bestOption))) return false;
    }
    return value.options.length > 0;
  }
  return false;
}

/**
 * Search lists word places in their own way, so "London, United Kingdom" also means
 * "London, Greater London, England, GBR": same town first, same country, nothing else.
 */
function bestOption(wanted: string, options: string[]): string | null {
  const exact = matchOption(wanted, options);
  if (exact !== null) return exact;
  const town = plain(wanted.split(",")[0] ?? "");
  const country = countryIn(wanted);
  if (town === "" || country === null) return null;
  return (
    options.find((option) => plain(option).startsWith(town) && countryIn(option) === country) ??
    null
  );
}

function pageShows(element: Element, name: string): boolean {
  const stem = name.replace(/\.\w+$/, "").slice(0, 12);
  return [...ancestors(element, 6)].some((parent) => (parent.textContent ?? "").includes(stem));
}

async function fill(command: FillCommand): Promise<FillResult> {
  const { ref } = command;
  const widget = resolve(ref);
  if (!widget) return { ref, ok: false };
  if (!command.own && isTheirs(widget, ref)) return { ref, ok: false, kept: true };
  try {
    const ok = await apply(widget, command);
    if (ok) filledByUs.set(ref, stateOf(widget));
    return { ref, ok };
  } catch {
    // One field that misbehaves must not stop the rest; the panel lists it for the person.
    return { ref, ok: false };
  }
}

async function clear(widget: Widget): Promise<void> {
  if (widget.type === "text") {
    typeInto(widget.element, "");
    leave(widget.element);
  } else if (widget.type === "rich") {
    widget.element.focus({ preventScroll: true });
    document.execCommand("selectAll");
    document.execCommand("delete");
    leave(widget.element);
  } else if (widget.type === "select") {
    for (const option of widget.element.options) option.selected = false;
    if (!widget.element.multiple) widget.element.selectedIndex = 0;
    leave(widget.element);
  } else if (widget.type === "menu") {
    await clearMenu(widget.element);
  } else if (widget.type === "check") {
    await setOn(widget.element, false);
  } else if (widget.type === "options") {
    for (const { element } of widget.options) {
      if (!isOn(element)) continue;
      const input = element as HTMLInputElement;
      if (input.type === "radio") {
        input.checked = false;
        input.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        await setOn(element, false);
      }
    }
  } else if (widget.type === "date") {
    for (const part of Object.values(widget.parts)) {
      typeInto(part, "");
      leave(part);
    }
  } else if (widget.type === "file") {
    widget.element.value = "";
    widget.element.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

export const agent = {
  scan,

  fill,

  /** Clears what Slayply filled in this frame, and nothing the person typed or changed. */
  async undo(): Promise<string[]> {
    const cleared: string[] = [];
    for (const ref of filledByUs.keys()) {
      const widget = resolve(ref);
      if (!widget || isTheirs(widget, ref)) continue;
      await clear(widget);
      cleared.push(ref);
    }
    filledByUs.clear();
    return cleared;
  },

  /** Scrolls to a field and rings it in orange and green, so it shows on any page, for a moment. */
  reveal(ref: string): boolean {
    const widget = resolve(ref);
    if (!widget) return false;
    const target = [widget.element, ...ancestors(widget.element, 4)].find(
      (element) => element.getBoundingClientRect().height > 8,
    ) as HTMLElement | undefined;
    if (!target) return false;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    target.animate(
      [
        { outline: "3px solid #ff5a1f", outlineOffset: "3px", boxShadow: "0 0 0 3px #06402a" },
        {
          outline: "3px solid transparent",
          outlineOffset: "3px",
          boxShadow: "0 0 0 3px transparent",
        },
      ],
      { duration: 1600, easing: "ease-out" },
    );
    return true;
  },
};
export type Agent = typeof agent;
