/** Small DOM helpers shared by the reader and the filler. No state, no knowledge of any site. */

export const CONTROLS =
  'input, textarea, select, [contenteditable="true"], [contenteditable="plaintext-only"], [contenteditable=""], button[aria-haspopup="listbox"], [role="combobox"]:not(input)';

const SKIP_TEXT = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "TEMPLATE",
  "SVG",
  "SELECT",
  "TEXTAREA",
  "INPUT",
  "BUTTON",
  "IFRAME",
]);
const BLOCK =
  /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|BR|DD|DIV|DL|DT|FIELDSET|FIGURE|FOOTER|FORM|H[1-6]|HEADER|HR|LEGEND|LI|MAIN|OL|P|PRE|SECTION|TABLE|TR|UL)$/;

export const tidyText = (value: string): string =>
  value
    .split("\n")
    .map((line) =>
      line
        .replace(/[\u200b-\u200d\ufeff]/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

export function isHidden(element: Element): boolean {
  const view = element.ownerDocument.defaultView;
  const style = view?.getComputedStyle(element);
  return style?.display === "none" || style?.visibility === "hidden";
}

/** Text a person would read inside `root`, without form controls, menus or anything in `skip`. */
export function readText(root: Element, skip?: (element: Element) => boolean): string {
  let text = "";
  let visited = 0;
  const visit = (node: Node): void => {
    if (++visited > 40_000) return;
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.nodeValue ?? "";
      return;
    }
    if (!(node instanceof Element)) return;
    if (
      SKIP_TEXT.has(node.tagName.toUpperCase()) ||
      node.hasAttribute("contenteditable") ||
      skip?.(node)
    )
      return;
    if (/^(listbox|option|alert|status|tooltip)$/.test(node.getAttribute("role") ?? "")) return;
    if (isHidden(node)) return;
    // LinkedIn repeats visible labels for screen readers. Keep standalone accessible labels.
    if (
      node.classList.contains("visually-hidden") &&
      node.previousElementSibling?.matches('[aria-hidden="true"]') &&
      node.textContent?.trim() === node.previousElementSibling.textContent?.trim()
    )
      return;
    const block = BLOCK.test(node.tagName);
    if (block) text += "\n";
    for (const child of node.childNodes) visit(child);
    if (block) text += "\n";
  };
  visit(root);
  return tidyText(text);
}

/** A part of the page and every open shadow root inside it. */
export function rootsOf(area: Document | Element): (Document | Element | ShadowRoot)[] {
  const roots: (Document | Element | ShadowRoot)[] = [area];
  for (let i = 0; i < roots.length && roots.length < 200; i++) {
    for (const element of roots[i]?.querySelectorAll("*") ?? []) {
      if (element.shadowRoot) roots.push(element.shadowRoot);
    }
  }
  return roots;
}

/** The element's parent, stepping out of a shadow root when it reaches the top of one. */
export function parentOf(element: Element): Element | null {
  if (element.parentElement) return element.parentElement;
  const root = element.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
}

export function* ancestors(element: Element, limit = 8): Generator<Element> {
  let current = parentOf(element);
  for (let i = 0; current && current.tagName !== "BODY" && i < limit; i++) {
    yield current;
    current = parentOf(current);
  }
}

export function byIds(from: Element, ids: string | null): Element[] {
  const root = from.getRootNode() as Document | ShadowRoot;
  return (ids ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((id) => root.getElementById(id) ?? []);
}

export const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** Polls until `read` returns something, or gives up and returns `null`. */
export async function until<T>(read: () => T | null, ms: number): Promise<T | null> {
  const deadline = Date.now() + ms;
  for (;;) {
    const value = read();
    if (value !== null) return value;
    if (Date.now() >= deadline) return null;
    await wait(40);
  }
}

export function press(element: Element): void {
  const options = { bubbles: true, cancelable: true, composed: true, button: 0 };
  element.dispatchEvent(new PointerEvent("pointerdown", { ...options, pointerType: "mouse" }));
  element.dispatchEvent(new MouseEvent("mousedown", options));
  if (element instanceof HTMLElement) element.focus({ preventScroll: true });
  element.dispatchEvent(new PointerEvent("pointerup", { ...options, pointerType: "mouse" }));
  element.dispatchEvent(new MouseEvent("mouseup", options));
  (element as HTMLElement).click?.();
}

export function key(element: Element, name: string): void {
  for (const type of ["keydown", "keyup"]) {
    element.dispatchEvent(
      new KeyboardEvent(type, { key: name, code: name, bubbles: true, cancelable: true }),
    );
  }
}

/**
 * Types into a field the way frameworks expect: through the browser's own setter, so React and
 * others see a real change, followed by the events a keyboard would cause.
 */
export function typeInto(element: HTMLInputElement | HTMLTextAreaElement, text: string): void {
  const view = element.ownerDocument.defaultView ?? window;
  const proto =
    element.tagName === "TEXTAREA"
      ? view.HTMLTextAreaElement.prototype
      : view.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(element, text);
  element.dispatchEvent(
    new InputEvent("input", { bubbles: true, composed: true, inputType: "insertText", data: text }),
  );
}
