/** Written by the background script when the toolbar icon is clicked, and read by the panel. */
export const postingKey = (tabId: number) => "slayply:posting:" + tabId;
export const CLICK_KEY = "slayply:click";
export type Click = { tabId: number; windowId: number; at: number };

export const isClick = (value: unknown): value is Click =>
  typeof value === "object" && value !== null && "tabId" in value && "at" in value;
