import { ancestors, byIds, CONTROLS, isHidden, parentOf, readText, rootsOf } from "./dom.js";

/** One question on the form and the elements that answer it. */
export type Widget =
  | { type: "text"; element: HTMLInputElement | HTMLTextAreaElement }
  | { type: "rich"; element: HTMLElement }
  | { type: "select"; element: HTMLSelectElement }
  | { type: "menu"; element: HTMLElement }
  | { type: "options"; element: Element; many: boolean; options: Option[] }
  | { type: "check"; element: HTMLInputElement }
  | { type: "file"; element: HTMLInputElement }
  /** One date typed into separate boxes. */
  | { type: "date"; element: Element; parts: DateParts };
export type DateParts = Partial<Record<"day" | "month" | "year", HTMLInputElement>>;
export type Option = { element: HTMLElement; label: string };

const IGNORED_INPUTS = /^(hidden|submit|button|image|reset|password|search|range|color)$/;
const CAPTCHA = /captcha|cf-turnstile/i;

/** A control's box, or for one drawn by its label or wrapper, the nearest box that has a size. */
function isShown(element: Element, viaParent: boolean): boolean {
  if (element.getClientRects().length > 0 && !isHidden(element)) {
    const box = element.getBoundingClientRect();
    if (box.width > 1 && box.height > 1) return true;
  }
  if (!viaParent) return false;
  for (const parent of ancestors(element, 4)) {
    if (isHidden(parent)) return false;
    const box = parent.getBoundingClientRect();
    if (box.width > 1 && box.height > 1) return true;
  }
  return false;
}

function usable(element: Element): boolean {
  const input = element as HTMLInputElement;
  const type = element.tagName === "INPUT" ? input.type : "";
  if (
    IGNORED_INPUTS.test(type) ||
    input.disabled ||
    element.matches(":disabled") ||
    element.closest('[inert], [aria-disabled="true"]')
  )
    return false;
  if (
    element.matches("button") &&
    (element as HTMLButtonElement).type !== "button" &&
    (element as HTMLButtonElement).form
  )
    return false;
  if (CAPTCHA.test(`${input.name} ${element.id} ${element.className}`)) return false;
  if (element.closest('[role="search"], [role="listbox"], [role="menu"]')) return false;
  const drawnByWrapper = /^(radio|checkbox|file)$/.test(type);
  // A text box hidden from assistive technology is a trap for bots or a mirror of another control.
  if (!drawnByWrapper && element.closest('[aria-hidden="true"]')) return false;
  if (!isShown(element, drawnByWrapper)) return false;
  const isMenu = element.getAttribute("role") === "combobox";
  return !(input.readOnly && !isMenu);
}

/** What a radio button or tick box says next to it. */
function optionLabel(input: HTMLInputElement): string {
  const group = input.closest('[role="radiogroup"],fieldset,[role="group"]');
  const question = byIds(input, group?.getAttribute("aria-labelledby") ?? null);
  const named = byIds(input, input.getAttribute("aria-labelledby"))
    .filter((el) => !question.includes(el))
    .map((el) => readText(el));
  const text =
    named.join(" ").trim() ||
    [...(input.labels ?? [])]
      .map((label) => readText(label))
      .join(" ")
      .trim() ||
    input.getAttribute("aria-label")?.trim() ||
    "";
  if (text) return text.replace(/\s+/g, " ");
  const wrapper = parentOf(input);
  return (wrapper && readText(wrapper)) || input.value;
}

const boxesIn = (element: Element, type: string): HTMLInputElement[] =>
  [...element.querySelectorAll<HTMLInputElement>(`input[type="${type}"]`)].filter(usable);

function commonAncestor(elements: readonly Element[]): Element {
  let current = elements[0] as Element;
  while (!elements.every((element) => current.contains(element))) {
    current = parentOf(current) ?? current.ownerDocument.body;
  }
  return current;
}

/** The boxes that answer the same question as `input`. */
function groupOf(input: HTMLInputElement, area: Document | Element): HTMLInputElement[] {
  const root = input.getRootNode() as Document | ShadowRoot;
  const boundary = area instanceof Element && area.contains(input) ? area : root;
  const selector =
    '[role="radiogroup"], fieldset, .fb-dash-form-element, .jobs-easy-apply-form-element';
  const group = input.closest(selector);
  if (input.type === "radio" && group && boundary.contains(group)) {
    const boxes = boxesIn(group, "radio").filter((box) => box.closest(selector) === group);
    const names = new Set(boxes.map((box) => box.name));
    if (group.matches('[role="radiogroup"]') || names.size === 1 || names.size === boxes.length)
      return boxes;
    return boxes.filter((box) => box.name === input.name);
  }
  if (input.name) {
    const scope = input.form && boundary.contains(input.form) ? input.form : boundary;
    const same = [
      ...scope.querySelectorAll<HTMLInputElement>(
        `input[type="${input.type}"][name="${CSS.escape(input.name)}"]`,
      ),
    ].filter(usable);
    if (same.length > 1 || input.type === "radio") return same;
  }
  // No shared name: the group is the closest container that holds more than one box and nothing else.
  for (const parent of ancestors(input, 5)) {
    if (!boundary.contains(parent)) break;
    const others = [...parent.querySelectorAll(CONTROLS)].filter(
      (el) => (el as HTMLInputElement).type !== input.type && usable(el),
    );
    if (others.length > 0) break;
    const boxes = boxesIn(parent, input.type);
    if (boxes.length < 2) continue;
    if (input.type === "radio") return boxes;
    // Two tick boxes side by side may be two separate agreements, so a shared question is needed.
    const labels = new Set(boxes.flatMap((box) => [...(box.labels ?? [])]));
    const question = readText(parent, (el) => labels.has(el as HTMLLabelElement));
    // Whole sentences to tick are separate agreements, whatever box they share.
    if (boxes.some((box) => optionLabel(box).length > 90)) break;
    if (parent.matches('fieldset, [role="group"]') || question !== "") return boxes;
    let inside = parent;
    for (const above of ancestors(parent, 3)) {
      const controls = [...above.querySelectorAll(CONTROLS)].filter(usable);
      if (controls.length !== boxes.length) break;
      if (readText(above, (el) => el === inside) !== "") return boxes;
      inside = above;
    }
    break;
  }
  return [input];
}

