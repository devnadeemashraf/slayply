import { JOB_STATUSES, type JobRecord, type JobStatus } from "@slayply/core";
import { Icon, Segments, SelectField, Skeleton, TextArea, TextField } from "@slayply/ui";
import { useEffect, useRef, useState } from "react";
import { useNav } from "../../panel/nav.js";
import { Album, ConfirmButton, CopyButton, More, Problem, Screen } from "../../panel/parts.js";
import { useAction, usePanel, useStored } from "../../panel/services.js";
import { useToast } from "../../panel/toast.js";
import { headline, pickJobs, type Sort } from "./pick-jobs.js";

const WORDS: Record<JobStatus, string> = {
  saved: "Not sent yet",
  applied: "Applied",
  interviewing: "Interviewing",
  rejected: "Rejected, their loss",
  offer: "Offer, let's go",
};
const SHORT: Record<JobStatus, string> = { ...WORDS, rejected: "Rejected", offer: "Offer" };
/** Searching a handful of jobs is slower than looking at them. */
const SEARCH_FROM = 6;

const dayOf = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });
const placeOf = ({ company, location }: JobRecord) =>
  [company, location].filter(Boolean).join(", ");

function StatusField({ job, hideLabel = false }: { job: JobRecord; hideLabel?: boolean }) {
  const { services } = usePanel();
  const { run, error } = useAction();
  const toast = useToast();
  const label = `Status of ${job.title}`;
  return (
    <>
      <SelectField
        label={hideLabel ? <span className="unseen">{label}</span> : "Where it's at"}
        {...(hideLabel ? {} : { "aria-label": label })}
        value={job.status}
        onChange={(event) => {
          const status = event.target.value as JobStatus;
          void run(() => services.jobs.setStatus(job.id, status)).then(
            (ok) => ok && toast(`Moved to ${SHORT[status]}`),
          );
        }}
      >
        {JOB_STATUSES.map((status) => (
          <option key={status} value={status}>
            {WORDS[status]}
          </option>
        ))}
      </SelectField>
      {error && <Problem>{error}</Problem>}
    </>
  );
}

function JobLine({ job, onOpen }: { job: JobRecord; onOpen: () => void }) {
  return (
    <li className="job-row">
      <button type="button" className="go" onClick={onOpen}>
        <span className="go-words">
          <span className="go-title">{job.title}</span>
          <span className="aside">
            {[placeOf(job), dayOf(job.updatedAt)].filter(Boolean).join(". ")}
          </span>
        </span>
        <Icon name="next" />
      </button>
      <div className="job-row-line">
        <StatusField job={job} hideLabel />
        {job.score !== undefined && <span className="score">{job.score} of 100 match</span>}
      </div>
    </li>
  );
}

const SAVE_NOTES_MS = 600;

function Notes({ job }: { job: JobRecord }) {
  const { services } = usePanel();
  const { run, busy, error } = useAction();
  const [notes, setNotes] = useState(job.notes ?? "");
  const [saved, setSaved] = useState(true);
  const latest = useRef(notes);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const save = useRef(async () => undefined as undefined | boolean);
  save.current = async () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const text = latest.current;
    const ok = await run(() => services.jobs.setNotes(job.id, text));
    if (ok && latest.current === text) setSaved(true);
    return ok;
  };
  // Leaving the screen must not lose the last words typed.
  useEffect(
    () => () => {
      if (timer.current !== undefined) void save.current();
    },
    [],
  );
  return (
    <TextArea
      label="Notes"
      hint={
        busy || !saved
          ? "Saving"
          : notes
            ? "Saved"
            : "Who you spoke to, what to ask, when to chase."
      }
      value={notes}
      maxLength={5000}
      error={error}
      onChange={(event) => {
        setNotes(event.target.value);
        latest.current = event.target.value;
        setSaved(false);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => void save.current(), SAVE_NOTES_MS);
      }}
    />
  );
}

