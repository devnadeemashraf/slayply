import { JOB_STATUSES, type JobRecord, type JobStatus } from "@slayply/core";
import { SelectField, TextArea } from "@slayply/ui";
import { useState } from "react";
import { Album, ConfirmButton, CopyButton, More, Problem } from "../../panel/parts.js";
import { useAction, usePanel, useStored } from "../../panel/services.js";

const WORDS: Record<JobStatus, string> = {
  saved: "Not sent yet",
  applied: "Applied",
  interviewing: "Interviewing",
  rejected: "Rejected, their loss",
  offer: "Offer, let's go",
};

function Job({ job }: { job: JobRecord }) {
  const { services } = usePanel();
  const { run, error } = useAction();
  const [notes, setNotes] = useState(job.notes ?? "");
  const day = new Date(job.updatedAt).toLocaleDateString(undefined, { dateStyle: "medium" });
  const where = [job.company, job.location].filter(Boolean).join(", ");
  return (
    <li className="row">
      <div className="job-line">
        <h2>
          {job.url ? (
            <a href={job.url} target="_blank" rel="noreferrer">
              {job.title}
            </a>
          ) : (
            job.title
          )}
        </h2>
        {job.score !== undefined && <span>{job.score} of 100</span>}
      </div>
      <p className="aside">{[where, day].filter(Boolean).join(". ")}</p>
      <SelectField
        label={<span className="unseen">Status of {job.title}</span>}
        value={job.status}
        onChange={(event) =>
          void run(() => services.jobs.setStatus(job.id, event.target.value as JobStatus))
        }
      >
        {JOB_STATUSES.map((status) => (
          <option key={status} value={status}>
            {WORDS[status]}
          </option>
        ))}
      </SelectField>
      <More summary="Answers and notes">
        <div className="stack">
          {job.salary && <p>Pay: {job.salary}</p>}
          {job.resumeName && <p>Resume: {job.resumeName}</p>}
          {job.gaps && job.gaps.length > 0 && (
            <div>
              <h3>Not in your profile</h3>
              <ul className="needs">
                {job.gaps.map((gap) => (
                  <li key={gap}>{gap}</li>
                ))}
              </ul>
            </div>
          )}
          {job.answers.map(({ question, text }) => (
            <div key={question}>
              <h3>{question}</h3>
              <p className="answer">{text}</p>
              <CopyButton text={text} />
            </div>
          ))}
          <TextArea
            label="Notes"
            value={notes}
            maxLength={5000}
            onChange={(event) => setNotes(event.target.value)}
            onBlur={() => void run(() => services.jobs.setNotes(job.id, notes))}
          />
          <ConfirmButton
            confirm="Delete it"
            onConfirm={() => void run(() => services.jobs.remove(job.id))}
          >
            Delete this job
          </ConfirmButton>
        </div>
      </More>
      {error && <Problem>{error}</Problem>}
    </li>
  );
}

export function JobsView() {
  const { services } = usePanel();
  const { data: jobs, error } = useStored(services.jobs.list);
  const [only, setOnly] = useState<JobStatus | "">("");
  if (error) return <Problem>{error}</Problem>;
  if (!jobs) return null;
  if (jobs.length === 0) {
    return (
      <div className="nothing">
        <Album />
        <h1>No jobs yet</h1>
        <p>Every application you fill lands here, with its answers and your match.</p>
      </div>
    );
  }
  const shown = jobs.filter(({ status }) => only === "" || status === only);
  return (
    <section className="block">
      <SelectField
        label="Show"
        value={only}
        onChange={(event) => setOnly(event.target.value as JobStatus | "")}
      >
        <option value="">All jobs ({jobs.length})</option>
        {JOB_STATUSES.map((status) => (
          <option key={status} value={status}>
            {WORDS[status]} ({jobs.filter((job) => job.status === status).length})
          </option>
        ))}
      </SelectField>
      <ul className="rows">
        {shown.map((job) => (
          <Job key={job.id} job={job} />
        ))}
      </ul>
      {shown.length === 0 && <p>Nothing here with this status.</p>}
    </section>
  );
}
