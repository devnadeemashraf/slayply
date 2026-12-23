/** Lowercase words only, so "First Name *" and "first name" compare equal. */
export function plain(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}+#%]+/gu, " ")
    .trim();
}

export const words = (value: string): string[] => plain(value).split(" ").filter(Boolean);

export const squash = (value: string): string => value.replace(/\s+/g, " ").trim();

/** Collapses spaces but keeps line breaks. */
export const tidy = (value: string): string => value.replace(/[ \t]+/g, " ").trim();

export function clip(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return (space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd();
}
