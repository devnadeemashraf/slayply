import { type ModelInfo, PROVIDER_IDS } from "@slayply/providers";
import { Button, IconButton, Segments, SelectField, Skeleton, TextField } from "@slayply/ui";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { listModels, tryOut } from "../../ai/ask.js";
import {
  askProviderAccess,
  explainFailure,
  explainWait,
  hasProviderAccess,
  PROVIDERS,
} from "../../ai/provider.js";
import { keyFor } from "../../data/settings.js";
import { ConfirmButton, Good, Problem, Working } from "../../panel/parts.js";
import { dataChanged, useAction, usePanel } from "../../panel/services.js";

const EFFORTS = [
  { value: "", label: "Auto" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
] as const;

/** What is being checked, and the way to stop it. */
type Check = { words: string; since: number; stop: AbortController };

/** Provider, key and permission in one step. "Works" means that a model has really answered. */
export function AiKey({ onConnected }: { onConnected?: () => void }) {
  const { services, settings } = usePanel();
  const { run, busy, error } = useAction();
  const effort = useAction();
  const [provider, setProvider] = useState(settings.provider);
  const [input, setInput] = useState("");
  const [shown, setShown] = useState(false);
  const [changing, setChanging] = useState(false);
  const [allowed, setAllowed] = useState(true);
  const [found, setFound] = useState<ModelInfo[] | null>(null);
  const [check, setCheck] = useState<Check | null>(null);
  const [pause, setPause] = useState<string | null>(null);
  const [answered, setAnswered] = useState("");
  const running = useRef<AbortController | null>(null);
  const { name, keyUrl, keyLooks } = PROVIDERS[provider];
  const saved = keyFor(settings, provider);

  useEffect(() => {
    let live = true;
    setFound(null);
    void hasProviderAccess(provider).then(async (access) => {
      if (!live) return;
      setAllowed(access);
      if (!access || !saved) return;
      const list = await listModels(provider, saved).catch(() => []);
      if (live) setFound(list);
    });
    return () => {
      live = false;
    };
  }, [provider, saved]);
  // Nobody is left to read the answer, so do not pay for one.
  useEffect(() => () => running.current?.abort(), []);

  /** Does one thing with the provider, saying what it is, until it is done or stopped. */
  const checking = useCallback(
    (words: string, task: (say: (words: string) => void, stop: AbortSignal) => Promise<void>) =>
      run(async () => {
        const stop = new AbortController();
        running.current = stop;
        const since = Date.now();
        const say = (now: string) => setCheck({ words: now, since, stop });
        setAnswered("");
        say(words);
        try {
          await task(say, stop.signal);
        } catch (error) {
          if (!stop.signal.aborted) throw error;
        } finally {
          setCheck(null);
          setPause(null);
        }
      }),
    [run],
  );

  /** Asks the model in use one small question and shows which model answered. */
  async function test(say: (words: string) => void, signal: AbortSignal): Promise<void> {
    const now = await services.settings.load();
    const who = PROVIDERS[now.provider].name;
    say(`Asking ${who} to say hi`);
    try {
      await tryOut(now, signal, (ms) =>
        setPause(ms === null ? null : explainWait(ms, now.provider)),
      );
      const list = await listModels(now.provider, keyFor(now, now.provider));
      setFound(list);
      setAnswered((list.find(({ id }) => id === now.model) ?? list[0])?.displayName ?? "");
    } catch (error) {
      if (signal.aborted) throw error;
      throw new Error(explainFailure(error, now.provider));
    }
  }

  const connect = (event: FormEvent) => {
    event.preventDefault();
    // Asked first: Chrome shows the question only directly inside the click.
    const access = askProviderAccess(provider);
    void checking(`Waiting for Chrome to allow ${name}`, async (say, signal) => {
      if (!(await access))
        throw new Error(`Chrome has to allow ${name} first. Hit the button again and say yes.`);
      setAllowed(true);
      const key = input.trim() || saved;
      if (key === "") throw new Error(`Paste your ${name} key first.`);
      if (input.trim()) {
        const result = await services.settings.saveKey(input, provider);
        if (!result.ok) throw new Error("That doesn't look like a key. Copy it again.");
      }
      say(`Checking your key with ${name}`);
      setFound(
        await listModels(provider, key).catch((error: unknown) => {
          throw new Error(explainFailure(error, provider));
        }),
      );
      onConnected?.();
      const model = settings.provider === provider ? settings.model : "";
      await services.settings.setAi({ provider, model, effort: settings.effort });
      setInput("");
      setShown(false);
      setChanging(false);
      // The key is good. If the model is not, the person needs the list of models to pick another.
      dataChanged();
      signal.throwIfAborted();
      await test(say, signal);
    });
  };

  const choose = (patch: { model?: string; effort?: typeof settings.effort }) =>
    services.settings
      .setAi({
        provider: settings.provider,
        model: settings.model,
        effort: settings.effort,
        ...patch,
      })
      .then(dataChanged);

  const working = saved !== "" && allowed && settings.provider === provider;
  const asksForKey = saved === "" || changing;
  return (
    <form className="stack" onSubmit={connect}>
      <Segments
        label="AI provider"
        disabled={busy}
        options={PROVIDER_IDS.map((id) => ({ value: id, label: PROVIDERS[id].name }))}
        value={provider}
        onChange={(id) => {
          setProvider(id);
          setAnswered("");
          setInput("");
          setChanging(false);
        }}
      />
      {asksForKey ? (
        <div className="with-button">
          <TextField
            label={`${name} API key`}
            type={shown ? "text" : "password"}
            autoComplete="off"
            spellCheck={false}
            placeholder={`${keyLooks}…`}
            hint={
              <>
                Stays in this browser and goes only to {name}.{" "}
                <a href={keyUrl} target="_blank" rel="noreferrer">
                  Get a key
                </a>
              </>
            }
            value={input}
            disabled={busy}
            onChange={(event) => setInput(event.target.value)}
          />
          <IconButton
            icon={shown ? "hide" : "eye"}
            label={shown ? "Hide key" : "Show key"}
            onClick={() => setShown(!shown)}
          />
        </div>
      ) : (
        <p>
          <strong>{name} key saved.</strong> It ends in <code>{saved.slice(-4)}</code>
          {!allowed && `, but Chrome hasn't allowed Slayply to reach ${name} yet`}.
        </p>
      )}
      {check ? (
        <Working since={check.since} note={pause} onCancel={() => check.stop.abort()}>
          {check.words}
        </Working>
      ) : (
        <>
          {error && <Problem>{error}</Problem>}
          {working && answered && !busy && (
            <Good>
              <strong>Key works.</strong> {answered} answered.
            </Good>
          )}
          <div className="actions">
            <Button type="submit" look={working && !changing ? "plain" : "primary"} busy={busy}>
              {asksForKey ? "Save and test" : allowed ? "Test" : `Allow ${name}`}
            </Button>
            {changing && (
              <Button
                look="quiet"
                onClick={() => {
                  setChanging(false);
                  setInput("");
                }}
              >
                Keep the old one
              </Button>
            )}
            {saved && !changing && (
              <>
                <Button look="quiet" onClick={() => setChanging(true)}>
                  Change key
                </Button>
                <ConfirmButton
                  confirm="Remove it"
                  onConfirm={() => {
                    setAnswered("");
                    void run(() => services.settings.clearKey(provider));
                  }}
                >
                  Remove key
                </ConfirmButton>
              </>
            )}
          </div>
        </>
      )}
      {working && found === null && !check && <Skeleton rows={2} label="Loading models" />}
      {working && found && found.length > 0 && (
        <>
          <SelectField
            label="Model"
            hint="Recommended picks a good one that your plan includes."
            disabled={busy}
            value={settings.model}
            onChange={(event) => {
              const model = event.target.value;
              void checking("Switching model", async (say, signal) => {
                await choose({ model });
                await test(say, signal);
              });
            }}
          >
            <option value="">Recommended ({found[0]?.displayName})</option>
            {found.map(({ id, displayName }) => (
              <option key={id} value={id}>
                {displayName}
              </option>
            ))}
          </SelectField>
          <Segments
            label="Thinking effort"
            options={EFFORTS}
            value={settings.effort}
            onChange={(value) => void effort.run(() => choose({ effort: value }))}
          />
          <p className="aside">Auto lets each question decide. Higher is slower and costs more.</p>
          {effort.error && <Problem>{effort.error}</Problem>}
        </>
      )}
    </form>
  );
}
