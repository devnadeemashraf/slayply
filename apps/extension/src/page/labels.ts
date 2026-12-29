import type { FieldKind } from "@slayply/core";
import { ancestors, byIds, readText } from "./dom.js";
import type { Widget } from "./widgets.js";

/** Says what the control does, not what it asks. */
const EMPTY_LABEL =
  /^(attach( file)?|upload.*|choose (a )?file.*|browse.*|click to upload.*|drag (and|&) drop.*|select( file| an option| one)?\.*|drop .*|add file|enter manually|type here\.*|start typing\.*|search|your answer|remove)$/i;
/** Notes about the control, never the question itself. */
const NOTE_LINE =
  /^([*✱＊]+|\(?(optional|required)\)?|or drag.*|accepted file types.*|(pdf|docx?|rtf|txt)[,. ].*|.*\b(max|maximum) (file )?size.*)$/i;
const REQUIRED_MARK = /(?:\s*(?:[*✱＊]+|\(required\)|\brequired\b\.?))+\s*$/i;
const LIMIT =
  /(?:max(?:imum)?(?: of)?|at most|up to|limit(?:ed to)?(?: of)?:?|no more than|under)\s*(\d{2,5})\s*char|(\d{2,5})\s*char(?:acter)?s?\s*(?:max|limit|or (?:less|fewer))|\b\d+\s*\/\s*(\d{2,5})\b/i;

const isError = (element: Element): boolean =>
  /(^|[-_ ])(error|invalid)/i.test(`${element.id} ${element.getAttribute("class") ?? ""}`);

/** The controls that make up one question. */
export function partsOf(widget: Widget): Element[] {
  if (widget.type === "options") return widget.options.map(({ element }) => element);
  if (widget.type === "date") return Object.values(widget.parts);
  return [widget.element];
}

/** Text that belongs to the answer rather than to the question. */
function ownText(widget: Widget): (element: Element) => boolean {
  if (widget.type !== "options") return (element) => element === widget.element || isError(element);
  const labels = new Set<Element>();
  for (const { element } of widget.options) {
    for (const label of (element as HTMLInputElement).labels ?? []) labels.add(label);
    for (const label of byIds(element, element.getAttribute("aria-labelledby"))) labels.add(label);
    labels.add(element);
  }
  for (const question of byIds(widget.element, widget.element.getAttribute("aria-labelledby")))
    labels.delete(question);
  return (element) => labels.has(element) || isError(element);
}

const meaningful = (text: string): string =>
  text
    .split("\n")
    .filter((line) => !EMPTY_LABEL.test(line.replace(REQUIRED_MARK, "")) && !NOTE_LINE.test(line))
    .join("\n");

/**
 * Climbs from the control to the nearest words that are not its own. It stops at the first
 * container that also holds another question, taking only what comes just before this one there.
 */
function nearbyText(widget: Widget, others: readonly Element[]): string {
  const own = ownText(widget);
  const parts = partsOf(widget);
  let below: Element = widget.element;
  const start = widget.type === "options" || widget.type === "date" ? [widget.element] : [];
  for (const parent of [...start, ...ancestors(widget.element, 7)]) {
    const crowded = others.some((element) => parent.contains(element) && !parts.includes(element));
    if (crowded || parent.matches('form, [role="dialog"],dialog,.jobs-easy-apply-modal')) {
      const before: string[] = [];
      for (
        let el = below.previousElementSibling;
        el && before.length < 3;
        el = el.previousElementSibling
      ) {
        if (others.some((element) => el?.contains(element))) break;
        if (el.matches('header,progress,[role="progressbar"],[role="alert"]')) break;
        const text = meaningful(readText(el, own));
        if (text) before.unshift(text);
      }
      return before.at(-1) ?? "";
    }
    const text = meaningful(readText(parent, own));
    if (text) return text;
    below = parent;
  }
  return "";
}

/** The smallest container that holds this question and no other. */
function containerOf(widget: Widget, others: readonly Element[]): Element {
  const parts = partsOf(widget);
  let best: Element = widget.element;
  const modal = widget.element.closest(
    '.jobs-easy-apply-modal, .jobs-easy-apply-content, [role="dialog"], dialog, form',
  );
  for (const parent of ancestors(widget.element, 7)) {
    if (
      parent === modal ||
      others.some((element) => parent.contains(element) && !parts.includes(element))
    )
      break;
    best = parent;
  }
  return best;
}

export type Description = {
  label: string;
  missingLabel?: boolean;
  help: string;
  required: boolean;
  maxChars: number | null;
  hint: string;
};

