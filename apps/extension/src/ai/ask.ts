import { type Ask, wireSchema } from "@slayply/core";
import {
  type CallOptions,
  createProviderClient,
  type ProviderClient,
  ProviderError,
} from "@slayply/providers";
import { keyFor, type Settings } from "../data/settings.js";

/** Joins the core's questions to one provider. A reply of the wrong shape gets one more try. */
export function createAsk(client: ProviderClient, options: CallOptions): Ask {
  return async ({ name, schema, system, prompt }) => {
    const request = { system, prompt, schemaName: name, schema: wireSchema(schema) };
    for (let tries = 1; ; tries++) {
      const parsed = schema.safeParse(await client.askJson(request, options));
      if (parsed.success) return parsed.data;
      if (tries === 2) throw new ProviderError("bad_reply");
    }
  };
}

const recommended = new Map<string, Promise<string>>();

/** The model to use: the chosen one, or the provider's recommended one, looked up once per panel. */
async function modelFor(client: ProviderClient, settings: Settings, signal: AbortSignal) {
  if (settings.model) return settings.model;
  const apiKey = keyFor(settings, client.id);
  const known = recommended.get(apiKey);
  if (known) return known;
  const first = client.listModels(apiKey, signal).then(([model]) => (model as { id: string }).id);
  recommended.set(apiKey, first);
  first.catch(() => recommended.delete(apiKey));
  return first;
}

export async function connect(settings: Settings, signal: AbortSignal): Promise<Ask> {
  const client = createProviderClient(settings.provider);
  return createAsk(client, {
    apiKey: keyFor(settings, settings.provider),
    model: await modelFor(client, settings, signal),
    effort: settings.effort || undefined,
    signal,
  });
}
