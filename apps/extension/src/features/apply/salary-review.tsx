import { type FormField, salaryAdvice } from "@slayply/core";
import { Button, TextField } from "@slayply/ui";
import { type ReactNode, useCallback, useState } from "react";
import { usePanel, useStored } from "../../panel/services.js";
import type { Session } from "./session.js";

/** The editable amount lives in the panel only. Approval applies to this field once. */
export function SalaryReview({
  field,
  session,
  send,
  busy,
  error,
  manual,
  show,
}: {
  field: FormField;
  session: Session;
  send: (values: string[]) => void;
  busy: boolean;
  error: string | null;
  manual: ReactNode;
  show: ReactNode;
}) {
  const { services } = usePanel();
  const [edit, setEdit] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const { data, error: problem } = useStored(
    useCallback(async () => {
      const job = session.salaryJob();
      const [answers, jobs] = await Promise.all([services.answers.load(), services.jobs.list()]);
      return { advice: job && salaryAdvice(field, job, answers, jobs, Date.now()) };
    }, [field, services, session]),
  );
  if (!data && !problem)
    return (
      <p className="editor" role="status">
        Checking pay ranges…
      </p>
    );
  const advice = data?.advice;
  if (!advice)
    return (
      <>
        <p className="editor aside">
          No reliable estimate for this question. Enter your own answer.
        </p>
        {manual}
      </>
    );
  const { amount, currency, period, source, url, low, high, floor, months, aboveBand } = advice;
  const input = edit ?? String(amount);
  const valid = /^[1-9]\d{0,9}$/.test(input) && Number(input) <= 1_000_000_000;
  const annual = Number(input) * (period === "month" ? 12 : 1);
  const years = Math.floor(months / 12);
  const money = (n: number) =>
    new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(n);
  const approve = () => {
    if (!valid) {
      setInvalid(true);
      return;
    }
    send([input]);
  };
  return (
    <div className="editor">
      {field.help && <p className="aside">{field.help}</p>}
      <TextField
        label={"Suggested " + currency + " per " + period}
        hint={
          period === "month" && valid
            ? money(annual) + " a year. For this job only."
            : "Edit or approve for this job only."
        }
        inputMode="numeric"
        value={input}
        disabled={busy}
        onChange={(event) => {
          setInvalid(false);
          setEdit(event.target.value);
        }}
        error={invalid ? "Enter a positive whole amount using digits only." : error}
      />
      {valid && annual < floor ? (
        <p className="held-note">This is below your profile minimum of {money(floor)} a year.</p>
      ) : (
        aboveBand && (
          <p className="held-note">Your minimum exceeds the posted or estimated range.</p>
        )
      )}
      <details>
        <summary>How we got {money(amount)}</summary>
        <div className="notice">
          <p className="aside">
            {url ? (
              <a href={url} target="_blank" rel="noreferrer">
                {source}
              </a>
            ) : (
              source
            )}
            {low && high ? " · " + money(low) + " to " + money(high) + " a year" : ""}
          </p>
          {low && high && (
            <p className="aside">
              {years
                ? years + " full " + (years === 1 ? "year" : "years") + " in related roles."
                : "No full year of related work found."}{" "}
              Starting at the low end, each year adds 10% of the range, up to the midpoint.
            </p>
          )}
          {floor > 0 && <p className="aside">Your profile minimum is {money(floor)} a year.</p>}
          {period === "month" && (
            <p className="aside">
              We divided the yearly figure by 12 and rounded up. Only the number goes on the form.
            </p>
          )}
        </div>
      </details>
      <div className="actions">
        <Button look="primary" busy={busy} onClick={approve}>
          Approve and fill
        </Button>
        {show}
      </div>
    </div>
  );
}
