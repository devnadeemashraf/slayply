import { Button, SelectField, Switch, THEMES, type Theme } from "@slayply/ui";
import { useRef, useState } from "react";
import { exportBackup, importBackup, serializeBackup, wipeLocalData } from "../../data/backup.js";
import { ConfirmButton, More, Problem } from "../../panel/parts.js";
import { useAction, usePanel } from "../../panel/services.js";
import { AiKey } from "./ai-key.js";
import { downloadText } from "./download.js";
import { PrivacyText } from "./privacy-text.js";

const THEME_WORDS: Record<Theme, string> = { auto: "Same as Chrome", light: "Light", dark: "Dark" };

function YourData() {
  const { services } = usePanel();
  const { run, busy, error } = useAction();
  const [done, setDone] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const [incoming, setIncoming] = useState<File | null>(null);

  const save = () =>
    run(async () => {
      const text = serializeBackup(await exportBackup(services.db));
      const day = new Date().toISOString().slice(0, 10);
      downloadText(`slayply-backup-${day}.json`, text, "application/json");
      setDone("Backup saved. Your API keys aren't in it.");
    });
  const restore = (chosen: File) =>
    run(async () => {
      setIncoming(null);
      const result = await importBackup(services.db, await chosen.text());
      if (!result.ok) throw new Error(result.message);
      setDone(`Restored ${result.resumes} resumes and ${result.jobs} jobs.`);
    });
  return (
    <section className="block">
      <h2>Your data</h2>
      <p>
        All yours, all on this device. A backup holds your profile, resumes, saved answers and jobs,
        so keep it somewhere private.
      </p>
      <div className="actions">
        <Button disabled={busy} onClick={() => void save()}>
          Save a backup
        </Button>
        <Button disabled={busy} onClick={() => file.current?.click()}>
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
      {error && <Problem>{error}</Problem>}
      {done && !error && <p role="status">{done}</p>}
      <ConfirmButton
        confirm="Delete all of it"
        disabled={busy}
        onConfirm={() => void run(() => wipeLocalData(services.db, services.settings))}
      >
        Delete everything from this browser
      </ConfirmButton>
    </section>
  );
}

export function SettingsView() {
  const { services, settings } = usePanel();
  const { run, error } = useAction();
  return (
    <>
      <section className="block">
        <h2>AI</h2>
        <AiKey />
      </section>
      <section className="block">
        <h2>LinkedIn</h2>
        <Switch
          checked={settings.linkedin}
          onChange={(linkedin) => void run(() => services.settings.set({ linkedin }))}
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
        <h2>Looks</h2>
        <SelectField
          label="Theme"
          value={settings.theme}
          onChange={(event) =>
            void run(() => services.settings.set({ theme: event.target.value as Theme }))
          }
        >
          {THEMES.map((theme) => (
            <option key={theme} value={theme}>
              {THEME_WORDS[theme]}
            </option>
          ))}
        </SelectField>
      </section>
      <YourData />
      {error && <Problem>{error}</Problem>}
      <section className="block">
        <More summary="Where your data goes">
          <PrivacyText />
        </More>
      </section>
    </>
  );
}
