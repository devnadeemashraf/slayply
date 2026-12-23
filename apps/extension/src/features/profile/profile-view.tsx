import {
  type editProfileItem,
  emptyStoredProfile,
  parseContextPack,
  QUESTIONNAIRE,
  reconcileProfile,
  removeProfileItem,
  type SectionId,
  type StoredProfile,
} from "@slayply/core";
import { Button, TextArea } from "@slayply/ui";
import { useCallback, useRef, useState } from "react";
import { ConfirmButton, More, Problem } from "../../panel/parts.js";
import { learnFact, useAction, usePanel, useStored } from "../../panel/services.js";
import { Entries, Question } from "./question.js";
import { sectionProgress } from "./questionnaire-state.js";
import { Resumes } from "./resumes.js";
import { saveMessage, useAnswers } from "./use-answers.js";

function SectionEditor({ id, onBack }: { id: SectionId; onBack: () => void }) {
  const { answers, change, flush, outcome, errors } = useAnswers();
  const section = QUESTIONNAIRE.find((entry) => entry.id === id);
  const message = saveMessage(outcome);
  if (!section) return null;
  return (
    <section className="block">
      <div className="section-head">
        <Button look="quiet" onClick={() => void flush().then(onBack)}>
          Back to profile
        </Button>
        <p role="status" className={message?.bad ? "sl-field-error" : "aside"}>
          {message?.text}
        </p>
      </div>
      <h1>{section.title}</h1>
      <p>{section.intro}</p>
      {answers &&
        (section.repeatable ? (
          <Entries section={section} answers={answers} change={change} errors={errors} />
        ) : (
          <div className="stack">
            {section.questions.map((def) => (
              <Question
                key={def.path}
                def={def}
                path={[id, def.path]}
                answers={answers}
                change={change}
                errors={errors}
              />
            ))}
          </div>
        ))}
      <p className="aside">{section.privacy}</p>
    </section>
  );
}

function SavedAnswers() {
  const { services } = usePanel();
  const { data, error } = useStored(services.saved.list);
  const action = useAction();
  return (
    <section className="block">
      <h2>Your go-to answers</h2>
      <p>What you told a form once, reused word for word. These never go to the AI.</p>
      {(error || action.error) && <Problem>{error ?? action.error}</Problem>}
      {data?.length === 0 && (
        <p className="aside">None yet. Answer a question on a form and it lands here.</p>
      )}
      {data && data.length > 0 && (
        <ul className="rows">
          {data.map(({ key, label, values }) => (
            <li className="row saved" key={key}>
              <span>
                <strong>{label}</strong>
                <br />
                {values.join(", ")}
              </span>
              <ConfirmButton
                confirm="Forget it"
                onConfirm={() => void action.run(() => services.saved.remove(key))}
              >
                Forget
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Facts() {
  const { services } = usePanel();
  const { data: profile, error } = useStored(services.profile.load);
  const action = useAction();
  const [text, setText] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const items = [...(profile?.facts ?? []), ...(profile?.stories ?? [])];

  const change = (
    edit: (profile: StoredProfile, now: string) => ReturnType<typeof editProfileItem>,
  ) =>
    action.run(async () => {
      const now = new Date().toISOString();
      const result = edit((await services.profile.load()) ?? emptyStoredProfile(now), now);
      if (!result.ok) throw new Error(result.message);
      await services.profile.save(result.profile);
    });
  const add = async () => {
    if (await action.run(() => learnFact(services, text.trim()))) setText("");
  };
  return (
    <section className="block">
      <h2>Your lore</h2>
      <p>
        Every answer written for you has to come from these facts. They're built from your answers
        above, and you can add more.
      </p>
      {(error || action.error) && <Problem>{error ?? action.error}</Problem>}
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          void add();
        }}
      >
        <TextArea
          label="Add a fact, the more specific the better"
          placeholder="Cut invoice errors from 4% to 0.5% by adding checks at import"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <div className="actions">
          <Button type="submit" disabled={text.trim() === "" || action.busy}>
            Add fact
          </Button>
          <Button look="quiet" onClick={() => file.current?.click()}>
            Import a Markdown list
          </Button>
          <input
            ref={file}
            hidden
            type="file"
            accept=".md,.txt,text/markdown,text/plain"
            aria-label="Markdown file of facts"
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              event.target.value = "";
              if (!chosen) return;
              void chosen
                .text()
                .then((markdown) =>
                  change((current, now) =>
                    reconcileProfile(current, parseContextPack(markdown), now),
                  ),
                );
            }}
          />
        </div>
      </form>
      {items.length > 0 && (
        <More summary={`${items.length} facts and stories`}>
          <ul className="rows">
            {items.map(({ id, text: fact, origin }) => (
              <li className="row saved" key={id}>
                <span>{fact}</span>
                {origin === "manual" && (
                  <ConfirmButton
                    confirm="Remove it"
                    onConfirm={() =>
                      void change((current, now) => removeProfileItem(current, id, now))
                    }
                  >
                    Remove
                  </ConfirmButton>
                )}
              </li>
            ))}
          </ul>
        </More>
      )}
    </section>
  );
}

export function ProfileView() {
  const { services } = usePanel();
  const load = useCallback(() => services.answers.load(), [services]);
  const { data: answers, error } = useStored(load);
  const [section, setSection] = useState<SectionId | null>(null);
  if (section) {
    return <SectionEditor key={section} id={section} onBack={() => setSection(null)} />;
  }
  const progress = answers ? sectionProgress(answers) : [];
  return (
    <>
      <Resumes />
      <section className="block">
        <h2>About you</h2>
        {error && <Problem>{error}</Problem>}
        <ul className="rows">
          {QUESTIONNAIRE.map(({ id, title }) => {
            const { filled = false, entries } = progress.find((entry) => entry.id === id) ?? {};
            return (
              <li className="row" key={id}>
                <button type="button" className="section-line" onClick={() => setSection(id)}>
                  <span className="slot" aria-hidden="true">
                    {(entries || filled) && <span className="sticker from-profile" />}
                  </span>
                  <span className="section-name">{title}</span>
                  <span className="aside">
                    {entries ? `${entries} added` : filled ? "Answered" : "Empty"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <SavedAnswers />
      <Facts />
    </>
  );
}
