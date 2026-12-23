import { type ModelInfo, PROVIDER_IDS, type ProviderId } from "@slayply/providers";
import { Button, SelectField, TextField } from "@slayply/ui";
import { type FormEvent, useEffect, useState } from "react";
import { listModels, tryOut } from "../../ai/ask.js";
import {
  askProviderAccess,
  explainFailure,
  explainWait,
  hasProviderAccess,
  PROVIDERS,
} from "../../ai/provider.js";
import { keyFor } from "../../data/settings.js";
import { Problem } from "../../panel/parts.js";
import { dataChanged, useAction, usePanel } from "../../panel/services.js";

const EFFORT_WORDS = { "": "Recommended", low: "Low", medium: "Medium", high: "High" };

/** Provider, key and permission in one step. "Works" means that a model has really answered. */
export function AiKey({ onConnected }: { onConnected?: () => void }) {
  const { services, settings } = usePanel();
  const { run, busy, error } = useAction();
  const [provider, setProvider] = useState(settings.provider);
  const [input, setInput] = useState("");
  const [allowed, setAllowed] = useState(true);
  const [found, setFound] = useState<ModelInfo[]>([]);
  const choice = useAction();
  const [answered, setAnswered] = useState("");
  const [pause, setPause] = useState<string | null>(null);
  const { name, keyUrl, keyLooks } = PROVIDERS[provider];
  const saved = keyFor(settings, provider);

  useEffect(() => {
    let live = true;
    setFound([]);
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

  /** Asks the model in use one small question and shows which model answered. */
  async function test(): Promise<void> {
    setAnswered("");
    const now = await services.settings.load();
    try {
      await tryOut(now, (ms) => setPause(ms === null ? null : explainWait(ms, now.provider)));
      const list = await listModels(now.provider, keyFor(now, now.provider));
      setFound(list);
      setAnswered((list.find(({ id }) => id === now.model) ?? list[0])?.displayName ?? "");
    } catch (error) {
      throw new Error(explainFailure(error, now.provider));
    }
  }

  const connect = (event: FormEvent) => {
    event.preventDefault();
    // Asked first: Chrome shows the question only directly inside the click.
    const access = askProviderAccess(provider);
    void run(async () => {
      if (!(await access))
        throw new Error(`Chrome has to allow ${name} first. Hit the button again and say yes.`);
      setAllowed(true);
      const key = input.trim() || saved;
      if (key === "") throw new Error(`Paste your ${name} key first.`);
      if (input.trim()) {
        const result = await services.settings.saveKey(input, provider);
        if (!result.ok) throw new Error("That doesn't look like a key. Copy it again.");
      }
      setFound(
        await listModels(provider, key).catch((error: unknown) => {
          throw new Error(explainFailure(error, provider));
        }),
      );
      onConnected?.();
      const model = settings.provider === provider ? settings.model : "";
      await services.settings.setAi({ provider, model, effort: settings.effort });
      setInput("");
      // The key is good. If the model is not, the person needs the list of models to pick another.
      dataChanged();
      await test();
    });
  };

  const working = saved !== "" && allowed && settings.provider === provider;
  const choose = (patch: { model?: string; effort?: typeof settings.effort }) =>
    void choice.run(async () => {
      await services.settings.setAi({
        provider: settings.provider,
        model: settings.model,
        effort: settings.effort,
        ...patch,
      });
      dataChanged();
      if (patch.model !== undefined) await test();
    });
  return (
    <form className="stack" onSubmit={connect}>
      <SelectField
        label="AI provider"
        value={provider}
        onChange={(event) => {
          setProvider(event.target.value as ProviderId);
          setAnswered("");
        }}
      >
        {PROVIDER_IDS.map((id) => (
          <option key={id} value={id}>
            {PROVIDERS[id].name}
          </option>
        ))}
      </SelectField>
      <TextField
        label={`${name} API key`}
        type="password"
        autoComplete="off"
        spellCheck={false}
        placeholder={saved ? `Saved, ends in ${saved.slice(-4)}` : `${keyLooks}…`}
        hint={
          <>
            Stays in this browser and goes only to {name}.{" "}
            <a href={keyUrl} target="_blank" rel="noreferrer">
              Get a key
            </a>
          </>
        }
        error={error}
        value={input}
        onChange={(event) => setInput(event.target.value)}
      />
      <div className="actions">
        <Button type="submit" look={working && !input ? "plain" : "primary"} disabled={busy}>
          {busy
            ? "Checking"
            : !saved || input
              ? "Save and test"
              : allowed
                ? "Test"
                : `Allow ${name}`}
        </Button>
        {saved && (
          <Button
            look="quiet"
            disabled={busy}
            onClick={() => void run(() => services.settings.clearKey(provider))}
          >
            Remove key
          </Button>
        )}
        {working && answered && !busy && !choice.busy && (
          <p role="status">Key works. {answered} answered.</p>
        )}
      </div>
      {pause && <p role="status">{pause}</p>}
      {working && found.length > 0 && (
        <>
          <SelectField
            label="Model"
            hint={choice.busy ? "Giving it a go." : undefined}
            disabled={busy || choice.busy}
            value={settings.model}
            onChange={(event) => choose({ model: event.target.value })}
          >
            <option value="">Recommended ({found[0]?.displayName})</option>
            {found.map(({ id, displayName }) => (
              <option key={id} value={id}>
                {displayName}
              </option>
            ))}
          </SelectField>
          {choice.error && <Problem>{choice.error}</Problem>}
          <SelectField
            label="Thinking effort"
            hint="Higher is slower and costs more."
            value={settings.effort}
            onChange={(event) => choose({ effort: event.target.value as typeof settings.effort })}
          >
            {Object.entries(EFFORT_WORDS).map(([value, words]) => (
              <option key={value} value={value}>
                {words}
              </option>
            ))}
          </SelectField>
        </>
      )}
    </form>
  );
}
