import {
  createProviderClient,
  type ModelInfo,
  PROVIDER_IDS,
  type ProviderId,
} from "@slayply/providers";
import { Button, SelectField, TextField } from "@slayply/ui";
import { type FormEvent, useEffect, useState } from "react";
import {
  askProviderAccess,
  explainFailure,
  hasProviderAccess,
  PROVIDERS,
} from "../../ai/provider.js";
import { keyFor } from "../../data/settings.js";
import { useAction, usePanel } from "../../panel/services.js";

const EFFORT_WORDS = { "": "Model's default", low: "Low", medium: "Medium", high: "High" };

const models = (provider: ProviderId, apiKey: string) =>
  createProviderClient(provider)
    .listModels(apiKey, AbortSignal.timeout(20_000))
    .catch((error: unknown) => {
      throw new Error(explainFailure(error, provider));
    });

/** Provider, key and permission in one step. The key is tried before it is called working. */
export function AiKey({ onConnected }: { onConnected?: () => void }) {
  const { services, settings } = usePanel();
  const { run, busy, error } = useAction();
  const [provider, setProvider] = useState(settings.provider);
  const [input, setInput] = useState("");
  const [allowed, setAllowed] = useState(true);
  const [found, setFound] = useState<ModelInfo[]>([]);
  const { name, keyUrl, keyLooks } = PROVIDERS[provider];
  const saved = keyFor(settings, provider);

  useEffect(() => {
    let live = true;
    setFound([]);
    void hasProviderAccess(provider).then(async (access) => {
      if (!live) return;
      setAllowed(access);
      if (!access || !saved) return;
      const list = await models(provider, saved).catch(() => []);
      if (live) setFound(list);
    });
    return () => {
      live = false;
    };
  }, [provider, saved]);

  const connect = (event: FormEvent) => {
    event.preventDefault();
    // Asked first: Chrome shows the question only directly inside the click.
    const access = askProviderAccess(provider);
    void run(async () => {
      if (!(await access)) throw new Error(`Slayply needs Chrome's permission to reach ${name}.`);
      setAllowed(true);
      const key = input.trim() || saved;
      if (key === "") throw new Error(`Paste your ${name} key first.`);
      if (input.trim()) {
        const result = await services.settings.saveKey(input, provider);
        if (!result.ok) throw new Error("That does not look like a key. Copy it again.");
      }
      setFound(await models(provider, key));
      onConnected?.();
      const model = settings.provider === provider ? settings.model : "";
      await services.settings.setAi({ provider, model, effort: settings.effort });
      setInput("");
    });
  };

  const working = saved !== "" && allowed && settings.provider === provider;
  const choose = (patch: { model?: string; effort?: typeof settings.effort }) =>
    void run(() =>
      services.settings.setAi({
        provider: settings.provider,
        model: settings.model,
        effort: settings.effort,
        ...patch,
      }),
    );
  return (
    <form className="stack" onSubmit={connect}>
      <SelectField
        label="AI provider"
        value={provider}
        onChange={(event) => setProvider(event.target.value as ProviderId)}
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
            Kept in this browser and sent only to {name}.{" "}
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
        {working && found.length > 0 && !busy && !error && <p role="status">The key works.</p>}
      </div>
      {working && found.length > 0 && (
        <>
          <SelectField
            label="Model"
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
