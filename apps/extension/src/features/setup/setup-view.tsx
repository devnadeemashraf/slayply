import { QUESTIONNAIRE } from "@slayply/core";
import { Button, Icon, Skeleton } from "@slayply/ui";
import { type ReactNode, useCallback, useState } from "react";
import { hasProviderAccess } from "../../ai/provider.js";
import { keyFor } from "../../data/settings.js";
import { Good, Keys, Problem, Screen } from "../../panel/parts.js";
import { useAction, usePanel, usePinned, useShortcut, useStored } from "../../panel/services.js";
import { Question } from "../profile/question.js";
import { useResumeReader } from "../profile/resume-reader.js";
import { ResumePicker } from "../profile/resumes.js";
import { saveMessage, useAnswers } from "../profile/use-answers.js";
import { AiKey } from "../settings/ai-key.js";
import { PrivacyText } from "../settings/privacy-text.js";

const TARGETS = [
  ["targets", "roles"],
  ["targets", "seniority"],
  ["targets", "locations"],
  ["profile", "workMode"],
  ["voice", "enjoys"],
] as const;

const STEPS = [1, 2, 3, 4, 5];

/** One step on its own page. The way on is always in view, however long the step is. */
function Step({
  number,
  title,
  lead,
  onBack,
  action,
  children,
}: {
  number: number;
  title: string;
  lead: ReactNode;
  onBack?: () => void;
  action: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Screen
      key={number}
      title={title}
      lead={lead}
      head={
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
      }
      foot={
        <>
          {onBack ? (
            <Button icon="back" onClick={onBack}>
              Back
            </Button>
          ) : (
            <span />
          )}
          {action}
        </>
      }
    >
      <section className="block setup">{children}</section>
    </Screen>
  );
}

function Targets({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const { answers, change, flush, outcome, errors } = useAnswers();
  const [leaving, setLeaving] = useState(false);
  const message = saveMessage(outcome);
  const leave = (then: () => void) => {
    setLeaving(true);
    void flush().then(then);
  };
  return (
    <Step
      number={4}
      title="What's the dream?"
      lead="Slayply uses this and your profile to tell you how well you match each job."
      onBack={() => leave(onBack)}
      action={
        <Button look="primary" busy={leaving} onClick={() => leave(onDone)}>
          Continue
        </Button>
      }
    >
      {!answers && !message?.bad && <Skeleton rows={4} />}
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

/** The last step: where the icon is, because the icon is the whole product. */
function Pin({ onBack }: { onBack: () => void }) {
  const { services } = usePanel();
  const { run, busy, error } = useAction();
  const pinned = usePinned();
  const keys = useShortcut();
  return (
    <Step
      number={5}
      title="Stick it on your toolbar"
      lead="One click on the icon is how every form gets filled, so keep it close."
      onBack={onBack}
      action={
        <Button
          look="primary"
          busy={busy}
          onClick={() => void run(() => services.settings.set({ setupDone: true }))}
        >
          Finish
        </Button>
      }
    >
      {pinned ? (
        <Good>Pinned. You're all set.</Good>
      ) : (
        <ol className="how">
          <li>Click the puzzle piece in Chrome's toolbar, top right.</li>
          <li>
            Find Slayply and click the pin <Icon name="pin" size={16} /> next to it.
          </li>
        </ol>
      )}
      {keys && (
        <p>
          Prefer the keyboard? <Keys combo={keys} /> does the same.
        </p>
      )}
      {error && <Problem>{error}</Problem>}
    </Step>
  );
}

/** First run. It starts at the first step that is still open, for someone coming from version 1. */
export function SetupView() {
  const { services, settings } = usePanel();
  const { run, busy, error } = useAction();
  const reader = useResumeReader();
  const [moved, setStep] = useState<number | null>(null);
  const load = useCallback(async () => {
    const [connected, resumes] = await Promise.all([
      hasProviderAccess(settings.provider),
      services.resumes.list(),
    ]);
    const files = await Promise.all(resumes.map(({ id }) => services.resumes.file(id)));
    return {
      connected: connected && keyFor(settings, settings.provider) !== "",
      resume: files.some(Boolean),
    };
  }, [services, settings]);
  const { data, error: broken } = useStored(load);
  if (broken) return <Problem>{broken}</Problem>;
  if (!data) return <Skeleton />;
  const step = moved ?? (data.connected ? (data.resume ? 4 : 3) : 2);

  if (!settings.privacyAccepted) {
    return (
      <Step
        number={1}
        title="Job apps are a lot. Slayply's got you."
        lead="One click reads the job and its form, writes each answer from your own facts, and fills it all in. You check it and hit submit."
        action={
          <Button
            look="primary"
            busy={busy}
            onClick={() => void run(services.settings.acceptPrivacy)}
          >
            Agree and continue
          </Button>
        }
      >
        {error && <Problem>{error}</Problem>}
        <h2>Where your data goes</h2>
        <PrivacyText />
      </Step>
    );
  }
  if (step === 2) {
    return (
      <Step
        number={2}
        title="Bring your own AI"
        lead="Slayply runs on your own key, so you pay the provider for what you use and nothing on top."
        action={
          <Button look={data.connected ? "primary" : "quiet"} onClick={() => setStep(3)}>
            {data.connected ? "Continue" : "Do this later"}
          </Button>
        }
      >
        <AiKey onConnected={() => setStep(2)} />
      </Step>
    );
  }
  if (step === 3) {
    return (
      <Step
        number={3}
        title="Drop your resume"
        lead="It fills in your profile, so you type less, and gets attached to forms."
        onBack={() => setStep(2)}
        action={
          <Button
            look={data.resume ? "primary" : "quiet"}
            // What is read lands in the same answers as the next step, so one waits for the other.
            disabled={reader.busy !== null}
            onClick={() => setStep(4)}
          >
            {data.resume ? "Continue" : "Do this later"}
          </Button>
        }
      >
        <ResumePicker again={data.resume} />
        {reader.busy && (
          <p className="aside">This fills in the next step, so hang on, or cancel to skip it.</p>
        )}
        {reader.found && <p>Check it all in Profile whenever.</p>}
      </Step>
    );
  }
  if (step === 4) return <Targets onBack={() => setStep(3)} onDone={() => setStep(5)} />;
  return <Pin onBack={() => setStep(4)} />;
}
