import { QUESTIONNAIRE } from "@slayply/core";
import { Button } from "@slayply/ui";
import { type ReactNode, useCallback, useState } from "react";
import { hasProviderAccess } from "../../ai/provider.js";
import { keyFor } from "../../data/settings.js";
import { Problem } from "../../panel/parts.js";
import { useAction, usePanel, useStored } from "../../panel/services.js";
import { Question } from "../profile/question.js";
import { ResumePicker } from "../profile/resumes.js";
import { saveMessage, useAnswers } from "../profile/use-answers.js";
import { AiKey } from "../settings/ai-key.js";
import { PrivacyText } from "../settings/privacy-text.js";

const TARGETS = [
  ["targets", "roles"],
  ["targets", "seniority"],
  ["targets", "locations"],
  ["profile", "workMode"],
] as const;

/** Each finished step is a sticker in its slot. */
const STEPS = [1, 2, 3, 4];

function Step({
  number,
  title,
  action,
  children,
}: {
  number: number;
  title: string;
  action: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="block setup">
      <div className="setup-top">
        <div className="setup-steps">
          {STEPS.map((step) => (
            <span
              key={step}
              className={step === number ? "slot slot-need" : "slot"}
              aria-hidden="true"
            >
              {step < number ? <span className="sticker from-you">{step}</span> : step}
            </span>
          ))}
          <p className="aside">
            Step {number} of {STEPS.length}
          </p>
        </div>
        <h1>{title}</h1>
      </div>
      {children}
      <div className="actions">{action}</div>
    </section>
  );
}

function Targets({ onDone }: { onDone: () => void }) {
  const { answers, change, flush, outcome, errors } = useAnswers();
  const message = saveMessage(outcome);
  return (
    <Step
      number={4}
      title="What's the dream?"
      action={
        <Button look="primary" onClick={() => void flush().then(onDone)}>
          Finish
        </Button>
      }
    >
      <p>Slayply uses this and your profile to tell you how well you match each job.</p>
      {answers && (
        <div className="stack">
          {TARGETS.map(([section, path]) => {
            const def = QUESTIONNAIRE.find(({ id }) => id === section)?.questions.find(
              (question) => question.path === path,
            );
            return (
              def && (
                <Question
                  key={path}
                  def={def}
                  path={[section, path]}
                  answers={answers}
                  change={change}
                  errors={errors}
                />
              )
            );
          })}
        </div>
      )}
      {message?.bad && <Problem>{message.text}</Problem>}
    </Step>
  );
}

/** First run. It starts at the first step that is still open, for someone coming from version 1. */
export function SetupView() {
  const { services, settings } = usePanel();
  const { run, busy, error } = useAction();
  const [moved, setPassed] = useState<number | null>(null);
  const [found, setFound] = useState("");
  const load = useCallback(async () => {
    const [connected, answers, resumes] = await Promise.all([
      hasProviderAccess(settings.provider),
      services.answers.load(),
      services.resumes.list(),
    ]);
    const files = await Promise.all(resumes.map(({ id }) => services.resumes.file(id)));
    return {
      connected: connected && keyFor(settings, settings.provider) !== "",
      resume: files.some(Boolean),
      targets: (answers?.targets.roles?.length ?? 0) > 0,
    };
  }, [services, settings]);
  const { data } = useStored(load);
  if (!data) return null;
  const passed = moved ?? (data.connected ? (data.resume ? 3 : 2) : 1);
  const finish = () => void run(() => services.settings.set({ setupDone: true }));

  if (!settings.privacyAccepted) {
    return (
      <Step
        number={1}
        title="Job apps are a lot. Slayply's got you."
        action={
          <Button
            look="primary"
            disabled={busy}
            onClick={() => void run(services.settings.acceptPrivacy)}
          >
            Agree and continue
          </Button>
        }
      >
        <p>
          One click reads the job and its form, writes each answer from your own facts, and fills it
          all in. You check it and hit submit.
        </p>
        <h2>Where your data goes</h2>
        <PrivacyText />
        {error && <Problem>{error}</Problem>}
      </Step>
    );
  }
  if (passed < 2) {
    return (
      <Step
        number={2}
        title="Bring your own AI"
        action={
          <Button look={data.connected ? "primary" : "quiet"} onClick={() => setPassed(2)}>
            {data.connected ? "Continue" : "Later"}
          </Button>
        }
      >
        <p>
          Slayply runs on your own key, so you pay the provider for what you use and nothing on top.
        </p>
        <AiKey onConnected={() => setPassed(1)} />
      </Step>
    );
  }
  if (passed < 3) {
    return (
      <Step
        number={3}
        title="Drop your resume"
        action={
          <Button look={data.resume ? "primary" : "quiet"} onClick={() => setPassed(3)}>
            {data.resume ? "Continue" : "Later"}
          </Button>
        }
      >
        <p>
          It fills in your profile, so you type less, and gets attached to forms. It has to be a PDF
          with text you can select.
        </p>
        <ResumePicker onDone={setFound}>
          {data.resume ? "Add another resume" : "Add resume"}
        </ResumePicker>
        {found && <p role="status">{found} Check it all in Profile whenever.</p>}
      </Step>
    );
  }
  return (
    <>
      <Targets onDone={finish} />
      {error && <Problem>{error}</Problem>}
    </>
  );
}
