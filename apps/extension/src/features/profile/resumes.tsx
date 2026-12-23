import type { StoredResume } from "@slayply/core";
import { Button } from "@slayply/ui";
import { useCallback, useRef, useState } from "react";
import { ConfirmButton, Problem } from "../../panel/parts.js";
import { dataChanged, useAction, usePanel, useStored } from "../../panel/services.js";
import { describeMerge, keepResume, readIntoProfile } from "./import-resume.js";

/** Pick a PDF: it is saved on the device, then read into the profile. */
export function ResumePicker({
  children,
  onDone,
}: {
  children: string;
  onDone?: (message: string) => void;
}) {
  const { services } = usePanel();
  const { run, error } = useAction();
  const [stage, setStage] = useState<"" | "Saving" | "Reading your resume">("");
  const [pause, setPause] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const add = async (file: File) => {
    await run(async () => {
      setStage("Saving");
      const id = await keepResume(services, file);
      // Saved whatever happens next, so a failed reading never means picking the file again.
      dataChanged();
      setStage("Reading your resume");
      onDone?.(describeMerge(await readIntoProfile(services, id, setPause)));
    });
    setStage("");
  };
  return (
    <>
      <div className="actions">
        <Button look="primary" disabled={stage !== ""} onClick={() => input.current?.click()}>
          {stage || children}
        </Button>
        <input
          ref={input}
          hidden
          type="file"
          accept="application/pdf,.pdf"
          aria-label="Resume PDF"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void add(file);
          }}
        />
      </div>
      {pause && <p role="status">{pause}</p>}
      {error && <Problem>{error}</Problem>}
    </>
  );
}

function ResumeLine({
  resume,
  hasFile,
  used,
  onDone,
}: {
  resume: StoredResume;
  hasFile: boolean;
  used: boolean;
  onDone: (message: string) => void;
}) {
  const { services } = usePanel();
  const { run, busy, error } = useAction();
  const [pause, setPause] = useState<string | null>(null);
  const added = new Date(resume.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" });
  return (
    <li className="row">
      <p>
        <strong>{resume.name}</strong>
      </p>
      <p className="aside">
        {used && hasFile ? "Attached to forms. " : ""}Added {added}.
        {!hasFile && " Only its text was saved, so add the PDF again to attach it."}
      </p>
      <div className="actions">
        {!used && (
          <Button onClick={() => void run(() => services.settings.set({ resumeId: resume.id }))}>
            Use this one
          </Button>
        )}
        <Button
          look="quiet"
          disabled={busy}
          onClick={() =>
            void run(async () =>
              onDone(describeMerge(await readIntoProfile(services, resume.id, setPause))),
            )
          }
        >
          {busy ? "Reading" : "Read it again"}
        </Button>
        <ConfirmButton
          confirm="Delete it"
          onConfirm={() => void run(() => services.resumes.remove(resume.id))}
        >
          Delete
        </ConfirmButton>
      </div>
      {pause && <p role="status">{pause}</p>}
      {error && <Problem>{error}</Problem>}
    </li>
  );
}

export function Resumes() {
  const { services, settings } = usePanel();
  const load = useCallback(async () => {
    const resumes = await services.resumes.list();
    const files = await Promise.all(resumes.map(({ id }) => services.resumes.file(id)));
    return resumes.map((resume, index) => ({ resume, hasFile: files[index] !== null }));
  }, [services]);
  const { data, error } = useStored(load);
  const [message, setMessage] = useState("");
  const used = data?.find(({ resume }) => resume.id === settings.resumeId) ?? data?.[0];
  return (
    <section className="block">
      <h2>Resume</h2>
      {data?.length === 0 && (
        <p>
          Add your resume as a PDF. Slayply fills in your profile from it and attaches it to forms.
        </p>
      )}
      {error && <Problem>{error}</Problem>}
      {data && data.length > 0 && (
        <ul className="rows">
          {data.map(({ resume, hasFile }) => (
            <ResumeLine
              key={resume.id}
              resume={resume}
              hasFile={hasFile}
              used={resume.id === used?.resume.id}
              onDone={setMessage}
            />
          ))}
        </ul>
      )}
      <ResumePicker onDone={setMessage}>
        {data?.length ? "Add another resume" : "Add resume"}
      </ResumePicker>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