function JobScreen({ job, onBack }: { job: JobRecord; onBack: () => void }) {
  const { services } = usePanel();
  const { run, busy, error } = useAction();
  const toast = useToast();
  return (
    <Screen
      title={job.title}
      onBack={onBack}
      backTo="Jobs"
      lead={[placeOf(job), job.salary].filter(Boolean).join(". ")}
      foot={
        <>
          <ConfirmButton
            confirm="Delete it"
            busy={busy}
            onConfirm={() =>
              void run(() => services.jobs.remove(job.id)).then((ok) => {
                if (!ok) return;
                onBack();
                toast("Job deleted");
              })
            }
          >
            Delete
          </ConfirmButton>
          {job.url && (
            <a className="sl-btn" href={job.url} target="_blank" rel="noreferrer">
              <Icon name="open" /> Open posting
            </a>
          )}
        </>
      }
    >
      {error && <Problem>{error}</Problem>}
      <section className="block stack">
        <StatusField job={job} />
        <dl className="facts">
          {job.score !== undefined && (
            <>
              <dt>Your match</dt>
              <dd>{job.score} of 100</dd>
            </>
          )}
          {job.resumeName && (
            <>
              <dt>Resume used</dt>
              <dd>{job.resumeName}</dd>
            </>
          )}
          <dt>First filled</dt>
          <dd>{dayOf(job.savedAt)}</dd>
        </dl>
        <Notes key={job.id} job={job} />
      </section>
      {job.gaps && job.gaps.length > 0 && (
        <section className="block">
          <h2>Not in your profile</h2>
          <p className="aside">Worth having an answer ready if they ask.</p>
          <ul className="needs">
            {job.gaps.map((gap) => (
              <li key={gap}>{gap}</li>
            ))}
          </ul>
        </section>
      )}
      {job.answers.length > 0 && (
        <section className="block">
          <h2>What you told them</h2>
          {job.answers.map(({ question, text }) => (
            <More key={question} summary={question}>
              <p className="answer">{text}</p>
              <div className="actions">
                <CopyButton text={text} />
              </div>
            </More>
          ))}
        </section>
      )}
    </Screen>
  );
}

const SORTS = [
  { value: "newest", label: "Newest" },
  { value: "match", label: "Best match" },
] as const;

export function JobsView() {
  const { services } = usePanel();
  const { screenOf, go } = useNav();
  const { data: jobs, error } = useStored(services.jobs.list);
  const [only, setOnly] = useState<JobStatus | "">("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("newest");
  const id = screenOf("jobs");
  const opened = jobs?.find((job) => job.id === id);

  if (error) return <Problem>{error}</Problem>;
  if (jobs?.length === 0) {
    return (
      <div className="screen">
        <div className="nothing">
          <Album />
          <h1>No jobs yet</h1>
          <p>Every application you fill lands here, with its answers and your match.</p>
        </div>
      </div>
    );
  }
  const shown = jobs ? pickJobs(jobs, { only, search, sort }) : [];
  const filters = jobs && [
    { value: "" as const, label: `All ${jobs.length}` },
    ...JOB_STATUSES.map((status) => ({
      value: status,
      count: jobs.filter((job) => job.status === status).length,
    }))
      .filter(({ value, count }) => count > 0 || value === only)
      .map(({ value, count }) => ({ value, label: `${SHORT[value]} ${count}` })),
  ];
  return (
    <>
      <div className="pane" hidden={opened !== undefined}>
        <Screen title="Jobs" lead={jobs ? headline(jobs) : undefined}>
          {!jobs && <Skeleton />}
          {jobs && filters && (
            <section className="block">
              {jobs.length >= SEARCH_FROM && (
                <TextField
                  label={<span className="unseen">Search jobs</span>}
                  type="search"
                  placeholder="Search by title, company or place"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              )}
              {jobs.length > 1 && (
                <>
                  <Segments
                    label="Show"
                    hideLabel
                    options={filters}
                    value={only}
                    onChange={setOnly}
                  />
                  <Segments label="Sort by" options={SORTS} value={sort} onChange={setSort} />
                </>
              )}
              <ul className="lines">
                {shown.map((job) => (
                  <JobLine key={job.id} job={job} onOpen={() => go("jobs", job.id)} />
                ))}
              </ul>
              {shown.length === 0 && (
                <p role="status">Nothing matches. Try another word or status.</p>
              )}
            </section>
          )}
        </Screen>
      </div>
      {opened && <JobScreen key={opened.id} job={opened} onBack={() => go("jobs")} />}
    </>
  );
}
