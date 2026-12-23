/** "auto" follows the system's light or dark setting. */
export const THEMES = ["auto", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export const DEFAULT_THEME: Theme = "auto";

export const isTheme = (value: unknown): value is Theme => THEMES.some((theme) => theme === value);
