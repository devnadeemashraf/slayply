import { contactIn, emptyAnswers, mergeResume, type ResumeMerge, readResume } from "@slayply/core";
import { connect } from "../../ai/ask.js";
import { explainFailure, explainWait } from "../../ai/provider.js";
import type { Services } from "../../panel/services.js";
import { describeExtractFailure, extractResumeText, type PdfSource } from "./pdf-extract.js";
import { loadPdfjs } from "./pdf-loader.js";

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  // In slices, because a whole file would be too many arguments for one call.
  for (let at = 0; at < bytes.length; at += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return btoa(binary);
}

/** Saves the PDF and its text on the device, and makes it the one attached to forms. */
export async function keepResume(
  services: Services,
  file: PdfSource & { name: string },
): Promise<string> {
  const read = await extractResumeText(file, loadPdfjs);
  if (!read.ok) throw new Error(describeExtractFailure(read.reason));
  const { id } = await services.resumes.add({
    name: file.name,
    text: read.text,
    pageCount: read.pageCount,
    truncated: read.truncated,
    base64: toBase64(read.bytes),
  });
  await services.settings.set({ resumeId: id });
  return id;
}

/** Has the AI read a saved resume, and adds what it says to the profile without changing answers. */
export async function readIntoProfile(
  services: Services,
  id: string,
  signal: AbortSignal,
  onWait: (why: string | null) => void,
): Promise<ResumeMerge> {
  const resume = (await services.resumes.list()).find((entry) => entry.id === id);
  if (!resume) throw new Error("That resume is no longer saved.");
  const stored = await services.resumes.file(id);
  const bytes = stored && Uint8Array.from(atob(stored.base64), (char) => char.charCodeAt(0));
  const again =
    bytes &&
    (await extractResumeText(
      { size: bytes.length, arrayBuffer: async () => bytes.buffer as ArrayBuffer },
      loadPdfjs,
    ));
  const contact = contactIn(resume.text, again?.ok ? again.links : []);

  const settings = await services.settings.load();
  try {
    // No time limit of its own: a slow model is still working until it goes silent.
    const ask = await connect(settings, signal, (ms) =>
      onWait(ms === null ? null : explainWait(ms, settings.provider)),
    );
    const read = await readResume(resume.text, ask);
    signal.throwIfAborted();
    const merged = mergeResume(
      (await services.answers.load()) ?? emptyAnswers(),
      read,
      contact,
      resume.text,
    );
    await services.answers.save(merged.answers);
    return merged;
  } catch (error) {
    throw new Error(explainFailure(error, settings.provider), { cause: error });
  }
}

const count = (many: number, one: string, more: string) =>
  many === 0 ? [] : [`${many} ${many === 1 ? one : more}`];

/** "Added 3 jobs and 12 skills." */
export function describeMerge({ added, dropped }: ResumeMerge): string {
  const parts = [
    ...count(added.experience, "job", "jobs"),
    ...count(added.projects, "project", "projects"),
    ...count(added.education, "education entry", "education entries"),
    ...count(added.skills, "skill", "skills"),
  ];
  const last = parts.pop();
  const list = last && (parts.length > 0 ? `${parts.join(", ")} and ${last}` : last);
  const start = list ? `Added ${list}.` : "Nothing new to add.";
  return dropped.length > 0
    ? `${start} Left out ${dropped.length} the AI got wrong: ${dropped.slice(0, 3).join("; ")}.`
    : start;
}
