import { Button, Icon, Segments, Switch, THEMES, type Theme } from "@slayply/ui";
import { useRef, useState } from "react";
import { PROVIDERS } from "../../ai/provider.js";
import { exportBackup, importBackup, serializeBackup, wipeLocalData } from "../../data/backup.js";
import { hasCredentials } from "../../data/settings.js";
import { ISSUES_URL, RELEASES_URL, SITE_URL, SOURCE_URL } from "../../links.js";
import { useNav } from "../../panel/nav.js";
import { ConfirmButton, Go, Good, Keys, Problem, Screen } from "../../panel/parts.js";
import { useAction, usePanel, useShortcut } from "../../panel/services.js";
import { useToast } from "../../panel/toast.js";
import { AiKey } from "./ai-key.js";
import { downloadText } from "./download.js";
import { PrivacyText } from "./privacy-text.js";

const THEME_WORDS: Record<Theme, string> = { auto: "Same as Chrome", light: "Light", dark: "Dark" };

function DataScreen({ onBack }: { onBack: () => void }) {
  const { services } = usePanel();
  const { go } = useNav();
  const saving = useAction();
  const restoring = useAction();
  const wiping = useAction();
  const toast = useToast();
  const [done, setDone] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const [incoming, setIncoming] = useState<File | null>(null);
  const busy = saving.busy || restoring.busy || wiping.busy;
  const error = saving.error ?? restoring.error ?? wiping.error;

  const save = () => {
    setDone("");
    return saving.run(async () => {
      const text = serializeBackup(await exportBackup(services.db));
      const day = new Date().toISOString().slice(0, 10);
      downloadText(`slayply-backup-${day}.json`, text, "application/json");
      setDone("Backup saved to your downloads. Your API keys aren't in it.");
    });
  };
  const restore = (chosen: File) => {
    setDone("");
    return restoring.run(async () => {
      setIncoming(null);
      const result = await importBackup(services.db, await chosen.text());
      if (!result.ok) throw new Error(result.message);
      await chrome.storage.session.clear();
      setDone(`Restored ${result.resumes} resumes and ${result.jobs} jobs.`);
    });
  };
  return (
    <Screen
      title="Your data"
      lead="All yours, all on this device."
      onBack={onBack}
      backTo="Settings"
    >
      <section className="block">
        {error && <Problem>{error}</Problem>}
        {done && !error && !busy && <Good>{done}</Good>}
        <h2>Backup</h2>
        <p>
          A backup holds your profile, resumes, saved answers and jobs, so keep it somewhere
          private.
        </p>
        <div className="actions">
          <Button busy={saving.busy} disabled={busy && !saving.busy} onClick={() => void save()}>
            Save a backup
          </Button>
          <Button
            busy={restoring.busy}
            disabled={busy && !restoring.busy}
            onClick={() => file.current?.click()}
          >
            Restore a backup
          </Button>
          <input
            ref={file}
            hidden
            type="file"
            accept="application/json,.json"
            aria-label="Backup file"
            onChange={(event) => {
              setIncoming(event.target.files?.[0] ?? null);
              event.target.value = "";
            }}
          />
        </div>
        {incoming && (
          <div className="notice">
            <p>Heads up: restoring {incoming.name} replaces everything saved here now.</p>
            <div className="actions">
              <Button look="danger" onClick={() => void restore(incoming)}>
                Replace my data
              </Button>
              <Button look="quiet" onClick={() => setIncoming(null)}>
                Keep what I have
              </Button>
            </div>
          </div>
        )}
      </section>
      <section className="block">
        <h2>Start over</h2>
        <p>Deletes your profile, resumes, answers, jobs, settings and keys. There is no undo.</p>
        <div className="actions">
          <ConfirmButton
            confirm="Delete all of it"
            busy={wiping.busy}
            disabled={busy}
            onConfirm={() =>
              void wiping
                .run(async () => {
                  await Promise.all([
                    wipeLocalData(services.db, services.settings),
                    chrome.storage.session.clear(),
                  ]);
                })
                .then((ok) => {
                  if (!ok) return;
                  go("settings");
                  go("apply");
                  toast("Everything is deleted");
                })
            }
          >
            Delete everything from this browser
          </ConfirmButton>
        </div>
      </section>
    </Screen>
  );
}

