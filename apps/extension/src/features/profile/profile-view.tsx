import {
  type editProfileItem,
  emptyAnswers,
  emptyStoredProfile,
  parseContextPack,
  reconcileProfile,
  removeProfileItem,
  type SectionId,
  type StoredProfile,
} from "@slayply/core";
import { Button, Icon, Skeleton, Spinner, TextArea } from "@slayply/ui";
import { useCallback, useRef, useState } from "react";
import { useNav } from "../../panel/nav.js";
import { ConfirmButton, Go, Problem, Screen, Working } from "../../panel/parts.js";
import { learnFact, useAction, usePanel, useStored } from "../../panel/services.js";
import { useToast } from "../../panel/toast.js";
import { Entries, Question } from "./question.js";
import { sectionProgress } from "./questionnaire-state.js";
import { resumeReader, useResumeReader } from "./resume-reader.js";
import { ResumeNews, ResumesScreen } from "./resumes.js";
import { neighboursOf, SECTION_GROUPS, sectionOf } from "./sections.js";
import { saveMessage, useAnswers } from "./use-answers.js";

/** Says that typing is being kept, without the person having to do anything. */
function SaveState({ saving, words, bad }: { saving: boolean; words: string; bad: boolean }) {
  return (
    <p role="status" className={bad ? "save-state save-state-bad" : "save-state"}>
      {saving ? <Spinner /> : words && <Icon name={bad ? "alert" : "check"} size={16} />}
      {saving ? "Saving" : words}
    </p>
  );
}

function SectionScreen({ id, onBack }: { id: SectionId; onBack: () => void }) {
  const { answers, change, flush, saving, outcome, errors } = useAnswers();
  const nav = useNav();
  const section = sectionOf(id);
  const message = saveMessage(outcome);
  const { previous, next } = neighboursOf(id);
  if (!section) return null;
  const turnTo = (to: SectionId | undefined) =>
    void flush().then(() => (to ? nav.go("profile", to) : onBack()));
  return (
    <Screen
      title={section.title}
      lead={section.intro}
      onBack={() => turnTo(undefined)}
      backTo="Profile"
      aside={
        <SaveState
          saving={saving}
          words={message ? (message.bad ? "Needs a fix" : "Saved") : ""}
          bad={message?.bad ?? false}
        />
      }
      foot={
        <>
          {previous ? (
            <Button
              icon="back"
              aria-label={`Previous: ${previous.title}`}
              onClick={() => turnTo(previous.id)}
            >
              Previous
            </Button>
          ) : (
            <span />
          )}
          <Button look="primary" onClick={() => turnTo(next?.id)}>
            {next ? `Next: ${next.title}` : "Done"}
          </Button>
        </>
      }
    >
      <section className="block">
        {message?.bad && <Problem>{message.text}</Problem>}
        {!answers && !message?.bad && <Skeleton rows={4} />}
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
    </Screen>
  );
}

/** A resume that is being read writes to these same answers, so typing waits until it is done. */
function Section(props: { id: SectionId; onBack: () => void }) {
  const { busy, pause } = useResumeReader();
  if (!busy) return <SectionScreen {...props} />;
  return (
    <Screen title={sectionOf(props.id)?.title ?? ""} onBack={props.onBack} backTo="Profile">
      <section className="block">
        <Working since={busy.since} note={pause} onCancel={resumeReader.cancel}>
          Reading {busy.name}
        </Working>
        <p>Your resume is being read into this page. It opens for typing as soon as that's done.</p>
      </section>
    </Screen>
  );
}

function SavedAnswers({ onBack }: { onBack: () => void }) {
  const { services } = usePanel();
  const { data, error } = useStored(services.saved.list);
  const action = useAction();
  const toast = useToast();
  return (
    <Screen
      title="Go-to answers"
      lead="What you told a form once, reused word for word. These never go to the AI."
      onBack={onBack}
      backTo="Profile"
    >
      <section className="block">
        {(error || action.error) && <Problem>{error ?? action.error}</Problem>}
        {!data && !error && <Skeleton />}
        {data?.length === 0 && (
          <p>
            None yet. Answer a question on a form with "Remember this" ticked and it lands here.
          </p>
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
                  onConfirm={() =>
                    void action
                      .run(() => services.saved.remove(key))
                      .then((ok) => ok && toast("Forgotten. The next form will ask you."))
                  }
                >
                  Forget
                </ConfirmButton>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Screen>
  );
}

function Facts({ onBack }: { onBack: () => void }) {
  const { services } = usePanel();
  const { data: profile, error } = useStored(services.profile.load);
  const action = useAction();
  const toast = useToast();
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
    if (!(await action.run(() => learnFact(services, text.trim())))) return;
    setText("");
    toast("Fact added");
  };
  return (
    <Screen
      title="Your lore"
      lead="Every answer written for you has to come from these facts. They're built from your profile, and you can add more."
      onBack={onBack}
      backTo="Profile"
    >
      <section className="block">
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
            <Button type="submit" look="primary" busy={action.busy} disabled={text.trim() === ""}>
              Add fact
            </Button>
            <Button look="quiet" icon="file" onClick={() => file.current?.click()}>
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
                  )
                  .then((ok) => ok && toast(`Imported ${chosen.name}`));
              }}
            />
          </div>
        </form>
      </section>
      <section className="block">
        <h2>
          {items.length} {items.length === 1 ? "fact" : "facts"} and stories
        </h2>
        {items.length === 0 && (
          <p>
            None yet. Add your resume or fill in a page of your profile, and they build up here.
          </p>
        )}
        <ul className="rows">
          {items.map(({ id, text: fact, origin }) => (
            <li className="row saved" key={id}>
              <span>{fact}</span>
              {origin === "manual" && (
                <ConfirmButton
                  confirm="Remove it"
                  onConfirm={() =>
                    void change((current, now) => removeProfileItem(current, id, now)).then(
                      (ok) => ok && toast("Fact removed"),
                    )
                  }
                >
                  Remove
                </ConfirmButton>
              )}
            </li>
          ))}
        </ul>
      </section>
    </Screen>
  );
}

