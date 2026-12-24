import { QUESTIONNAIRE } from "@slayply/core";
import { expect, it } from "vitest";
import { neighboursOf, SECTION_GROUPS } from "./sections.js";

it("puts every section of the questionnaire in one group, once", () => {
  const ids = SECTION_GROUPS.flatMap((group) => group.ids);
  expect([...ids].sort()).toEqual(QUESTIONNAIRE.map(({ id }) => id).sort());
});

it("leads from the first section to the last and stops there", () => {
  expect(neighboursOf("profile")).toMatchObject({ previous: undefined, next: { id: "private" } });
  expect(neighboursOf("private").next?.id).toBe("experience");
  expect(neighboursOf("neverClaim").next).toBeUndefined();
});
