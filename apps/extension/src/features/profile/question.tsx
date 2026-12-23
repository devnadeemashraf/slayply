import {
  type ContextAnswers,
  OPTION_LABELS,
  type QuestionDef,
  type QuestionnaireSection,
} from "@slayply/core";
import { Button, Check, SelectField, TextArea, TextField } from "@slayply/ui";
import { useState } from "react";
import { ConfirmButton, More } from "../../panel/parts.js";
import {
  addEntry,
  addGroupItem,
  canAddEntry,
  getAt,
  moveEntry,
  type Path,
  removeEntry,
  removeGroupItem,
  setAnswer,
} from "./questionnaire-state.js";

export type Change = (update: (answers: ContextAnswers) => ContextAnswers) => void;
type Shared = { answers: ContextAnswers; change: Change; errors: Record<string, string> };

const lines = (text: string): string[] =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** One item per line. Keeps the raw text while typing, so a new empty line is not taken away. */
function ListField({
  value,
  onChange,
  ...labels
}: {
  value: string[];
  onChange: (value: string[]) => void;
  label: string;
  hint: string;
  error: string | undefined;
  placeholder: string | undefined;
}) {
  const [raw, setRaw] = useState(() => value.join("\n"));
  const shown = lines(raw).join("\n") === value.join("\n") ? raw : value.join("\n");
  return (
    <TextArea
      {...labels}
      value={shown}
      onChange={(event) => {
        setRaw(event.target.value);
        onChange(lines(event.target.value));
      }}
    />
  );
}

/** One question from the questionnaire, drawn from its definition. */
export function Question({
  def,
  path,
  answers,
  change,
  errors,
}: Shared & { def: QuestionDef; path: Path }) {
  const value = getAt(answers, path);
  const set = (next: unknown) => change((current) => setAnswer(current, path, next));
  const labels = {
    label: def.required ? `${def.label} (needed)` : def.label,
    hint: def.help,
    error: errors[path.join(".")],
    placeholder: def.example,
  };
  const options = def.options ? Object.entries(OPTION_LABELS[def.options]) : [];

  if (def.group) {
    const { questions, maxItems } = def.group;
    const items = (value as unknown[] | undefined) ?? [];
    return (
      <fieldset className="stack group">
        <legend className="sl-field-label">{def.label}</legend>
        <p className="sl-field-hint">{def.help}</p>
        {items.map((_, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: items have no ID and move only by removal.
          <div className="stack group-item" key={index}>
            {questions.map((inner) => (
              <Question
                key={inner.path}
                def={inner}
                path={[...path, index, inner.path]}
                answers={answers}
                change={change}
                errors={errors}
              />
            ))}
            <Button
              look="quiet"
              onClick={() => change((current) => removeGroupItem(current, path, index))}
            >
              Remove
            </Button>
          </div>
        ))}
        {items.length < maxItems && (
          <Button onClick={() => change((current) => addGroupItem(current, path, maxItems))}>
            Add to {def.label.toLowerCase()}
          </Button>
        )}
      </fieldset>
    );
  }
  switch (def.control) {
    case "select":
      return (
        <SelectField
          {...labels}
          value={(value as string | undefined) ?? ""}
          onChange={(event) => set(event.target.value)}
        >
          <option value="">Not set</option>
          {options.map(([id, words]) => (
            <option key={id} value={id}>
              {words}
            </option>
          ))}
        </SelectField>
      );
    case "multiselect": {
      const chosen = (value as string[] | undefined) ?? [];
      return (
        <fieldset className="choices">
          <legend className="sl-field-label">{def.label}</legend>
          <p className="sl-field-hint">{def.help}</p>
          {options.map(([id, words]) => (
            <Check
              key={id}
              checked={chosen.includes(id)}
              onChange={(event) =>
                set(event.target.checked ? [...chosen, id] : chosen.filter((one) => one !== id))
              }
            >
              {words}
            </Check>
          ))}
        </fieldset>
      );
    }
    case "list":
      return (
        <ListField
          {...labels}
          hint={`${def.help} One per line.`}
          value={(value as string[] | undefined) ?? []}
          onChange={set}
        />
      );
    case "longtext":
      return (
        <TextArea
          {...labels}
          maxLength={def.maxChars}
          value={(value as string | undefined) ?? ""}
          onChange={(event) => set(event.target.value)}
        />
      );
    case "number":
      return (
        <TextField
          {...labels}
          type="number"
          min={0}
          value={(value as number | undefined) ?? ""}
          onChange={(event) => set(event.target.valueAsNumber)}
        />
      );
    default:
      return (
        <TextField
          {...labels}
          maxLength={def.maxChars}
          value={(value as string | undefined) ?? ""}
          onChange={(event) => set(event.target.value)}
        />
      );
  }
}

const ENTRY_NAME: Record<string, string[]> = {
  experience: ["title", "company"],
  projects: ["name"],
  education: ["degree", "institution"],
  skills: ["name"],
  stories: ["title"],
};

/** A section of repeated entries: each opens on its own, and only its main questions show first. */
export function Entries({
  section,
  answers,
  change,
  errors,
}: Shared & { section: QuestionnaireSection }) {
  const [fresh, setFresh] = useState<number | null>(null);
  const { id, questions, repeatable } = section;
  if (!repeatable) return null;
  const entries = getAt(answers, [id]) as { entryId: number }[];
  const main = questions.filter(
    ({ required, path }) =>
      required || /^(start|end|achievements|years|description|result|action)$/.test(path),
  );
  const extra = questions.filter((question) => !main.includes(question));
  const draw = (list: QuestionDef[], index: number) =>
    list.map((def) => (
      <Question
        key={def.path}
        def={def}
        path={[id, index, def.path]}
        answers={answers}
        change={change}
        errors={errors}
      />
    ));
  return (
    <div className="stack">
      {entries.map((entry, index) => {
        const words = (ENTRY_NAME[id] ?? [])
          .map((key) => (entry as Record<string, unknown>)[key])
          .filter(Boolean);
        const wrong = Object.keys(errors).some((key) => key.startsWith(`${id}.${index}.`));
        return (
          <More
            key={entry.entryId}
            open={entry.entryId === fresh || wrong}
            summary={words.join(", ") || `New ${repeatable.entryLabel.toLowerCase()}`}
          >
            <div className="stack">
              {draw(main, index)}
              {extra.length > 0 && (
                <More summary="More detail">
                  <div className="stack">{draw(extra, index)}</div>
                </More>
              )}
              <div className="actions">
                {index > 0 && (
                  <Button
                    look="quiet"
                    onClick={() => change((all) => moveEntry(all, id, index, -1))}
                  >
                    Move up
                  </Button>
                )}
                <ConfirmButton
                  confirm="Remove it"
                  onConfirm={() => change((all) => removeEntry(all, id, index))}
                >
                  Remove
                </ConfirmButton>
              </div>
            </div>
          </More>
        );
      })}
      {canAddEntry(answers, id) && (
        <Button
          onClick={() => {
            setFresh(answers.nextEntry);
            change((all) => addEntry(all, id));
          }}
        >
          Add {repeatable.entryLabel.toLowerCase()}
        </Button>
      )}
    </div>
  );
}
