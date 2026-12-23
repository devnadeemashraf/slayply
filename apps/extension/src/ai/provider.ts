import type { ProviderErrorKind, ProviderId } from "@slayply/providers";
import { ProviderError, providerOrigin } from "@slayply/providers";

export const PROVIDERS: Record<ProviderId, { name: string; keyUrl: string; keyLooks: string }> = {
  anthropic: {
    name: "Claude",
    keyUrl: "https://platform.claude.com/settings/keys",
    keyLooks: "sk-ant-",
  },
  openai: { name: "OpenAI", keyUrl: "https://platform.openai.com/api-keys", keyLooks: "sk-" },
  gemini: { name: "Gemini", keyUrl: "https://aistudio.google.com/apikey", keyLooks: "AI" },
};

const origins = (provider: ProviderId) => ({ origins: [`${providerOrigin(provider)}/*`] });

/** Chrome must allow the panel to reach the provider. Asked for when a key is added. */
export const hasProviderAccess = (provider: ProviderId): Promise<boolean> =>
  chrome.permissions.contains(origins(provider));

/** Call this first inside a click: Chrome refuses the question after anything has been awaited. */
export const askProviderAccess = (provider: ProviderId): Promise<boolean> =>
  chrome.permissions.request(origins(provider));

const WHAT_NOW: Record<ProviderErrorKind, (name: string) => string> = {
  auth: (name) => `${name} did not accept your key. Check it in Settings.`,
  no_access: (name) =>
    `${name} knows your key but will not let it in. Its account may need billing or verification, or ${name} may not serve your region.`,
  billing: (name) =>
    `Your ${name} account has no credit left or has reached its spending limit. Fix that with ${name}, then try again.`,
  plan: (name) =>
    `Your ${name} plan does not include this model, so waiting will not help. Pick another model in Settings, or turn on billing with ${name}.`,
  daily_limit: (name) =>
    `Your ${name} plan has no requests left for this model today. Pick another model in Settings, or try again tomorrow.`,
  rate_limit: (name) =>
    `${name} is still limiting how fast you can ask. Wait a minute, then try again. If it keeps happening, pick another model in Settings.`,
  overloaded: (name) => `${name} is overloaded right now. Try again in a minute.`,
  no_model: (name) => `${name} does not offer this model to your key. Pick another in Settings.`,
  invalid_request: (name) => `${name} refused the request. Pick another model in Settings.`,
  refused: (name) => `${name} declined to answer this one. Write it yourself, or try again.`,
  truncated: (name) =>
    `${name} ran out of room before finishing, twice. Pick another model or a lower effort in Settings.`,
  bad_reply: (name) =>
    `${name} sent back something unreadable twice. Try again, or pick a larger model in Settings.`,
  timeout: (name) =>
    `${name} took too long to answer. Try again, or pick a faster model or a lower effort in Settings.`,
  upstream: (name) => `${name} had a problem on its side. Try again in a minute.`,
  network: (name) => `Could not reach ${name}. Check your connection, then try again.`,
};

function howLong(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  if (seconds < 90) return `${seconds} seconds`;
  const minutes = Math.ceil(seconds / 60);
  return minutes < 90 ? `${minutes} minutes` : `${Math.ceil(minutes / 60)} hours`;
}

/** Shown while Slayply waits until it may ask again. */
export const explainWait = (ms: number, provider: ProviderId): string =>
  `${PROVIDERS[provider].name} limits how fast Slayply can ask. It carries on by itself after a pause of ${howLong(ms)}.`;

/** One sentence or two: what went wrong and what to do. Never contains provider text or a key. */
export function explainFailure(error: unknown, provider: ProviderId): string {
  const { name } = PROVIDERS[provider];
  if (error instanceof ProviderError) {
    const { kind, retryAfterMs } = error;
    return kind === "rate_limit" && retryAfterMs
      ? `${name} is limiting how fast you can ask. Try again in ${howLong(retryAfterMs)}, or pick another model in Settings.`
      : WHAT_NOW[kind](name);
  }
  if (error instanceof Error && error.name === "TimeoutError") return WHAT_NOW.timeout(name);
  // Our own errors are written for the person; anything else is a bug and says nothing useful.
  if (error instanceof Error && /^(Error|\w*(Corrupt|Stale)\w*)$/.test(error.name)) {
    return error.message;
  }
  return "Something went wrong inside Slayply. Try again.";
}
