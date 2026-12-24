import type { StoredResume } from "@slayply/core";
import { Button, Icon, Skeleton } from "@slayply/ui";
import { useCallback, useEffect, useRef } from "react";
import { useNav } from "../../panel/nav.js";
import { ConfirmButton, Good, Problem, Screen, Working } from "../../panel/parts.js";
import { useAction, useKeptFocus, usePanel, useStored } from "../../panel/services.js";
import { useToast } from "../../panel/toast.js";
import { resumeReader, useResumeReader, workOf } from "./resume-reader.js";

/** What is happening to a resume right now, or how the last one went. */
function ReaderStatus() {
  const { busy, pause, found, error, inSettings } = useResumeReader();
  const { go } = useNav();
  if (busy) {
    return (
      <Working since={busy.since} note={pause} onCancel={resumeReader.cancel}>
        {busy.stage === "saving" ? `Saving ${busy.name}` : `Reading ${busy.name}`}
      </Working>
    );
  }
  if (error) {
    return (
      <Problem>
        <p>{error}</p>
        {inSettings && <Button onClick={() => go("settings", "ai")}>Open AI settings</Button>}
      </Problem>
    );
  }
  return found ? <Good>{found}</Good> : null;
}

/** Pick or drop a PDF: it is saved on the device, then read into the profile. */
export function ResumePicker({ again }: { again: boolean }) {
  const { services } = usePanel();
  const { busy } = useResumeReader();
  const input = useRef<HTMLInputElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  const add = (file: File | undefined) => {
    if (file) void resumeReader.add(workOf(services), file);
  };
  const picker = useKeptFocus<HTMLDivElement>(busy !== null);
  if (busy) {
    return (
      <div key="busy" className="picker" ref={picker} tabIndex={-1}>
        <ReaderStatus />
      </div>
    );
  }
  return (
    <div key="pick" className="stack picker" ref={picker} tabIndex={-1}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: dropping is an extra; the button does the same */}
      <div
        ref={zone}
        className="drop"
        onDragOver={(event) => {
          event.preventDefault();
          zone.current?.setAttribute("data-over", "");
        }}
        onDragLeave={() => zone.current?.removeAttribute("data-over")}
        onDrop={(event) => {
          event.preventDefault();
          zone.current?.removeAttribute("data-over");
          add(event.dataTransfer.files[0]);
        }}
      >
        <Icon name="file" size={28} />
        <Button look={again ? undefined : "primary"} onClick={() => input.current?.click()}>
          {again ? "Add another resume" : "Add resume"}
        </Button>
        <p className="aside">Or drop it here. A PDF with text you can select.</p>
        <input
          ref={input}
          hidden
          type="file"
          accept="application/pdf,.pdf"
          aria-label="Resume PDF"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            add(file);
          }}
        />
      </div>
      <ReaderStatus />
    </div>
  );
}

function ResumeLine({
  resume,
  hasFile,
  used,
}: {
  resume: StoredResume;
  hasFile: boolean;
  used: boolean;
}) {
  const { services } = usePanel();
  const { run, busy, error } = useAction();
  const reader = useResumeReader();
  const toast = useToast();
  const added = new Date(resume.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" });
  return (
    <li className="row">
      <div className="resume-line">
        <Icon name="file" size={20} />
        <strong>{resume.name}</strong>
        {used && hasFile && <span className="pill">In use</span>}
      </div>
      <p className="aside">
        Added {added}.{!hasFile && " Only its text was saved, so add the PDF again to attach it."}
      </p>
      <div className="actions">
        {!used && (
          <Button
            busy={busy}
            onClick={() =>
              void run(() => services.settings.set({ resumeId: resume.id })).then(
                (ok) => ok && toast(`Forms now get ${resume.name}`),
              )
            }
          >
            Use this one
          </Button>
        )}
        <Button
          look="quiet"
          icon="refresh"
          disabled={reader.busy !== null}
          onClick={() => void resumeReader.again(workOf(services), resume.id, resume.name)}
        >
          Read it again
        </Button>
        <ConfirmButton
          confirm="Delete it"
          busy={busy}
          disabled={reader.busy !== null}
          onConfirm={() =>
            void run(() => services.resumes.remove(resume.id)).then(
              (ok) => ok && toast("Resume deleted"),
            )
          }
        >
          Delete
        </ConfirmButton>
      </div>
      {error && <Problem>{error}</Problem>}
    </li>
  );
}

export function ResumesScreen({ onBack }: { onBack: () => void }) {
  const { services, settings } = usePanel();
  const load = useCallback(async () => {
    const resumes = await services.resumes.list();
    const files = await Promise.all(resumes.map(({ id }) => services.resumes.file(id)));
    return resumes.map((resume, index) => ({ resume, hasFile: files[index] !== null }));
  }, [services]);
  const { data, error } = useStored(load);
  const used = data?.find(({ resume }) => resume.id === settings.resumeId) ?? data?.[0];
  return (
    <Screen
      title="Resume"
      lead="It fills in your profile, and the one in use gets attached to forms."
      onBack={onBack}
      backTo="Profile"
    >
      <section className="block">
        {error && <Problem>{error}</Problem>}
        {!data && !error && <Skeleton rows={2} />}
        {data && data.length > 0 && (
          <ul className="rows">
            {data.map(({ resume, hasFile }) => (
              <ResumeLine
                key={resume.id}
                resume={resume}
                hasFile={hasFile}
                used={resume.id === used?.resume.id}
              />
            ))}
          </ul>
        )}
        {data && <ResumePicker again={data.length > 0} />}
      </section>
    </Screen>
  );
}

/** Says how a resume went to someone who has gone to another screen meanwhile. */
export function ResumeNews({ watching }: { watching: boolean }) {
  const { found, error } = useResumeReader();
  const toast = useToast();
  const seen = useRef(watching);
  seen.current = watching;
  // News from before this was on screen, such as during setup, has been read there.
  const old = useRef(found ?? error);
  useEffect(() => {
    if (seen.current || (found ?? error) === old.current) return;
    old.current = null;
    if (found) toast(`Resume read. ${found}`);
    else if (error) toast("Your resume couldn't be read. Profile, Resume has the details.");
  }, [found, error, toast]);
  return null;
}