export function describe(widget: Widget, others: readonly Element[]): Description {
  const { element } = widget;
  const own = ownText(widget);
  const tries: (() => string)[] = [
    () =>
      byIds(element, element.getAttribute("aria-labelledby"))
        .map((el) => meaningful(readText(el, own)))
        .filter(Boolean)
        .join(" "),
    () =>
      element.matches("fieldset") ? readText(element.querySelector("legend") ?? element, own) : "",
    () =>
      widget.type === "options"
        ? ""
        : [...((element as HTMLInputElement).labels ?? [])]
            .map((el) => meaningful(readText(el, own)))
            .filter(Boolean)
            .join(" "),
    () => element.getAttribute("aria-label") ?? "",
    () => nearbyText(widget, others),
    () =>
      byIds(element, element.getAttribute("aria-describedby"))
        .filter((el) => !isError(el))
        .map((el) => meaningful(readText(el)))
        .join(" "),
    () => (element as HTMLInputElement).placeholder ?? "",
  ];
  let full = "";
  for (const read of tries) {
    const text = read().trim();
    if (text === "" || EMPTY_LABEL.test(text.replace(REQUIRED_MARK, ""))) continue;
    full = text;
    break;
  }

  const container = containerOf(widget, others);
  const everything = readText(container, own);
  const described = byIds(element, element.getAttribute("aria-describedby"))
    .filter((el) => !isError(el) && !/placeholder/.test(el.id))
    .map((el) => readText(el))
    .join("\n");
  // Keep explicit multiline prompts intact. Nearby prose can include separate instructions.
  const lines = full.split("\n").filter(Boolean);
  const [first = "", ...rest] =
    element.closest(".jobs-easy-apply-modal, .jobs-easy-apply-content") ||
    ((widget.type === "rich" || element.matches("textarea")) &&
      (element.hasAttribute("aria-labelledby") || (element as HTMLTextAreaElement).labels?.length))
      ? [lines.join(" ")]
      : lines;
  const extra = [...rest, described, everything.replace(full, "")]
    .join("\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(
      (line, index, lines) =>
        line !== "" &&
        line !== first &&
        lines.indexOf(line) === index &&
        !EMPTY_LABEL.test(line) &&
        !/^[*✱＊]+$/.test(line),
    )
    .join("\n");

  const input = element as HTMLInputElement;
  const parts = partsOf(widget) as HTMLInputElement[];
  const label = first.replace(REQUIRED_MARK, "").trim();
  const labelled = [...(input.labels ?? []), ...container.querySelectorAll("label, legend")];
  const required =
    parts.some((part) => part.required || part.getAttribute("aria-required") === "true") ||
    element.getAttribute("aria-required") === "true" ||
    REQUIRED_MARK.test(first) ||
    /[*✱]/.test(first.slice(-2)) ||
    labelled.some(
      (el) =>
        /(^|[-_ ])required/i.test(el.getAttribute("class") ?? "") &&
        !/not[-_]?required/i.test(el.getAttribute("class") ?? ""),
    );

  const limit = LIMIT.exec(`${full}\n${extra}`);
  const written = Number(limit?.[1] ?? limit?.[2] ?? limit?.[3]);
  const attribute = input.maxLength > 0 && input.maxLength < 100_000 ? input.maxLength : null;
  const limits = [attribute, Number.isFinite(written) && written > 0 ? written : null].filter(
    (value) => value !== null,
  );

  return {
    label: label || "Unlabelled field",
    ...(!label ? { missingLabel: true } : {}),
    help: extra.slice(0, 1500),
    required,
    maxChars: limits.length > 0 ? Math.min(...limits) : null,
    hint: [
      input.name,
      element.id,
      input.autocomplete,
      element.getAttribute("data-qa"),
      container.getAttribute("data-field-path"),
    ]
      .filter((value) => value && value !== "off")
      .join(" "),
  };
}

export function kindOf(widget: Widget): FieldKind {
  switch (widget.type) {
    case "rich":
      return "longtext";
    case "select":
      return widget.element.multiple ? "choices" : "choice";
    case "menu":
      return widget.element.getAttribute("aria-multiselectable") === "true" ? "choices" : "choice";
    case "options":
      return widget.many ? "choices" : "choice";
    case "check":
      return "check";
    case "date":
      return "date";
    case "file":
      return "file";
    case "text": {
      if (widget.element.tagName === "TEXTAREA") return "longtext";
      const { type, inputMode } = widget.element;
      if (type === "text" && /^(numeric|decimal)$/.test(inputMode)) return "number";
      if (type === "email" || type === "tel" || type === "url" || type === "number") return type;
      return type === "date" ? "date" : "text";
    }
  }
}
