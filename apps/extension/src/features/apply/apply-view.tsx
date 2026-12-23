import type { JobMatch } from "@slayply/core";
import { Button } from "@slayply/ui";
import { type ReactNode, useRef, useState, useSyncExternalStore } from "react";
import { Album, More, Problem } from "../../panel/parts.js";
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
      {match.dealbreakers.length > 0 && (
        <p>
          <strong>Dealbreaker alert:</strong> {match.dealbreakers.join(", ")}
        </p>
      )}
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
  const where = [job?.company, job?.location, job?.salary].filter(Boolean).join(", ");
  return (
    <header className="job">
      <h1>{job?.title || page?.title || "This application"}</h1>
      {where && <p>{where}</p>}
      {match ? (
        <More
          summary={
            <>
              <strong>{BANDS[match.band]}</strong> <span>{match.score} of 100</span>
            </>
          }
        >
          <MatchDetails match={match} />
        </More>
      ) : (
        phase === "working" && <p className="aside">Reading the job and sizing up your match.</p>
      )}
    </header>
  );
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function summary({ rows, phase }: ApplyState): string {
  const filled = rows.filter(({ status }) => status === "filled").length;
  const held = rows.filter(needsPerson).length;
  const start = `${filled} of ${rows.length} in`;
  if (phase === "working") return `${start}, still cooking`;
  if (held > 0) return `${start}. ${plural(held, "needs you", "need you")}.`;
  return filled === rows.length ? `All ${filled} in. Give it a read.` : `${start}.`;
}

function RowLine({
  row,
  number,
  open,
  onToggle,
  session,
}: {
  row: Row;
  /** The number of its slot. */
  number: number;
  open: boolean;
  onToggle: () => void;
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
        <span className="row-label">
          {row.field.label || "Unnamed field"}
          {row.status === "writing" && <span className="aside"> Writing</span>}
        </span>
        {!open && said && <span className="row-value">{said}</span>}
      </button>
      {open && (
        <RowEditor key={`${row.status}${valueText(row.value)}`} row={row} session={session} />
      )}
    </li>
  );
}

function Rows({ state, session }: { state: ApplyState; session: Session }) {
  // `undefined` means nothing was picked by hand, so the first field that needs the person is open.
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const list = useRef<HTMLDivElement>(null);
  const { rows } = state;
  const held = rows.filter(needsPerson);
  const open = picked === undefined ? held[0]?.field.ref : picked;
  const pick = (ref: string) => {
    setPicked(ref);
    void session.reveal(ref);
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() =>
      list.current
        ?.querySelector(`[id="row-${ref}"]`)
        ?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" }),
    );
  };
  const rest = rows.filter((row) => !needsPerson(row));
  const written = ({ from, status }: Row) => from === "written" || status === "writing";
  const blank = ({ status }: Row) => /^(blank|cleared|refused)$/.test(status);
  const groups = [
    { title: "Need you", rows: held },
    { title: "Written for you", rows: rest.filter(written) },
    { title: "Already had these", rows: rest.filter((row) => !written(row) && !blank(row)) },
    { title: "Left blank", rows: rest.filter((row) => blank(row) && !written(row)) },
  ];
  return (
    <>
      <div className="strip">
        <Slots rows={rows} onPick={pick} />
        <p role="status">{summary(state)}</p>
      </div>
      <div ref={list}>
        {groups
          .filter((group) => group.rows.length > 0)
          .map((group) => (
            <section
              key={group.title}
              aria-label={group.title}
              className={group.rows === held ? "need-you" : undefined}
            >
              <h2>{group.title}</h2>
              <ul className="rows">
                {group.rows.map((row) => (
                  <RowLine
                    key={row.field.ref}
                    row={row}
                    number={rows.indexOf(row) + 1}
                    session={session}
                    open={open === row.field.ref}
                    onToggle={() => setPicked(open === row.field.ref ? null : row.field.ref)}
                  />
                ))}
              </ul>
            </section>
          ))}
      </div>
    </>
  );
}

function Foot({ state, session }: { state: ApplyState; session: Session }) {
  const { phase, rows, submitted } = state;
  if (phase === "working") {
    return (
      <footer className="foot">
        <Button onClick={session.stop}>Stop</Button>
      </footer>
    );
  }
  const cleared = rows.some(({ status }) => status === "cleared");
  const filled = rows.some(({ status, from }) => status === "filled" && from !== "page");
  return (
    <footer className="foot">
      {cleared ? (
        <Button onClick={() => void session.redo()}>Fill it again</Button>
      ) : (
        <Button disabled={!filled} onClick={() => void session.undo()}>
          Undo
        </Button>
      )}
      {submitted ? (
        <p role="status">Marked as applied. Proud of you.</p>
      ) : (
        <Button
          look={rows.some(needsPerson) ? undefined : "primary"}
          onClick={() => void session.submitted()}
        >
          I hit submit
        </Button>
      )}
    </footer>
  );
}

const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

/** Why there is nothing to fill, and the one or two things that get past it. */
function Nothing({
  state,
  session,
  onSettings,
}: {
  state: ApplyState;
  session: Session;
  onSettings: () => void;
}) {
  const fill = <Button onClick={() => void session.start()}>Fill this page</Button>;
  const show = (title: string, body: ReactNode, actions: ReactNode) => (
    <div className="nothing">
      <Album />
      <h1>{title}</h1>
      <p>{body}</p>
      <div className="actions">{actions}</div>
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
        <Button onClick={() => void chrome.tabs.create({ url })}>Open the form in a tab</Button>
      </>,
    );
  }
  if (state.problem === "linkedin") {
    return show(
      "LinkedIn is off right now",
      "LinkedIn's terms don't allow browser extensions to fill its forms, and it can restrict accounts that use them. You can still switch it on. Your call.",
      <Button onClick={onSettings}>Open Settings</Button>,
    );
  }
  if (state.problem === "sign-in") {
    return show(
      "Sign in first",
      "This site wants an account before it shows the form. Slayply never reads or fills passwords, so this part is yours. Once the form is open, click the Slayply icon again.",
      fill,
    );
  }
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
  if (state.problem === "no-access") {
    return show(
      "Can't see this page yet",
      "Chrome only lets Slayply read a page after you click its icon there. Click the Slayply icon in the toolbar, or press Alt+Shift+S. Chrome's own pages are always off limits.",
      fill,
    );
  }
  return show(
    "Ready when you are",
    "Open a job application, then click the Slayply icon in the toolbar or press Alt+Shift+S. It fills in the form and stops there. You check it, you hit submit.",
    fill,
  );
}

export function ApplyView({
  session,
  moved,
  onSettings,
}: {
  session: Session;
  /** The tab has gone to another page since the form was filled. */
  moved: boolean;
  onSettings: () => void;
}) {
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const { phase, rows, error, pause, aiRule } = state;
  if (phase === "idle") {
    return <Nothing state={state} session={session} onSettings={onSettings} />;
  }
  if (phase === "reading") {
    return (
      <div className="nothing" role="status">
        <h1>Reading the room</h1>
        <p>Finding every field on this page.</p>
      </div>
    );
  }
  return (
    <>
      <JobHeader state={state} />
      {moved && phase === "done" && (
        <div className="notice">
          <p>This tab moved on to another page.</p>
          <Button onClick={() => void session.start()}>Fill the new page</Button>
        </div>
      )}
      {error && (
        <Problem>
          <p>{error}</p>
          <Button onClick={() => void session.start()}>Try again</Button>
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
      <Foot state={state} session={session} />
    </>
  );
}