function Link({ href, children }: { href: string; children: string }) {
  return (
    <li>
      <a className="go" href={href} target="_blank" rel="noreferrer">
        <span className="go-words">
          <span className="go-title">{children}</span>
        </span>
        <Icon name="open" />
      </a>
    </li>
  );
}

function SettingsRoot() {
  const { services, settings } = usePanel();
  const { go } = useNav();
  const { run, error } = useAction();
  const toast = useToast();
  const keys = useShortcut();
  const { name } = PROVIDERS[settings.provider];
  const connected = hasCredentials(settings);
  return (
    <Screen title="Settings">
      {error && <Problem>{error}</Problem>}
      <section className="block">
        <ul className="lines">
          <Go
            icon="key"
            title="AI"
            value={
              connected
                ? `${name}, ${settings.model || "recommended model"}`
                : "No key yet. Add one"
            }
            onClick={() => go("settings", "ai")}
          />
          <Go
            icon="file"
            title="Your data"
            value="Back up, restore or delete"
            onClick={() => go("settings", "data")}
          />
          <Go
            icon="eye"
            title="Privacy"
            value="What stays, what gets sent, and where"
            onClick={() => go("settings", "privacy")}
          />
        </ul>
      </section>
      <section className="block">
        <h2>Looks</h2>
        <Segments
          label="Theme"
          hideLabel
          options={THEMES.map((theme) => ({ value: theme, label: THEME_WORDS[theme] }))}
          value={settings.theme}
          onChange={(theme) => void run(() => services.settings.set({ theme }))}
        />
      </section>
      <section className="block">
        <h2>Shortcut</h2>
        <div className="split">
          <p>{keys ? <Keys combo={keys} /> : "Not set"}</p>
          <Button onClick={() => void chrome.tabs.create({ url: "chrome://extensions/shortcuts" })}>
            Change it in Chrome
          </Button>
        </div>
      </section>
      <section className="block">
        <h2>LinkedIn</h2>
        <Switch
          checked={settings.linkedin}
          onChange={(linkedin) =>
            void run(() => services.settings.set({ linkedin })).then(
              (ok) => ok && toast(`Easy Apply is ${linkedin ? "on" : "off"}`),
            )
          }
        >
          Fill Easy Apply forms
        </Switch>
        <p className="aside">
          LinkedIn's{" "}
          <a href="https://www.linkedin.com/legal/user-agreement" target="_blank" rel="noreferrer">
            user agreement
          </a>{" "}
          bans browser extensions that automate its site, and it can restrict accounts that use
          them. Slayply fills only the form you click, one at a time, but the risk is yours.
        </p>
      </section>
      <section className="block">
        <h2>Help and about</h2>
        <ul className="lines">
          <Link href={SITE_URL}>How it works</Link>
          <Link href={ISSUES_URL}>Report a problem</Link>
          <Link href={RELEASES_URL}>What's new</Link>
          <Link href={SOURCE_URL}>Source code</Link>
        </ul>
        <p className="aside">
          Slayply {chrome.runtime.getManifest().version}. Free, open source, and it never submits
          for you.
        </p>
      </section>
    </Screen>
  );
}

export function SettingsView() {
  const nav = useNav();
  const screen = nav.screenOf("settings");
  const back = () => nav.go("settings");
  return (
    <>
      <div className="pane" hidden={screen !== null}>
        <SettingsRoot />
      </div>
      {screen === "ai" && (
        <Screen
          title="AI"
          lead="Use an API key or connect to Codex on this computer. Your provider’s rates apply."
          onBack={back}
          backTo="Settings"
        >
          <section className="block">
            <AiKey />
          </section>
        </Screen>
      )}
      {screen === "data" && <DataScreen onBack={back} />}
      {screen === "privacy" && (
        <Screen title="Where your data goes" onBack={back} backTo="Settings">
          <section className="block">
            <PrivacyText />
          </section>
        </Screen>
      )}
    </>
  );
}
