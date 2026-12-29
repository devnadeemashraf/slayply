import type { Effort, ProviderId } from "@slayply/providers";
import { DEFAULT_THEME, isTheme, type Theme } from "@slayply/ui";

const STORAGE_KEY = "slayply:settings";

// Printable ASCII only, so a key is always a valid header value.
const API_KEY_PATTERN = /^[!-~]{1,512}$/;
const MODEL_PATTERN = /^[\w.:-]{1,64}$/;

/** Raised when what leaves the device changes, so an older agreement is not taken as a new one. */
const PRIVACY_VERSION = 2;

export type AiProvider = ProviderId | "codex";
export type Settings = {
  anthropicKey: string;
  openaiKey: string;
  geminiKey: string;
  provider: AiProvider;
  /** Model id, or "" for the provider's recommended one. */
  model: string;
  /** Reasoning effort, or "" to let each question decide. */
  effort: Effort | "";
  privacyAccepted: boolean;
  /** The first-run steps were finished or skipped. */
  setupDone: boolean;
  /** The resume attached to forms, or "" for the newest. */
  resumeId: string;
  /** Fill LinkedIn Easy Apply. Off until the person has read the warning. */
  linkedin: boolean;
  theme: Theme;
};

export type SaveKeyResult = { ok: true } | { ok: false; reason: "empty" | "invalid" };

/** The part of `chrome.storage.StorageArea` used here, so tests can pass an in-memory one. */
export type StorageAreaLike = {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
};

const KEY_FIELDS = {
  anthropic: "anthropicKey",
  openai: "openaiKey",
  gemini: "geminiKey",
} as const satisfies Record<ProviderId, keyof Settings>;

export const keyFor = (settings: Settings, provider: AiProvider): string =>
  provider === "codex" ? "" : settings[KEY_FIELDS[provider]];

export const hasCredentials = (settings: Settings) =>
  settings.provider === "codex" || keyFor(settings, settings.provider) !== "";

const text = (value: unknown): string => (typeof value === "string" ? value : "");

function parseSettings(raw: unknown): Settings {
  const record = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const { provider, effort } = record;
  return {
    anthropicKey: text(record.anthropicKey),
    openaiKey: text(record.openaiKey),
    geminiKey: text(record.geminiKey),
    provider:
      provider === "codex" || provider === "openai" || provider === "gemini"
        ? provider
        : "anthropic",
    model: MODEL_PATTERN.test(text(record.model)) ? text(record.model) : "",
    effort: effort === "low" || effort === "medium" || effort === "high" ? effort : "",
    privacyAccepted: record.privacyVersion === PRIVACY_VERSION,
    setupDone: record.setupDone === true,
    resumeId: text(record.resumeId),
    linkedin: record.linkedin === true,
    theme: isTheme(record.theme) ? record.theme : DEFAULT_THEME,
  };
}

export function createSettingsStore(area: StorageAreaLike) {
  const read = async () => (await area.get(STORAGE_KEY))[STORAGE_KEY];

  // Each update reads and rewrites the whole record, so they run one at a time.
  let queue: Promise<unknown> = Promise.resolve();
  function queued(task: () => Promise<void>): Promise<void> {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  }
  const update = (patch: Record<string, unknown>) =>
    queued(async () => {
      const { privacyAccepted, ...current } = parseSettings(await read());
      const next = {
        ...current,
        ...(privacyAccepted ? { privacyVersion: PRIVACY_VERSION } : {}),
        ...patch,
      };
      try {
        await area.set({ [STORAGE_KEY]: next });
      } catch {
        // The storage error can carry request details; ours never names the value.
        throw new Error("Settings could not be saved to browser storage.");
      }
    });

  return {
    load: async (): Promise<Settings> => parseSettings(await read()),

    async saveKey(input: string, provider: ProviderId): Promise<SaveKeyResult> {
      const key = input.trim();
      if (key === "") return { ok: false, reason: "empty" };
      if (!API_KEY_PATTERN.test(key)) return { ok: false, reason: "invalid" };
      await update({ [KEY_FIELDS[provider]]: key });
      return { ok: true };
    },

    clearKey: (provider: ProviderId) => update({ [KEY_FIELDS[provider]]: "" }),

    setAi: (choice: Pick<Settings, "provider" | "model" | "effort">) =>
      update({ ...choice, model: MODEL_PATTERN.test(choice.model) ? choice.model : "" }),

    set: (patch: Partial<Pick<Settings, "setupDone" | "resumeId" | "linkedin" | "theme">>) =>
      update(patch),

    acceptPrivacy: () => update({ privacyVersion: PRIVACY_VERSION }),

    /** Removes the whole record, keys included, after any update still running. */
    wipe: () => queued(() => area.remove(STORAGE_KEY)),
  };
}

export type SettingsStore = ReturnType<typeof createSettingsStore>;
