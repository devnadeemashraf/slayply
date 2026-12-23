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

const TOTAL = 4;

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
      <h1>{title}</h1>
      {children}
      <div className="setup-foot">
        {action}
        <p className="aside">
          Step {number} of {TOTAL}
        </p>
      </div>
    </section>
  );
}

function Targets({ onDone }: { onDone: () => void }) {
  const { answers, change, flush, outcome, errors } = useAnswers();
  const message = saveMessage(outcome);
  return (
    <Step
      number={4}
      title="What are you looking for?"
      action={
        <Button look="primary" onClick={() => void flush().then(onDone)}>
          Finish
        </Button>
      }
    >
      <p>Your match with each job is worked out from this and your profile.</p>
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
        title="One click fills the application. You press submit."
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
          Slayply reads the job and its form, writes each answer from your own facts, and fills it
          all in. You check it and send it.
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
        title="Connect your AI"
        action={
          <Button look={data.connected ? "primary" : "quiet"} onClick={() => setPassed(2)}>
            {data.connected ? "Continue" : "Do this later"}
          </Button>
        }
      >
        <p>
          Slayply uses your own key, so you pay the provider directly for what you use. Nothing is
          added on top.
        </p>
        <AiKey onConnected={() => setPassed(1)} />
      </Step>
    );
  }
  if (passed < 3) {
    return (
      <Step
        number={3}
        title="Add your resume"
        action={
          <Button look={data.resume ? "primary" : "quiet"} onClick={() => setPassed(3)}>
            {data.resume ? "Continue" : "Do this later"}
          </Button>
        }
      >
        <p>
          Slayply fills in your profile from it, so you answer less by hand, and attaches it to
          forms. It must be a PDF with text you can select.
        </p>
        <ResumePicker onDone={setFound}>
          {data.resume ? "Add another resume" : "Add resume"}
        </ResumePicker>
        {found && <p role="status">{found} You can check it all in Profile.</p>}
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
