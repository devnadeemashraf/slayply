import { ancestors, byIds, CONTROLS, isHidden, parentOf, readText, rootsOf } from "./dom.js";

/** One question on the form and the elements that answer it. */
export type Widget =
  | { type: "text"; element: HTMLInputElement | HTMLTextAreaElement }
  | { type: "rich"; element: HTMLElement }
  | { type: "select"; element: HTMLSelectElement }
  | { type: "menu"; element: HTMLElement }
  | { type: "options"; element: Element; many: boolean; options: Option[] }
  | { type: "check"; element: HTMLInputElement }
  | { type: "file"; element: HTMLInputElement };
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
  if (IGNORED_INPUTS.test(type) || input.disabled) return false;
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
  const named = byIds(input, input.getAttribute("aria-labelledby")).map((el) => readText(el));
  const text =
    named.join(" ").trim() ||
    [...(input.labels ?? [])]
      .map((label) => readText(label))
      .join(" ")
      .trim() ||
    input.getAttribute("aria-label")?.trim() ||
    "";
  if (text) return text;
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
function groupOf(input: HTMLInputElement): HTMLInputElement[] {
  const root = input.getRootNode() as Document | ShadowRoot;
  if (input.name) {
    const scope = input.form ?? root;
    const same = [
      ...scope.querySelectorAll<HTMLInputElement>(
        `input[type="${input.type}"][name="${CSS.escape(input.name)}"]`,
      ),
    ].filter(usable);
    if (same.length > 1 || input.type === "radio") return same;
  }
  // No shared name: the group is the closest container that holds more than one box and nothing else.
  for (const parent of ancestors(input, 5)) {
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

/** Every question on the page, in the order a person meets them. */
export function findWidgets(doc: Document): Widget[] {
  const widgets: Widget[] = [];
  const taken = new Set<Element>();
  for (const root of rootsOf(doc)) {
    // Yes/No drawn as a pair of toggle buttons (Ashby), sometimes over a hidden tick box.
    for (const group of root.querySelectorAll('[role="group"], [role="radiogroup"]')) {
      const buttons = [
        ...group.querySelectorAll<HTMLElement>(
          'button[aria-pressed], [role="radio"]:not(:has(input))',
        ),
      ];
      if (buttons.length < 2 || isHidden(group)) continue;
      for (const element of group.querySelectorAll("input, button")) taken.add(element);
      widgets.push({
        type: "options",
        element: group,
        many: false,
        options: buttons.map((element) => ({
          element,
          label: element.innerText.trim() || element.getAttribute("aria-label") || "",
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
        const boxes = groupOf(input);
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
        element.getAttribute("aria-autocomplete") === "list"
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
