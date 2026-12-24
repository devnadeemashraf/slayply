import { QUESTIONNAIRE, type SectionId } from "@slayply/core";

/** The questionnaire as pages of the profile: what goes together, in the order to fill it in. */
export const SECTION_GROUPS: { title: string; ids: SectionId[] }[] = [
  { title: "Who you are", ids: ["profile", "private"] },
  { title: "What you've done", ids: ["experience", "projects", "education", "skills", "stories"] },
  { title: "What you want", ids: ["targets", "canned"] },
  { title: "How it writes", ids: ["voice", "neverClaim"] },
];
const ORDER = SECTION_GROUPS.flatMap(({ ids }) => ids);

export const sectionOf = (id: string) => QUESTIONNAIRE.find((section) => section.id === id);

export function neighboursOf(id: SectionId) {
  const at = ORDER.indexOf(id);
  const get = (index: number) => sectionOf(ORDER[index] ?? "");
  return { previous: get(at - 1), next: get(at + 1) };
}
