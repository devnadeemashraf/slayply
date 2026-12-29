import type { JobMatch } from "@slayply/core";
import { Button, Elapsed, ProgressBar, Spinner } from "@slayply/ui";
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useNav } from "../../panel/nav.js";
import { Album, More, Problem, Screen } from "../../panel/parts.js";
import { useBusy, useKeptFocus, useShortcut } from "../../panel/services.js";
import { progressOf, summaryOf } from "./progress.js";
import { RowEditor } from "./row-editor.js";
import { type ApplyState, needsPerson, type Row, type Session, valueText } from "./session.js";
import { Mark, Slots } from "./slots.js";

const BANDS = { strong: "Big match", possible: "Solid maybe", weak: "Bit of a reach" };
const VERDICTS = { yes: "fits", close: "close", no: "doesn't fit", unknown: "doesn't say" };

function MatchDetails({ match }: { match: JobMatch }) {
  const group = (met: string) => match.requirements.filter((need) => need.met === met);
  const lists = [
    { title: "You've got", needs: group("yes") },
    { title: "You've sort of got", needs: group("partly") },
    { title: "Not in your profile", needs: group("no") },
  ];
  return (
    <>
      {lists
        .filter(({ needs }) => needs.length > 0)
        .map(({ title, needs }) => (
          <div key={title}>
            <h3>{title}</h3>
            <ul className="needs">
              {needs.map(({ need, importance }) => (
                <li key={need}>
                  {need}
                  {importance === "nice" && <span className="aside"> (nice to have)</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      {match.targets.length > 0 && (
        <p className="aside">
          {match.targets.map(({ label, verdict }) => `${label}: ${VERDICTS[verdict]}`).join(". ")}.
        </p>
      )}
    </>
  );
}

function JobHeader({ state }: { state: ApplyState }) {
  const { job, match, page, phase } = state;
  const where = job
    ? [job.company, job.location, job.salary].filter(Boolean).join(", ")
    : page?.where;
  return (
    <header className="job">
      <h1>{job?.title || page?.title || "This application"}</h1>
      {where && <p>{where}</p>}
      {match ? (
        <>
          <More
            summary={
              <span className="match">
                {BANDS[match.band]} <span className="match-score">{match.score} of 100</span>
              </span>
            }
          >
            <MatchDetails match={match} />
          </More>
          {match.dealbreakers.length > 0 && (
            <p>
              <strong>Dealbreaker alert:</strong> {match.dealbreakers.join(", ")}
            </p>
          )}
        </>
      ) : (
        phase === "working" && (
          <p className="job-wait">
            <Spinner /> Sizing up your match
          </p>
        )
      )}
    </header>
  );
}

/** Long enough for the page to take an answer, short enough not to surprise someone later. */
const MOVE_ON_MS = 3000;

function RowLine({
  row,
  number,
  open,
  onToggle,
  onSend,
  onAnswered,
  session,
}: {
  row: Row;
  /** The number of its slot. */
  number: number;
  open: boolean;
  onToggle: () => void;
  onSend: () => void;
  onAnswered: () => void;
  session: Session;
}) {
  const said = valueText(row.value) || row.note;
  const short = row.status === "filled" && said.length <= 40 && row.field.label.length <= 32;
  return (
    <li className={needsPerson(row) ? "row row-held" : "row"} id={`row-${row.field.ref}`}>
      <button
        type="button"
        className={short && !open ? "row-line row-short" : "row-line"}
        aria-expanded={open}
        onClick={onToggle}
      >
        <Mark row={row} number={number} />
        <span className="row-label">{row.field.label || "Unnamed field"}</span>
        {row.status === "writing" ? (
          <span className="row-value row-writing">
            <Spinner /> Writing it from your facts
          </span>
        ) : (
          !open && said && <span className="row-value">{said}</span>
        )}
      </button>
      {open && row.status !== "writing" && (
        <RowEditor
          key={`${row.status}${valueText(row.value)}`}
          row={row}
          session={session}
          onSend={onSend}
          onAnswered={onAnswered}
        />
      )}
    </li>
  );
}

function Rows({ state, session }: { state: ApplyState; session: Session }) {
  // `undefined` means nothing was picked by hand, so the first field that needs the person is open.
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set());
  const list = useRef<HTMLDivElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const answeredAt = useRef(0);
  const { rows } = state;
  const held = rows.filter(needsPerson);
  const first = held[0]?.field.ref;
  const open = picked === undefined ? first : picked;

  const rest = rows.filter((row) => !needsPerson(row));
  const off = ({ status }: Row) => status === "cleared";
  const written = (row: Row) => !off(row) && (row.from === "written" || row.status === "writing");
  const blank = ({ status }: Row) => /^(blank|refused)$/.test(status);
  const groups = [
    { title: "Need you", rows: held, quiet: false },
    { title: "Written for you", rows: rest.filter(written), quiet: false },
    {
      title: "Already had these",
      rows: rest.filter((row) => !written(row) && !blank(row) && !off(row)),
      quiet: true,
    },
    { title: "Taken off", rows: rest.filter(off), quiet: true },
    {
      title: "Left blank",
      rows: rest.filter((row) => blank(row) && !written(row)),
      quiet: true,
    },
  ];
  const unfold = (title: string, isOpen: boolean) =>
    setUnfolded((current) => {
      if (current.has(title) === isOpen) return current;
      const next = new Set(current);
      if (isOpen) next.add(title);
      else next.delete(title);
      return next;
    });

  const scrollTo = (ref: string) => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() =>
      list.current
        ?.querySelector(`[id="row-${ref}"]`)
        ?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" }),
    );
  };
  const pick = (ref: string) => {
    const group = groups.find((one) => one.rows.some(({ field }) => field.ref === ref));
    if (group?.quiet) unfold(group.title, true);
    setPicked(ref);
    void session.reveal(ref);
    scrollTo(ref);
  };
  // An answered field leaves its group and takes the focus with it. Pass the focus to the next field
  // that needs the person, unless they have already moved on to something else.
  useEffect(() => {
    if (document.activeElement !== document.body) return;
    if (Date.now() - answeredAt.current > MOVE_ON_MS) return;
    answeredAt.current = 0;
    const next = first && list.current?.querySelector<HTMLElement>(`[id="row-${first}"] button`);
    (next || status.current)?.focus({ preventScroll: true });
    if (first) scrollTo(first);
  });
  // Using anything outside the list, such as the foot or another tab, is moving on.
  useEffect(() => {
    const movedOn = ({ target }: FocusEvent) => {
      if (!list.current?.contains(target as Node)) answeredAt.current = 0;
    };
    document.addEventListener("focusin", movedOn);
    return () => document.removeEventListener("focusin", movedOn);
  }, []);
  const onSend = () => {
    answeredAt.current = Date.now();
  };
  const onAnswered = () => setPicked(undefined);

  return (
    <>
      <div className="strip">
        <Slots rows={rows} onPick={pick} />
        <p role="status" ref={status} tabIndex={-1}>
          {summaryOf(state)}
        </p>
      </div>
      <div ref={list}>
        {groups
          .filter((group) => group.rows.length > 0)
          .map((group) => {
            const lines = (
              <ul className="rows">
                {group.rows.map((row) => (
                  <RowLine
                    key={row.field.ref}
                    row={row}
                    number={rows.indexOf(row) + 1}
                    session={session}
                    open={open === row.field.ref}
                    onToggle={() => setPicked(open === row.field.ref ? null : row.field.ref)}
                    onSend={onSend}
                    onAnswered={onAnswered}
                  />
                ))}
              </ul>
            );
            const count = <span className="count">{group.rows.length}</span>;
            return group.quiet ? (
              <details
                key={group.title}
                className="fold"
                open={unfolded.has(group.title)}
                onToggle={(event) => unfold(group.title, event.currentTarget.open)}
              >
                <summary>
                  <h2>{group.title}</h2>
                  {count}
                </summary>
                {lines}
              </details>
            ) : (
              <section
                key={group.title}
                aria-label={group.title}
                className={group.rows === held ? "need-you" : "written"}
              >
                <div className="group-line">
                  <h2>{group.title}</h2>
                  {count}
                </div>
                {lines}
              </section>
            );
          })}
      </div>
    </>
  );
}

function Foot({ state, session }: { state: ApplyState; session: Session }) {
  const { rows, submitted, startedAt, jobId } = state;
  const { go } = useNav();
  const [undoing, undo] = useBusy();
  const [marking, mark] = useBusy();
  const foot = useKeptFocus<HTMLElement>(submitted);
  const progress = progressOf(state);
  if (progress) {
    return (
      <footer className="foot foot-running">
        <ProgressBar value={progress.done} max={progress.total} label="Filling this form" />
        <Spinner />
        <p role="status">{progress.now}</p>
        <Elapsed since={startedAt} />
        <Button onClick={session.stop}>Stop</Button>
      </footer>
    );
  }
  // A job post that was only scored has nothing to take off or to submit.
  if (rows.length === 0) return null;
  if (submitted) {
    return (
      <footer key="sent" className="foot" ref={foot} tabIndex={-1}>
        <Button look="quiet" busy={marking} onClick={() => void mark(session.notSubmitted)}>
          Not sent yet
        </Button>
        <p role="status">
          Marked as applied. Proud of you.{" "}
          {jobId && (
            <button type="button" className="link" onClick={() => go("jobs", jobId)}>
              See it in Jobs
            </button>
          )}
        </p>
      </footer>
    );
  }
  const cleared = rows.some(({ status }) => status === "cleared");
  const filled = rows.some(({ status, from }) => status === "filled" && from !== "page");
  return (
    <footer key="open" className="foot" ref={foot} tabIndex={-1}>
      {cleared ? (
        <Button busy={undoing} onClick={() => void undo(session.redo)}>
          Fill it again
        </Button>
      ) : (
        <Button disabled={!filled} busy={undoing} onClick={() => void undo(session.undo)}>
          Take answers off
        </Button>
      )}
      <Button
        look={cleared || rows.some(needsPerson) ? undefined : "primary"}
        busy={marking}
        onClick={() => void mark(session.submitted)}
      >
        I hit submit
      </Button>
    </footer>
  );
}

const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

/** Why there is nothing to fill, and the one or two things that get past it. */
function Stuck({ state, session }: { state: ApplyState; session: Session }) {
  const { go } = useNav();
  const keys = useShortcut();
  const press = keys ? `, or press ${keys}` : "";
  const fill = (
    <Button icon="refresh" onClick={() => void session.start()}>
      Try this page again
    </Button>
  );
  const show = (title: string, body: ReactNode, actions: ReactNode) => (
    <div className="screen">
      <div className="nothing">
        <Album />
        <h1>{title}</h1>
        <p>{body}</p>
        <div className="actions">{actions}</div>
      </div>
    </div>
  );
  if (state.problem === "locked") {
    const [url = ""] = state.lockedFrames;
    const host = hostOf(url);
    return show(
      `This form lives on ${host}`,
      "The page is showing a form from another site. Chrome needs your OK before Slayply can read it.",
      <>
        <Button
          look="primary"
          onClick={() =>
            void chrome.permissions
              .request({ origins: [`${new URL(url).origin}/*`] })
              .then((granted) => (granted ? session.start() : undefined))
          }
        >
          Allow {host}
        </Button>
        <Button icon="open" onClick={() => void chrome.tabs.create({ url })}>
          Open the form in a tab
        </Button>
      </>,
    );
  }
  if (state.problem === "linkedin") {
    return show(
      "LinkedIn is off right now",
      "LinkedIn's terms don't allow browser extensions to fill its forms, and it can restrict accounts that use them. You can still switch it on. Your call.",
      <Button onClick={() => go("settings")}>Open Settings</Button>,
    );
  }
  if (state.problem === "sign-in") {
    return show(
      "Sign in first",
      "This site wants an account before it shows the form. Slayply never reads or fills passwords, so this part is yours. Once the form is open, click the Slayply icon again.",
      fill,
    );
  }
  if (state.problem === "history")
    return show(
      "Work experience",
      "These details are read-only. Use the pencil to edit a role, then fill this step.",
      <Button onClick={() => void session.start()}>Fill this step</Button>,
    );
  if (state.problem === "not-a-form") {
    return show(
      "No form here",
      `${state.page?.title ?? "This page"} was read. Nothing was filled or sent. If it's a job post, Slayply can check your match. If the form is on the next page, head there and click the Slayply icon.`,
      <>
        <Button look="primary" onClick={() => void session.score()}>
          Check my match
        </Button>
        <Button onClick={() => void session.start({ anyway: true })}>Fill it anyway</Button>
      </>,
    );
  }
  return show(
    "Can't see this page yet",
    `Chrome only lets Slayply read a page after you click its icon there. Click the Slayply icon in the toolbar${press}. Chrome's own pages are always off limits.`,
    fill,
  );
}

/** The empty page of the album, while the real one is being read. */
function Reading({ since }: { since: number }) {
  return (
    <Screen
      title="Reading the room"
      lead="Finding every field on this page."
      head={
        <div className="reading" aria-hidden="true">
          {Array.from({ length: 12 }, (_, index) => (
            // Placeholders have no identity and never move.
            <span key={index} className="slot" />
          ))}
        </div>
      }
      foot={
        <>
          <Spinner />
          <p role="status">Reading the page</p>
          <Elapsed since={since} />
        </>
      }
    />
  );
}

export function ApplyView({
  session,
  home,
}: {
  session: Session;
  /** Shown when there is no application on the go. */
  home: ReactNode;
}) {
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const { go } = useNav();
  const { phase, rows, error, inSettings, pause, aiRule } = state;
  if (phase === "idle") {
    return state.problem === null ? home : <Stuck state={state} session={session} />;
  }
  if (phase === "reading") return <Reading since={state.startedAt} />;
  return (
    <div className="screen">
      <div className="body">
        <JobHeader state={state} />
        {phase === "done" && !state.submitted && (
          <div className="notice">
            {state.moved && <p>The page changed. Check the current step before filling.</p>}
            <Button icon="refresh" onClick={() => void session.start()}>
              Fill this step
            </Button>
          </div>
        )}
        {error && (
          <Problem>
            <p>{error}</p>
            <div className="actions">
              {inSettings && <Button onClick={() => go("settings", "ai")}>Open AI settings</Button>}
              <Button icon="refresh" onClick={() => void session.start()}>
                Try again
              </Button>
            </div>
          </Problem>
        )}
        {pause && (
          <div className="notice" role="status">
            <p>{pause}</p>
          </div>
        )}
        {aiRule && (
          <div className="notice">
            <p>
              Heads up, this employer has a rule about AI: <q>{aiRule}</q> Read it before you send
              anything written for you.
            </p>
          </div>
        )}
        {rows.length > 0 && <Rows key={state.page?.url} state={state} session={session} />}
      </div>
      <Foot state={state} session={session} />
    </div>
  );
}
