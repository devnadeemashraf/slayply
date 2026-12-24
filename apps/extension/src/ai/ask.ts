import { type Ask, TRIAL, wireSchema } from "@slayply/core";
import {
  type CallOptions,
  createProviderClient,
  type ModelInfo,
  type ProviderClient,
  ProviderError,
  type ProviderErrorKind,
  type ProviderId,
} from "@slayply/providers";
import { keyFor, type Settings } from "../data/settings.js";
import { hasProviderAccess, NeedsSettingsError, PROVIDERS } from "./provider.js";

/**
 * Joins the core's questions to one model. Each question says how much thinking it deserves, unless
 * the person chose an effort. A reply of the wrong shape gets one more try, told what was wrong.
 */
export function createAsk(client: ProviderClient, options: CallOptions): Ask {
  return async ({ name, schema, system, prompt, effort }) => {
    const request = { system, prompt, schemaName: name, schema: wireSchema(schema) };
    const call = { ...options, effort: options.effort ?? effort };
    const first = schema.safeParse(await client.askJson(request, call));
    if (first.success) return first.data;
    const faults = first.error.issues
      .slice(0, 8)
      .map(({ path, message }) => `- ${path.join(".") || "reply"}: ${message}`);
    const again = `${prompt}\n\n<format_errors>\nYour last reply did not match the schema:\n${faults.join("\n")}\n</format_errors>`;
    const second = schema.safeParse(await client.askJson({ ...request, prompt: again }, call));
    if (second.success) return second.data;
    throw new ProviderError("bad_reply");
  };
}

/** Failures that belong to one model, so another one may well answer. */
const TRY_ANOTHER: ReadonlySet<ProviderErrorKind> = new Set(["plan", "daily_limit", "no_model"]);
const MAX_MODELS = 4;

/**
 * Asks the first model, and moves down the list when the person's plan does not cover one. `out`
 * is shared between questions, so a model that was ruled out is not tried again.
 */
export function createRecommendedAsk(
  client: ProviderClient,
  models: readonly ModelInfo[],
  out: Set<string>,
  options: Omit<CallOptions, "model">,
): Ask {
  return async (question) => {
    for (;;) {
      const [model, next] = models.filter(({ id }) => !out.has(id));
      if (!model) throw new ProviderError("no_model");
      try {
        return await createAsk(client, { ...options, model: model.id })(question);
      } catch (error) {
        const another = error instanceof ProviderError && TRY_ANOTHER.has(error.kind);
        if (!another || !next || out.size + 1 >= MAX_MODELS) throw error;
        out.add(model.id);
      }
    }
  };
}

type Connection = {
  client: ProviderClient;
  models: () => Promise<ModelInfo[]>;
  /** Models the person's plan turned out not to cover. */
  out: Set<string>;
};
const connections = new Map<string, Connection>();
const idOf = (provider: ProviderId, apiKey: string) => `${provider} ${apiKey}`;

/** One connection for each key while the panel is open, because it learns as it goes. */
function connectionFor(provider: ProviderId, apiKey: string): Connection {
  const known = connections.get(idOf(provider, apiKey));
  if (known) return known;
  const client = createProviderClient(provider);
  let listing: Promise<ModelInfo[]> | undefined;
  const connection: Connection = {
    client,
    out: new Set(),
    models() {
      // Shared by every question, so it does not stop when one of them is cancelled.
      listing ??= client.listModels(apiKey, AbortSignal.timeout(90_000)).catch((error) => {
        listing = undefined;
        throw error;
      });
      return listing;
    },
  };
  connections.set(idOf(provider, apiKey), connection);
  return connection;
}

/** The models a key can use. The first one is what "Recommended" means right now. */
export async function listModels(provider: ProviderId, apiKey: string): Promise<ModelInfo[]> {
  const { models, out } = connectionFor(provider, apiKey);
  const all = await models();
  return [...all.filter(({ id }) => !out.has(id)), ...all.filter(({ id }) => out.has(id))];
}

const cancelled = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });

export async function connect(
  settings: Settings,
  signal: AbortSignal,
  onWait?: CallOptions["onWait"],
): Promise<Ask> {
  const { provider } = settings;
  const { name } = PROVIDERS[provider];
  const apiKey = keyFor(settings, provider);
  if (apiKey === "") throw new NeedsSettingsError(`Add your ${name} key in Settings first.`);
  if (!(await hasProviderAccess(provider))) {
    throw new NeedsSettingsError(
      `Chrome has not allowed Slayply to reach ${name}. Allow it in Settings.`,
    );
  }
  signal.throwIfAborted();
  const { client, models, out } = connectionFor(provider, apiKey);
  const options = { apiKey, effort: settings.effort || undefined, signal, onWait };
  return settings.model
    ? createAsk(client, { ...options, model: settings.model })
    : createRecommendedAsk(client, await Promise.race([models(), cancelled(signal)]), out, options);
}

/**
 * Has the AI answer one small question, so a problem shows up in Settings and not in the middle of
 * an application. Starts fresh, because the person may have just fixed something with the provider.
 */
export async function tryOut(
  settings: Settings,
  signal: AbortSignal,
  onWait?: CallOptions["onWait"],
): Promise<void> {
  connections.delete(idOf(settings.provider, keyFor(settings, settings.provider)));
  const limit = AbortSignal.any([signal, AbortSignal.timeout(120_000)]);
  const ask = await connect(settings, limit, onWait);
  await ask(TRIAL);
}