function ProfileRoot() {
  const { services, settings } = usePanel();
  const nav = useNav();
  const reader = useResumeReader();
  const load = useCallback(async () => {
    const [answers, resumes, saved, profile] = await Promise.all([
      services.answers.load(),
      services.resumes.list(),
      services.saved.list(),
      services.profile.load(),
    ]);
    return {
      progress: sectionProgress(answers ?? emptyAnswers()),
      resume: (resumes.find(({ id }) => id === settings.resumeId) ?? resumes[0])?.name,
      resumes: resumes.length,
      saved: saved.length,
      facts: (profile?.facts.length ?? 0) + (profile?.stories.length ?? 0),
    };
  }, [services, settings.resumeId]);
  const { data, error } = useStored(load);
  const isIn = (id: SectionId) => {
    const found = data?.progress.find((entry) => entry.id === id);
    return Boolean(found?.entries || found?.filled);
  };
  const all = SECTION_GROUPS.flatMap(({ ids }) => ids);
  const done = all.filter(isIn).length;
  const open = (screen: string) => nav.go("profile", screen);
  return (
    <Screen
      title="Profile"
      lead={
        data
          ? done === all.length
            ? `All ${all.length} pages started. Main character energy.`
            : `${done} of ${all.length} pages started. The more it knows, the less it asks.`
          : undefined
      }
      head={
        data && (
          <div className="slots" aria-hidden="true">
            {all.map((id) => (
              <span key={id} className="slot">
                {isIn(id) && <span className="sticker from-profile" />}
              </span>
            ))}
          </div>
        )
      }
    >
      {error && <Problem>{error}</Problem>}
      {!data && !error && <Skeleton rows={6} />}
      {data && (
        <>
          <section className="block">
            <ul className="lines">
              <Go
                icon="file"
                title="Resume"
                value={
                  reader.busy
                    ? `Reading ${reader.busy.name}`
                    : data.resume
                      ? `${data.resume}${data.resumes > 1 ? `, and ${data.resumes - 1} more` : ""}`
                      : "Add one and most of this fills itself"
                }
                mark={reader.busy ? <Spinner /> : undefined}
                onClick={() => open("resumes")}
              />
              <Go
                icon="copy"
                title="Go-to answers"
                value={data.saved > 0 ? `${data.saved} saved` : "None yet"}
                onClick={() => open("answers")}
              />
              <Go
                icon="profile"
                title="Your lore"
                value={data.facts > 0 ? `${data.facts} facts to write from` : "No facts yet"}
                onClick={() => open("facts")}
              />
            </ul>
          </section>
          {SECTION_GROUPS.map(({ title, ids }) => (
            <section className="block" key={title}>
              <h2>{title}</h2>
              <ul className="lines">
                {ids.map((id) => {
                  const entries = data.progress.find((entry) => entry.id === id)?.entries;
                  return (
                    <Go
                      key={id}
                      title={sectionOf(id)?.title}
                      value={entries ? `${entries} added` : isIn(id) ? "Started" : "Empty"}
                      mark={
                        <span className="slot" aria-hidden="true">
                          {isIn(id) && <span className="sticker from-profile" />}
                        </span>
                      }
                      onClick={() => open(id)}
                    />
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      )}
    </Screen>
  );
}

export function ProfileView() {
  const nav = useNav();
  const screen = nav.screenOf("profile");
  const back = () => nav.go("profile");
  const section = screen && sectionOf(screen);
  const watching = nav.tab === "profile" && screen === "resumes";
  return (
    <>
      <ResumeNews watching={watching} />
      <div className="pane" hidden={screen !== null}>
        <ProfileRoot />
      </div>
      {screen === "resumes" && <ResumesScreen onBack={back} />}
      {screen === "answers" && <SavedAnswers onBack={back} />}
      {screen === "facts" && <Facts onBack={back} />}
      {section && <Section key={section.id} id={section.id} onBack={back} />}
    </>
  );
}
