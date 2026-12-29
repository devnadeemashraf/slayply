import { isPlaceholder } from "@slayply/core";
import { ancestors, byIds, isHidden, key, press, rootsOf, typeInto, until, wait } from "./dom.js";

/**
 * Drop-down lists built from ordinary elements (react-select, Ashby, Workable, Workday). They all
 * follow the same accessibility pattern: a combobox or button that opens a list of options.
 */

const isInput = (element: Element): element is HTMLInputElement => element.tagName === "INPUT";
const canType = (element: Element): boolean => isInput(element) && !element.readOnly;
const textOf = (element: Element): string =>
  ((element as HTMLElement).innerText ?? element.textContent ?? "").replace(/\s+/g, " ").trim();

function optionsFor(menu: HTMLElement): HTMLElement[] {
  const owned = byIds(
    menu,
    `${menu.getAttribute("aria-controls") ?? ""} ${menu.getAttribute("aria-owns") ?? ""}`,
  );
  const lists =
    owned.length > 0
      ? owned
      : rootsOf(menu.ownerDocument).flatMap((root) => [
          ...root.querySelectorAll('[role="listbox"]'),
        ]);
  return lists
    .filter(
      (list) => !isHidden(list) && !list.closest('.iti,[inert],[hidden],[aria-hidden="true"]'),
    )
    .flatMap((list) => [...list.querySelectorAll<HTMLElement>('[role="option"]')])
    .filter(
      (option) =>
        !isHidden(option) &&
        option.getClientRects().length > 0 &&
        !option.matches('a[href],button:not([type="button"]),[aria-hidden="true"]') &&
        option.getAttribute("aria-disabled") !== "true" &&
        textOf(option) !== "",
    );
}

/** What the page reacts to when a person opens the list: the drawn box, not the tiny input in it. */
function handleOf(menu: HTMLElement): Element {
  if (!isInput(menu)) return menu;
  for (const parent of ancestors(menu, 5)) {
    if (/control\b/.test(parent.getAttribute("class") ?? "")) return parent;
  }
  return menu;
}

async function open(menu: HTMLElement, ms: number): Promise<HTMLElement[]> {
  const already = optionsFor(menu);
  if (menu.getAttribute("aria-expanded") === "true" && already.length > 0) return already;
  press(handleOf(menu));
  if (document.activeElement !== menu) menu.focus({ preventScroll: true });
  const found = await until(() => {
    const options = optionsFor(menu);
    return options.length > 0 ? options : null;
  }, ms);
  if (found) return found;
  if (menu.getAttribute("aria-expanded") !== "true") key(menu, "ArrowDown");
  return (await until(() => (optionsFor(menu).length > 0 ? optionsFor(menu) : null), 250)) ?? [];
}

async function close(menu: HTMLElement): Promise<void> {
  if (menu.getAttribute("aria-expanded") === "true") key(menu, "Escape");
  await wait(20);
  if (menu.getAttribute("aria-expanded") === "true") press(handleOf(menu));
  menu.blur();
}

/** Opens the list, reads it and closes it again. Empty when options only appear while typing. */
export async function readMenu(menu: HTMLElement): Promise<string[]> {
  let options: string[] = [];
  try {
    options = (await open(menu, 650)).map(textOf);
    // Some lists render a first batch while the remaining choices load.
    if (options.length) {
      let changed = Date.now();
      await until(() => {
        const current = optionsFor(menu).map(textOf);
        if (current.join("\n") !== options.join("\n")) {
          changed = Date.now();
          options = current;
        }
        return Date.now() - changed >= 120 && !menu.matches('[aria-busy="true"]') ? true : null;
      }, 800);
    }
  } finally {
    await close(menu);
  }
  // A list that is searched by typing opens on suggestions or categories, not on its options.
  if (menu.dataset.uxiWidgetType === "selectinput") return [];
  return [...new Set(options)].filter((option) => !isPlaceholder(option)).slice(0, 400);
}

/** What the list currently shows as chosen, or an empty string. */
export function chosenIn(menu: HTMLElement): string {
  if (isInput(menu) && menu.value.trim() !== "") return menu.value.trim();
  if (!isInput(menu)) {
    const text = textOf(menu);
    return /^(select|choose|please select|none selected|pick)\b/i.test(text) ? "" : text;
  }
  const box = menu.closest('[data-automation-id="multiSelectContainer"]') ?? handleOf(menu);
  const values = box.querySelectorAll(
    '[class*="singleValue"], [class*="single-value"], [class*="multiValue"], [class*="multi-value"], [data-automation-id="selectedItem"]',
  );
  return [...values].map(textOf).join(", ");
}

export const menuCanSearch = canType;

/** Picks one option. `match` decides which of the texts on show means the wanted one. */
export async function chooseInMenu(
  menu: HTMLElement,
  wanted: string,
  match: (wanted: string, options: string[]) => string | null,
): Promise<boolean> {
  const pick = (options: HTMLElement[]): HTMLElement | null => {
    const text = match(wanted, options.map(textOf));
    return options.find((option) => textOf(option) === text) ?? null;
  };
  let option = pick(await open(menu, 600));
  if (!option && canType(menu)) {
    // Search with less and less: "Pune, India" may only be found as "Pune".
    for (const query of new Set([wanted, wanted.split(",")[0]?.trim() ?? wanted])) {
      typeInto(menu as HTMLInputElement, query);
      await wait(150);
      option = await until(() => pick(optionsFor(menu)), 700);
      // Some only search once Enter is pressed. Enter in a one-line form field may also submit a
      // form, so it is kept to lists that say how they work.
      if (!option && menu.dataset.uxiWidgetType === "selectinput") key(menu, "Enter");
      option ??= await until(() => pick(optionsFor(menu)), 1800);
      if (option) break;
    }
  }
  if (!option) {
    if (isInput(menu) && canType(menu) && menu.value !== "") typeInto(menu, "");
    await close(menu);
    return false;
  }
  const text = textOf(option);
  option.scrollIntoView({ block: "nearest" });
  press(option);
  const done = await until(() => {
    const now = chosenIn(menu);
    return now !== "" && (now.includes(text) || text.includes(now)) ? now : null;
  }, 1000);
  if (menu.getAttribute("aria-expanded") === "true") await close(menu);
  return done !== null;
}

export async function clearMenu(menu: HTMLElement): Promise<void> {
  const box = menu.closest('[data-automation-id="multiSelectContainer"]') ?? handleOf(menu);
  const clear = box.querySelector<HTMLElement>(
    '[class*="clear"], [aria-label*="clear" i], [data-automation-id="DELETE_charm"]',
  );
  if (clear) press(clear);
  else if (canType(menu)) {
    typeInto(menu as HTMLInputElement, "");
    key(menu, "Backspace");
  }
  await close(menu);
}
