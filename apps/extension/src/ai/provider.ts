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
  billing: (name) => `Your ${name} account has no credit left. Add some, then try again.`,
  rate_limit: (name) => `${name} is limiting how fast you can ask. Wait a minute, then try again.`,
  overloaded: (name) => `${name} is overloaded right now. Try again in a minute.`,
  invalid_request: (name) => `${name} refused the request. Pick another model in Settings.`,
  refused: (name) => `${name} declined to answer this one. Write it yourself, or try again.`,
  truncated: (name) =>
    `${name} ran out of room before finishing. Pick a larger model or a lower effort in Settings.`,
  bad_reply: (name) =>
    `${name} sent back something unreadable twice. Try again, or pick a larger model in Settings.`,
  upstream: (name) => `${name} had a problem on its side. Try again in a minute.`,
  network: (name) => `Could not reach ${name}. Check your connection, then try again.`,
};

/** One sentence: what went wrong and what to do. Never contains provider text or a key. */
export function explainFailure(error: unknown, provider: ProviderId): string {
  if (error instanceof ProviderError) return WHAT_NOW[error.kind](PROVIDERS[provider].name);
  // Our own errors are written for the person; anything else is a bug and says nothing useful.
  if (error instanceof Error && /^(Error|\w*(Corrupt|Stale)\w*)$/.test(error.name)) {
    return error.message;
  }
  return "Something went wrong inside Slayply. Try again.";
}
