import { z } from "zod";
import type { FormField } from "./form.js";
import { clip, plain } from "./text.js";
import type { Topic } from "./topics.js";

/** An answer the person gave once and wants reused. It stays on the device and is never sent to the AI. */
export const savedAnswerSchema = z.strictObject({
  key: z.string().min(1).max(400),
  /** The question as they saw it, shown in the list of saved answers. */
  label: z.string().max(1000),
  /** What they typed or picked; more than one only for a "choose all that apply" question. */
  values: z.array(z.string().max(5000)).min(1).max(50),
  updatedAt: z.iso.datetime(),
});
export type SavedAnswer = z.infer<typeof savedAnswerSchema>;

/**
 * Where an answer is remembered. Work permission and pay are kept per country, because "yes" or an
 * amount in one country is wrong in another; with no known country the person is asked again.
 * An agreement is kept by its exact wording, so a new wording is always read first.
 */
export function savedKey(
  topic: Topic,
  field: Pick<FormField, "label">,
  place: { country: string | null; company: string },
): string | null {
  if (topic === "workAuthorized" || topic === "sponsorship" || topic === "salary") {
    return place.country === null ? null : `${topic}:${place.country}`;
  }
  if (topic === "workedHereBefore") {
    return place.company.trim() === "" ? null : `${topic}:${plain(place.company)}`;
  }
  if (topic === "consent" || topic === "question" || topic === "otherFile") {
    const company = plain(place.company);
    const label = plain(field.label);
    return `${topic}:${clip(company ? label.replaceAll(company, "company") : label, 300)}`;
  }
  return topic;
}
