import { emptyAnswers } from "@slayply/core";
import { Icon, Skeleton } from "@slayply/ui";
import { useCallback } from "react";
import { hasProviderAccess, PROVIDERS } from "../../ai/provider.js";
import { hasCredentials } from "../../data/settings.js";
import { useNav } from "../../panel/nav.js";
import { Album, Go, Keys, Problem, Screen } from "../../panel/parts.js";
import { usePanel, usePinned, useShortcut, useStored } from "../../panel/services.js";

/** A step that is done, or one that still needs the person. */
function StepMark({ done, number }: { done: boolean; number: number }) {
  return (
    <span className={done ? "slot slot-done" : "slot slot-need"}>
      {done ? <Icon name="check" size={16} /> : <span aria-hidden="true">{number}</span>}
      <span className="unseen">{done ? "Done: " : "To do: "}</span>
    </span>
  );
}

/** The first page: how to start, whether everything is ready, and where the last jobs are. */
export function HomeView() {
  const { services, settings } = usePanel();
  const { go } = useNav();
  const keys = useShortcut();
  const pinned = usePinned();
  const load = useCallback(async () => {
    const [connected, resumes, answers, jobs] = await Promise.all([
      hasProviderAccess(settings.provider),
      services.resumes.list(),
      services.answers.load(),
      services.jobs.list(),
    ]);
    const resume = resumes.find(({ id }) => id === settings.resumeId) ?? resumes[0];
    return {
      connected: connected && hasCredentials(settings),
      resume: resume?.name ?? null,
      roles: (answers ?? emptyAnswers()).targets.roles ?? [],
      jobs: jobs.slice(0, 3),
    };
  }, [services, settings]);
  const { data, error } = useStored(load);
  const { name } = PROVIDERS[settings.provider];
  const checks = data && [
    {
      title: settings.provider === "codex" ? "Local Codex" : `${name} key`,
      done: data.connected,
      value:
        settings.provider === "codex"
          ? data.connected
            ? "Set up on this computer"
            : "Allow access in Settings"
          : data.connected
            ? "Connected"
            : "Add your key, so answers get written",
      open: () => go("settings", "ai"),
    },
    {
      title: "Resume",
      done: data.resume !== null,
      value: data.resume ?? "Add a PDF, so it can be attached",
      open: () => go("profile", "resumes"),
    },
    {
      title: "Roles you want",
      done: data.roles.length > 0,
      value: data.roles.join(", ") || "Say what you're after, so your match means something",
      open: () => go("profile", "targets"),
    },
  ];
  const ready = checks?.every(({ done }) => done);
  return (
    <Screen
      title="Ready when you are"
      head={
        <>
          <Album />
          <ol className="how">
            <li>Open a job application.</li>
            <li>
              Click the Slayply icon in the toolbar
              {keys && (
                <>
                  , or press <Keys combo={keys} />
                </>
              )}
              .
            </li>
            <li>Check it, fix it, hit submit yourself.</li>
          </ol>
          {pinned === false && (
            <p className="tip">
              <Icon name="pin" /> Can't see the icon? Click the puzzle piece in Chrome's toolbar and
              pin Slayply.
            </p>
          )}
        </>
      }
    >
      {error && <Problem>{error}</Problem>}
      {!data && !error && <Skeleton />}
      {checks && (
        <section className="block">
          <h2>{ready ? "You're all set" : "Before you go"}</h2>
          <ul className="lines">
            {checks.map(({ title, done, value, open }, index) => (
              <Go
                key={title}
                title={title}
                value={value}
                mark={<StepMark done={done} number={index + 1} />}
                onClick={open}
              />
            ))}
          </ul>
        </section>
      )}
      {data && data.jobs.length > 0 && (
        <section className="block">
          <h2>Latest jobs</h2>
          <ul className="lines">
            {data.jobs.map(({ id, title, company }) => (
              <Go
                key={id}
                icon="jobs"
                title={title}
                value={company}
                onClick={() => go("jobs", id)}
              />
            ))}
          </ul>
        </section>
      )}
    </Screen>
  );
}
