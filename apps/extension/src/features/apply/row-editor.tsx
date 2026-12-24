import { type FormField, isSensitive } from "@slayply/core";
import { Button, Check, SelectField, TextArea, TextField } from "@slayply/ui";
import { type FormEvent, useId, useState } from "react";
import { CopyButton } from "../../panel/parts.js";
import { useBusy } from "../../panel/services.js";
import { type Row, type Session, valueText } from "./session.js";

const FROM: Record<Exclude<Row["from"], null>, string> = {
  profile: "From your profile.",
  saved: "You saved this one earlier.",
  written: "Written from your facts, then checked against them.",
  you: "All you.",
  page: "Already on the page, so Slayply left it alone.",
};

const startingValues = ({ value }: Row): string[] =>
  value?.type === "choose" ? value.options : value?.type === "text" ? [value.text] : [];

/** The control that fits the field: the page's own options, or a box to type in. */
function Answer({
  field,
  values,
  onChange,
  error,
}: {
  field: FormField;
  values: string[];
  onChange: (values: string[]) => void;
  error: string | null;
}) {
  const group = useId();
  const { kind, options, maxChars } = field;
  const text = values[0] ?? "";
  if (kind === "choices" && options.length > 0) {
    const toggle = (option: string) =>
      values.includes(option) ? values.filter((value) => value !== option) : [...values, option];
    return (
      <fieldset className="choices" aria-label={field.label}>
        {options.map((option) => (
          <Check
            key={option}
            checked={values.includes(option)}
            onChange={() => onChange(toggle(option))}
          >
            {option}
          </Check>
        ))}
        {error && <p className="sl-field-error">{error}</p>}
      </fieldset>
    );
  }
  if (kind === "choice" && options.length > 0 && options.length <= 6) {
    return (
      <fieldset className="choices" aria-label={field.label}>
        {options.map((option) => (
          <Check
            key={option}
            type="radio"
            name={group}
            checked={text === option}
            onChange={() => onChange([option])}
          >
            {option}
          </Check>
        ))}
        {error && <p className="sl-field-error">{error}</p>}
      </fieldset>
    );
  }
  if (kind === "choice" && options.length > 0) {
    return (
      <SelectField
        label="Your answer"
        error={error}
        value={text}
        onChange={(event) => onChange([event.target.value])}
      >
        <option value="">Pick one</option>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </SelectField>
    );
  }
  const props = {
    label: "Your answer",
    error,
    value: text,
    hint: maxChars === null ? undefined : `${text.length} of ${maxChars} characters`,
  };
  return kind === "longtext" ? (
    <TextArea {...props} onChange={(event) => onChange([event.target.value])} />
  ) : (
    <TextField
      {...props}
      type={kind === "date" ? "date" : "text"}
      inputMode={kind === "number" ? "decimal" : undefined}
      onChange={(event) => onChange([event.target.value])}
    />
  );
}

type EditorProps = {
  row: Row;
  session: Session;
  /** An answer is on its way to the page. */
  onSend: () => void;
  /** The page has it, or it needs nothing more from the person. */
  onAnswered: () => void;
};

/** Asks for the one fact the writer is missing, keeps it, and lets the writer finish. */
function MissingFact({ row, session, onSend, onAnswered }: EditorProps) {
  const [reply, setReply] = useState("");
  const [saving, save] = useBusy();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSend();
    onAnswered();
    void save(() => session.tell(row.field.ref, reply));
  };
  return (
    <form className="editor" onSubmit={submit}>
      <TextArea
        label={row.note}
        hint="Tell it once. It joins your facts, then the answer gets written."
        value={reply}
        onChange={(event) => setReply(event.target.value)}
      />
      <div className="actions">
        <Button type="submit" look="primary" disabled={reply.trim() === ""} busy={saving}>
          Save and write
        </Button>
        <ShowButton row={row} session={session} />
      </div>
    </form>
  );
}

function ShowButton({ row, session }: { row: Row; session: Session }) {
  return (
    <Button look="quiet" icon="target" onClick={() => void session.reveal(row.field.ref)}>
      Show on page
    </Button>
  );
}

/** One field, opened: what it holds, where that came from, and everything you can do about it. */
export function RowEditor({ row, session, onSend, onAnswered }: EditorProps) {
  const { field, status, note, basis, key, from } = row;
  const [values, setValues] = useState(() => startingValues(row));
  const [remember, setRemember] = useState(row.topic !== "consent");
  const [error, setError] = useState<string | null>(null);
  const [wish, setWish] = useState("");
  const [filling, fill] = useBusy();
  // An open box and "Remember this" already say that the profile has no answer yet.
  const plain = status === "ask" && key !== null && row.topic !== null && !isSensitive(row.topic);
  const written = field.kind === "longtext" || from === "written" || status === "held";

  if (status === "missing") return <MissingFact {...{ row, session, onSend, onAnswered }} />;
  if (field.kind === "file") {
    return (
      <div className="editor">
        <p>{note || valueText(row.value)}</p>
        <div className="actions">
          <ShowButton row={row} session={session} />
        </div>
      </div>
    );
  }

  const send = (answer: string[]) => {
    onSend();
    void fill(() => session.answer(field.ref, answer, remember && key !== null)).then((wrong) => {
      setError(wrong);
      if (wrong === null) onAnswered();
    });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    send(field.kind === "check" ? ["yes"] : values);
  };
  return (
    <form className="editor" onSubmit={submit}>
      {field.help && <p className="aside">{field.help}</p>}
      {note && !plain && <p className={status === "held" ? "held-note" : "aside"}>{note}</p>}
      {field.kind !== "check" && (
        <Answer field={field} values={values} onChange={setValues} error={error} />
      )}
      {key !== null && status === "ask" && (
        <Check checked={remember} onChange={(event) => setRemember(event.target.checked)}>
          Remember this for next time
        </Check>
      )}
      <div className="actions">
        <Button type="submit" look="primary" busy={filling}>
          {field.kind === "check" ? "Tick it" : status === "filled" ? "Update it" : "Fill it in"}
        </Button>
        <ShowButton row={row} session={session} />
        {values[0] && <CopyButton text={values.join(", ")} />}
      </div>
      {from && status === "filled" && !note && <p className="aside">{FROM[from]}</p>}
      {basis.length > 0 && (
        <ul className="basis" aria-label="Facts used">
          {basis.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      )}
      {written && (
        <div className="rewrite">
          <TextField
            label="Want it different?"
            placeholder="Make it shorter"
            value={wish}
            onChange={(event) => setWish(event.target.value)}
          />
          <Button onClick={() => void session.rewrite(field.ref, wish)}>Rewrite</Button>
        </div>
      )}
    </form>
  );
}
