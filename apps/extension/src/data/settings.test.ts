import { describe, expect, it } from "vitest";
import { createSettingsStore, keyFor, type StorageAreaLike } from "./settings.js";

const EMPTY_SETTINGS = {
  anthropicKey: "",
  openaiKey: "",
  geminiKey: "",
  provider: "anthropic",
  model: "",
  effort: "",
  privacyAccepted: false,
  setupDone: false,
  resumeId: "",
  linkedin: false,
  theme: "auto",
} as const;

function memoryArea(initial: Record<string, unknown> = {}): StorageAreaLike & {
  data: Record<string, unknown>;
} {
  const data = { ...initial };
  return {
    data,
    async get(key) {
      return key in data ? { [key]: data[key] } : {};
    },
    async set(items) {
      Object.assign(data, items);
    },
    async remove(key) {
      delete data[key];
    },
  };
}

describe("settings store", () => {
  it("starts empty: no key, privacy not accepted", async () => {
    const store = createSettingsStore(memoryArea());
    expect(await store.load()).toEqual(EMPTY_SETTINGS);
  });

  it("keeps LinkedIn filling off unless a real true is stored", async () => {
    const area = memoryArea();
    const store = createSettingsStore(area);
    await store.set({ linkedin: true });
    expect((await store.load()).linkedin).toBe(true);
    area.data["slayply:settings"] = { linkedin: "yes" };
    expect((await store.load()).linkedin).toBe(false);
  });

  it("saves a trimmed key and reads it back", async () => {
    const store = createSettingsStore(memoryArea());
    expect(await store.saveKey("  sk-ant-abc123  ", "anthropic")).toEqual({ ok: true });
    expect((await store.load()).anthropicKey).toBe("sk-ant-abc123");
  });

  it("wipes the key and the acknowledgement, removing the stored record", async () => {
    const area = memoryArea();
    const store = createSettingsStore(area);
    await store.acceptPrivacy();
    await store.saveKey("sk-ant-abc123", "anthropic");
    await store.wipe();
    expect(area.data).toEqual({});
    expect(await store.load()).toEqual(EMPTY_SETTINGS);
  });

  it("clears the key without touching the acknowledgement", async () => {
    const store = createSettingsStore(memoryArea());
    await store.acceptPrivacy();
    await store.saveKey("sk-ant-abc123", "anthropic");
    await store.clearKey("anthropic");
    expect(await store.load()).toEqual({
      ...EMPTY_SETTINGS,
      privacyAccepted: true,
    });
  });

  it("records that the privacy text was accepted", async () => {
    const store = createSettingsStore(memoryArea());
    await store.acceptPrivacy();
    expect((await store.load()).privacyAccepted).toBe(true);
  });

  it("rejects an empty or whitespace-only key and stores nothing", async () => {
    const area = memoryArea();
    const store = createSettingsStore(area);
    expect(await store.saveKey("   ", "anthropic")).toEqual({ ok: false, reason: "empty" });
    expect(area.data).toEqual({});
  });

  it("rejects keys that cannot be sent as a header: inner spaces, non-ASCII, over 512 characters", async () => {
    const store = createSettingsStore(memoryArea());
    expect(await store.saveKey("sk ant", "anthropic")).toEqual({ ok: false, reason: "invalid" });
    expect(await store.saveKey("sk-ant-é", "anthropic")).toEqual({ ok: false, reason: "invalid" });
    expect(await store.saveKey("a".repeat(513), "anthropic")).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(await store.saveKey("a".repeat(512), "anthropic")).toEqual({ ok: true });
  });

  it("rejects a header-injection attempt in the key", async () => {
    const store = createSettingsStore(memoryArea());
    expect(await store.saveKey("sk-ant-x\r\nX-Evil: 1", "anthropic")).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("falls back to defaults when stored fields have the wrong types", async () => {
    const store = createSettingsStore(
      memoryArea({ "slayply:settings": { anthropicKey: 42, privacyVersion: "yes" } }),
    );
    expect(await store.load()).toEqual(EMPTY_SETTINGS);
  });

  it("falls back to defaults when stored data is not an object", async () => {
    const store = createSettingsStore(memoryArea({ "slayply:settings": "garbage" }));
    expect(await store.load()).toEqual(EMPTY_SETTINGS);
  });

  it("keeps both fields when two updates overlap", async () => {
    const area = memoryArea();
    const slowGet = area.get.bind(area);
    area.get = async (key) => {
      const result = await slowGet(key);
      await new Promise((resolve) => setTimeout(resolve, 5));
      return result;
    };
    const store = createSettingsStore(area);
    await Promise.all([store.saveKey("sk-ant-abc123", "anthropic"), store.acceptPrivacy()]);
    expect(await store.load()).toEqual({
      ...EMPTY_SETTINGS,
      anthropicKey: "sk-ant-abc123",
      privacyAccepted: true,
    });
  });

  it("keeps working after a failed write", async () => {
    const area = memoryArea();
    let fail = true;
    const set = area.set.bind(area);
    area.set = async (items) => {
      if (fail) throw new Error("quota");
      await set(items);
    };
    const store = createSettingsStore(area);
    await expect(store.acceptPrivacy()).rejects.toThrow();
    fail = false;
    await store.acceptPrivacy();
    expect((await store.load()).privacyAccepted).toBe(true);
  });

  it("does not leak the key through an error from the storage layer", async () => {
    const failing: StorageAreaLike = {
      async get() {
        return {};
      },
      async set() {
        throw new Error("QUOTA_BYTES quota exceeded");
      },
      async remove() {},
    };
    const store = createSettingsStore(failing);
    const error = await store.saveKey("sk-ant-secret", "anthropic").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/could not be saved/);
    expect((error as Error).message).not.toContain("sk-ant-secret");
  });

  it("keeps version 1's keys but asks for the new privacy text to be accepted", async () => {
    const store = createSettingsStore(
      memoryArea({
        "slayply:settings": {
          anthropicKey: "sk-ant-1",
          privacyAcknowledged: true,
          directMode: true,
        },
      }),
    );
    expect(await store.load()).toEqual({ ...EMPTY_SETTINGS, anthropicKey: "sk-ant-1" });
    await store.acceptPrivacy();
    expect((await store.load()).privacyAccepted).toBe(true);
  });

  it("keeps a separate key per provider and reads each back", async () => {
    const store = createSettingsStore(memoryArea());
    await store.saveKey("sk-ant-1", "anthropic");
    await store.saveKey("sk-oai-2", "openai");
    await store.saveKey("AIza-3", "gemini");
    const settings = await store.load();
    expect(keyFor(settings, "anthropic")).toBe("sk-ant-1");
    expect(keyFor(settings, "openai")).toBe("sk-oai-2");
    expect(keyFor(settings, "gemini")).toBe("AIza-3");
    await store.clearKey("openai");
    expect(keyFor(await store.load(), "openai")).toBe("");
    expect(keyFor(await store.load(), "anthropic")).toBe("sk-ant-1");
  });

  it("validates a key for every provider", async () => {
    const store = createSettingsStore(memoryArea());
    expect(await store.saveKey("bad key", "gemini")).toEqual({ ok: false, reason: "invalid" });
    expect(await store.saveKey(" ", "openai")).toEqual({ ok: false, reason: "empty" });
  });

  it("stores the provider, model and effort choice", async () => {
    const store = createSettingsStore(memoryArea());
    await store.setAi({ provider: "openai", model: "gpt-5.1", effort: "high" });
    expect(await store.load()).toMatchObject({
      provider: "openai",
      model: "gpt-5.1",
      effort: "high",
    });
  });

  it("drops a model id that is not a plain id", async () => {
    const store = createSettingsStore(memoryArea());
    await store.setAi({ provider: "gemini", model: "../x?y", effort: "" });
    expect((await store.load()).model).toBe("");
  });

  it("falls back for a hand-edited provider, model and effort", async () => {
    const store = createSettingsStore(
      memoryArea({
        "slayply:settings": { provider: "mistral", model: "a b", effort: "max", openaiKey: 7 },
      }),
    );
    expect(await store.load()).toEqual(EMPTY_SETTINGS);
  });
});
it("remembers a local Codex model without a provider key", async () => {
  const store = createSettingsStore(memoryArea());
  const choice = { provider: "codex", model: "test-model", effort: "low" } as const;
  await store.setAi(choice);
  expect(await store.load()).toMatchObject(choice);
});