const DATE_PART = { day: /^(day|dd)$/i, month: /^(month|mm)$/i, year: /^(year|yyyy)$/i };

/** The boxes of a date asked for as day, month and year, or `null` when it is something else. */
function datePartsIn(group: Element): DateParts | null {
  const inputs = [...group.querySelectorAll<HTMLInputElement>("input")].filter(usable);
  if (inputs.length < 2 || inputs.length > 3) return null;
  const parts: DateParts = {};
  for (const input of inputs) {
    const name = input.getAttribute("aria-label") || input.placeholder;
    const part = (["day", "month", "year"] as const).find((key) => DATE_PART[key].test(name));
    if (!part || parts[part]) return null;
    parts[part] = input;
  }
  return parts.year ? parts : null;
}

/** Workday's search boxes work like a drop-down list but do not say so. */
const isSearchList = (element: Element): boolean =>
  element.getAttribute("data-uxi-widget-type") === "selectinput";

/** Every question in that part of the page, in the order a person meets them. */
export function findWidgets(area: Document | Element): Widget[] {
  const widgets: Widget[] = [];
  const taken = new Set<Element>();
  for (const root of rootsOf(area)) {
    for (const group of root.querySelectorAll('[role="group"], fieldset')) {
      const parts = datePartsIn(group);
      if (!parts) continue;
      for (const input of Object.values(parts)) taken.add(input);
      widgets.push({ type: "date", element: group, parts });
    }

    // Yes/No drawn as a pair of toggle buttons (Ashby), sometimes over a hidden tick box.
    for (const group of root.querySelectorAll('[role="group"], [role="radiogroup"]')) {
      const buttons = [
        ...group.querySelectorAll<HTMLElement>(
          'button[aria-pressed], :is([role="radio"],[role="checkbox"]):not(input):not(:has(input))',
        ),
      ].filter(
        (button) =>
          button.closest('[role="group"],[role="radiogroup"]') === group &&
          usable(button) &&
          !button.matches('button:not([type="button"]), a[href]'),
      );
      if (buttons.length < 2 || isHidden(group)) continue;
      const many = buttons.every((button) => button.matches('[role="checkbox"]'));
      if (!many && buttons.some((button) => button.matches('[role="checkbox"]'))) continue;
      for (const button of buttons) taken.add(button);
      for (const mirror of group.querySelectorAll('input[type="checkbox"]'))
        if (isHidden(mirror)) taken.add(mirror);
      widgets.push({
        type: "options",
        element: group,
        many,
        options: buttons.map((element) => ({
          element,
          label:
            element.getAttribute("aria-label") ||
            byIds(element, element.getAttribute("aria-labelledby"))
              .map((el) => readText(el))
              .join(" ") ||
            element.innerText.trim().replace(/\s+/g, " "),
        })),
      });
    }

    for (const element of root.querySelectorAll<HTMLElement>(CONTROLS)) {
      if (taken.has(element) || !usable(element)) continue;
      taken.add(element);
      const input = element as HTMLInputElement;
      if (element.tagName === "SELECT") {
        widgets.push({ type: "select", element: element as HTMLSelectElement });
      } else if (
        element.tagName === "INPUT" &&
        (input.type === "radio" || input.type === "checkbox")
      ) {
        const boxes = groupOf(input, area);
        for (const box of boxes) taken.add(box);
        if (boxes.length === 1 && input.type === "checkbox") {
          widgets.push({ type: "check", element: input });
        } else {
          widgets.push({
            type: "options",
            element: commonAncestor(boxes),
            many: input.type === "checkbox",
            options: boxes.map((box) => ({ element: box, label: optionLabel(box) })),
          });
        }
      } else if (element.tagName === "INPUT" && input.type === "file") {
        widgets.push({ type: "file", element: input });
      } else if (
        element.getAttribute("role") === "combobox" ||
        element.tagName === "BUTTON" ||
        element.getAttribute("aria-autocomplete") === "list" ||
        isSearchList(element)
      ) {
        widgets.push({ type: "menu", element });
      } else if (element.isContentEditable) {
        widgets.push({ type: "rich", element });
      } else {
        widgets.push({ type: "text", element: element as HTMLInputElement });
      }
    }
  }
  const position = (a: Widget, b: Widget) =>
    a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_PRECEDING ? 1 : -1;
  return widgets.sort(position);
}
