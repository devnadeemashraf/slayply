import type { ProviderErrorKind } from "@slayply/providers";
import { ProviderError, providerOrigin } from "@slayply/providers";

import type { AiProvider } from "../data/settings.js";
export const PROVIDERS: Record<AiProvider, { name: string; keyUrl?: string; keyLooks?: string }> = {
  codex: { name: "Codex" },
  anthropic: {
    name: "Claude",
    keyUrl: "https://platform.claude.com/settings/keys",
    keyLooks: "sk-ant-",
  },
  openai: { name: "OpenAI", keyUrl: "https://platform.openai.com/api-keys", keyLooks: "sk-" },
  gemini: { name: "Gemini", keyUrl: "https://aistudio.google.com/apikey", keyLooks: "AI" },
};

const origins = (provider: AiProvider) => ({
  origins: [provider === "codex" ? "http://127.0.0.1/*" : `${providerOrigin(provider)}/*`],
});

/** Chrome must allow the panel to reach the provider. Asked for when connecting. */
export const hasProviderAccess = (provider: AiProvider): Promise<boolean> =>
  chrome.permissions.contains(origins(provider));

/** Call this first inside a click: Chrome refuses the question after anything has been awaited. */
export const askProviderAccess = (provider: AiProvider): Promise<boolean> =>
  chrome.permissions.request(origins(provider));

const WHAT_NOW: Record<ProviderErrorKind, (name: string) => string> = {
  auth: (name) => `${name} didn't accept your key. Check it in Settings.`,
  no_access: (name) =>
    `${name} knows your key but won't let it in. Its account may need billing or verification, or ${name} may not serve your region.`,
  billing: (name) =>
    `Your ${name} account is out of credit or at its spending limit. Sort that with ${name}, then try again.`,
  plan: (name) =>
    `Your ${name} plan doesn't include this model, so waiting won't help. Pick another model in Settings, or turn on billing with ${name}.`,
  daily_limit: (name) =>
    `Your ${name} plan is out of requests for this model today. Pick another model in Settings, or try again tomorrow.`,
  rate_limit: (name) =>
    `${name} is still limiting how fast you can ask. Give it a minute, then try again. If it keeps happening, pick another model in Settings.`,
  overloaded: (name) => `${name} is swamped right now. Try again in a minute.`,
  no_model: (name) => `${name} doesn't offer this model to your key. Pick another in Settings.`,
  invalid_request: (name) => `${name} wouldn't take the request. Pick another model in Settings.`,
  refused: (name) => `${name} passed on this one. Write it yourself, or try again.`,
  truncated: (name) =>
    `${name} ran out of room before finishing, twice. Pick another model or a lower effort in Settings.`,
  bad_reply: (name) =>
    `${name} sent back something unreadable twice. Try again, or pick a larger model in Settings.`,
  timeout: (name) =>
    `${name} took too long to answer. Try again, or pick a faster model or a lower effort in Settings.`,
  upstream: (name) => `${name} had a problem on its side. Try again in a minute.`,
  network: (name) => `Can't reach ${name}. Check your connection, then try again.`,
};

/** There is no key yet, or Chrome has not allowed Slayply to use it. Settings is the way out. */
export class NeedsSettingsError extends Error {}

const FIXED_IN_SETTINGS: ReadonlySet<ProviderErrorKind> = new Set([
  "auth",
  "plan",
  "daily_limit",
  "rate_limit",
  "no_model",
  "invalid_request",
  "truncated",
  "bad_reply",
  "timeout",
]);

/** Whether the message sends the person to Settings, so a button can take them there. */
export const isFixedInSettings = (error: unknown): boolean =>
  error instanceof NeedsSettingsError ||
  (error instanceof ProviderError && FIXED_IN_SETTINGS.has(error.kind)) ||
  (error instanceof Error && error.name === "TimeoutError");

function howLong(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  if (seconds < 90) return `${seconds} seconds`;
  const minutes = Math.ceil(seconds / 60);
  return minutes < 90 ? `${minutes} minutes` : `${Math.ceil(minutes / 60)} hours`;
}

/** Shown while Slayply waits until it may ask again. */
export const explainWait = (ms: number, provider: AiProvider): string =>
  `${PROVIDERS[provider].name} limits how fast Slayply can ask. It picks up again by itself after a pause of ${howLong(ms)}.`;

/** One sentence or two: what went wrong and what to do. Never contains provider text or a key. */
export function explainFailure(error: unknown, provider: AiProvider): string {
  const { name } = PROVIDERS[provider];
  if (error instanceof ProviderError) {
    const { kind, retryAfterMs } = error;
    if (provider === "codex") {
      const fixes: Partial<Record<ProviderErrorKind, string>> = {
        bad_reply: "Codex sent an unreadable reply. Test another model in Settings.",
        network: "Can't reach Codex. Run the setup prompt in Codex and keep it running.",
        auth: "Sign in to Codex on this computer, then try again.",
        no_access: "Codex blocked this connection. Run the setup prompt again.",
        invalid_request: "Update the Codex CLI to a version with isolated tools, then try again.",
        no_model: "Codex can't use that model. Pick another in Settings.",
        upstream: "Codex couldn't finish. Check the local connection and try again.",
      };
      if (fixes[kind]) return fixes[kind];
    }
    return kind === "rate_limit" && retryAfterMs
      ? `${name} is limiting how fast you can ask. Try again in ${howLong(retryAfterMs)}, or pick another model in Settings.`
      : WHAT_NOW[kind](name);
  }
  if (error instanceof Error && error.name === "TimeoutError") return WHAT_NOW.timeout(name);
  // Our own errors are written for the person; anything else is a bug and says nothing useful.
  if (error instanceof Error && /^(Error|\w*(Corrupt|Stale)\w*)$/.test(error.name)) {
    return error.message;
  }
  return "That one's on Slayply, something broke. Try again.";
}
