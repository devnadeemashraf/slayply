/** What a form asks for, with the widget it uses left out: the page agent knows how to operate it. */
export type FieldKind =
  | "text"
  | "longtext"
  | "email"
  | "tel"
  | "url"
  | "number"
  | "date"
  /** Pick one: a dropdown, radio buttons, or Yes/No buttons. */
  | "choice"
  /** Pick any number. */
  | "choices"
  /** One box to tick. */
  | "check"
  | "file";

export type FormField = {
  /** Stable while the page stays open: frame number and field number. */
  ref: string;
  kind: FieldKind;
  label: string;
  /** No human-readable question. Never write from a generated DOM id. */
  missingLabel?: boolean;
  help: string;
  /** The choices as shown. Empty for a list that only appears while typing (`search`). */
  options: string[];
  search: boolean;
  required: boolean;
  maxChars: number | null;
  /** The page's own names for the field (`name`, `id`, `autocomplete`), used when a label is vague. */
  hint: string;
  /** Already has a value. The value itself is never read. */
  filled: boolean;
};

export type PageScan = {
  url: string;
  title: string;
  /** What the reader sees: the job description when it is on the page. */
  text: string;
  /** Raw `application/ld+json` blocks. */
  jsonLd: string[];
  siteName: string;
  fields: FormField[];
  /** Origins of embedded application forms the extension may not read yet. */
  lockedFrames: string[];
};

export type FillValue =
  | { type: "text"; text: string }
  | { type: "choose"; options: string[] }
  | { type: "check"; on: boolean }
  | { type: "file" };

/** Enough of a form to be worth filling, as opposed to a newsletter or search box. */
export function isApplicationForm(fields: readonly FormField[]): boolean {
  const text = fields.map((field) => `${field.label} ${field.hint}`.toLowerCase());
  const has = (pattern: RegExp) => text.some((entry) => pattern.test(entry));
  const hasFile = fields.some((field) => field.kind === "file");
  return fields.length >= 3 && has(/e-?mail/) && (hasFile || has(/\bname\b/)) && !has(/password/);
}
