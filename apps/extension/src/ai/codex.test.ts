import { it, expect } from "vitest";
import { createCodexClient } from "./codex.js";

const signal = new AbortController().signal;
it("uses the local catalog and never forwards a key or follows redirects", async () => {
  const client = createCodexClient(async (url, init) => {
    expect(String(url)).toBe("http://127.0.0.1:47321/models");
    expect(init?.redirect).toBe("error");
    expect(init?.credentials).toBe("omit");
    expect(JSON.stringify(init)).not.toContain("unrelated-key");
    return Response.json([{ id: "test-model", displayName: "Test" }]);
  });
  expect(await client.listModels("unrelated-key", signal)).toEqual([
    { id: "test-model", displayName: "Test" },
  ]);
});
it("rejects hostile catalogs and hides local errors", async () => {
  for (const response of [
    Response.json([{ id: "../unsafe", displayName: "Test" }]),
    new Response("private", { status: 500 }),
  ]) {
    await expect(createCodexClient(async () => response).listModels("", signal)).rejects.toThrow(
      /^Provider request failed: (bad_reply|upstream)$/,
    );
  }
});
it("passes just the model, effort, schema and question, and preserves cancellation", async () => {
  const controller = new AbortController();
  const request = {
    system: "instructions",
    prompt: "question",
    schema: { type: "object" },
    schemaName: "trial",
  };
  const client = createCodexClient(async (url, init) => {
    expect(url).toBe("http://127.0.0.1:47321/ask");
    expect(JSON.parse(String(init?.body))).toEqual({
      system: "instructions",
      prompt: "question",
      schema: { type: "object" },
      model: "test",
      effort: "low",
    });
    controller.abort();
    init?.signal?.throwIfAborted();
    return Response.json({});
  });
  await expect(
    client.askJson(request, {
      apiKey: "ignored",
      model: "test",
      effort: "low",
      signal: controller.signal,
    }),
  ).rejects.toMatchObject({ name: "AbortError" });
});
