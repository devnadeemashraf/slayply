/**
 * Sites Slayply may ask to reach; none is granted at install. Chrome asks for an AI provider when
 * its key is added or local Codex is connected, and for another site only when an application form is embedded from it.
 */
export const OPTIONAL_HOSTS = [
  "http://127.0.0.1/*",
  "https://api.anthropic.com/*",
  "https://api.openai.com/*",
  "https://generativelanguage.googleapis.com/*",
  "https://*/*",
];
