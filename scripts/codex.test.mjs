import assert from "node:assert/strict";
import { test } from "node:test";
import { EventEmitter } from "node:events";
import { PassThrough, Writable } from "node:stream";
import { createBridge, runCodex } from "../apps/extension/src/ai/slayply-codex.mjs";

test("the bridge only accepts Slayply, never arbitrary Codex commands", async (t) => {
  let calls = 0;
  const server = createBridge(async () => {
    calls++;
    return [];
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const post = (origin, path = "/models", body = {}) =>
    fetch("http://127.0.0.1:" + server.address().port + path, {
      method: "POST",
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const extension = "chrome-extension://iljnmipngombklkmmjlfgbgdbnagbnbn";
  assert.equal((await post("https://jobs.example.com")).status, 403);
  assert.equal((await post(extension, "/command/exec")).status, 400);
  assert.equal((await post(extension, "/ask", { model: "../bad" })).status, 400);
  assert.equal((await post(extension)).status, 200);
  assert.equal(calls, 1);
});

function scripted() {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  const calls = [];
  child.stdin = new Writable({
    write(chunk, _, done) {
      calls.push(JSON.parse(chunk));
      done();
    },
  });
  child.kill = () => child.stdout.end();
  const stop = new AbortController();
  const result = runCodex(
    {
      model: "test",
      system: "instructions",
      prompt: "question",
      effort: "medium",
      schema: { type: "object" },
    },
    stop.signal,
    () => child,
  );
  const send = (message) => child.stdout.write(JSON.stringify(message) + "\n");
  send({ id: 1, result: {} });
  const isolate = () =>
    send({
      id: 3,
      error: {
        message:
          "isolated dynamic tools require explicit baseInstructions and developerInstructions",
      },
    });
  return { calls, send, isolate, stop, result };
}

test("sends a constrained turn and accepts only the completed thread's final JSON", async () => {
  const { calls, send, isolate, result } = scripted();
  isolate();
  const start = calls.at(-1).params;
  assert.equal(start.ephemeral, true);
  assert.equal(start.isolatedDynamicTools, true);
  assert.deepEqual(start.dynamicTools, []);
  assert.equal(start.approvalPolicy, "never");
  assert.equal(start.sandbox, "read-only");
  assert.equal(start.developerInstructions, "instructions");
  send({ id: 4, result: { thread: { id: "t" }, model: "test" } });
  assert.deepEqual(calls.at(-1).params, {
    threadId: "t",
    input: [{ type: "text", text: "question" }],
    effort: "medium",
    outputSchema: { type: "object" },
  });
  const item = (threadId, text, phase) =>
    send({
      method: "item/completed",
      params: { threadId, item: { type: "agentMessage", phase, text } },
    });
  item("t", '{"ready":true}', "final_answer");
  item("other", "wrong thread");
  item("t", "ignore", "commentary");
  send({ method: "turn/completed", params: { threadId: "t", turn: { status: "completed" } } });
  assert.deepEqual(await result, { ready: true });
});

test("an older CLI cannot receive the question or start a turn", async () => {
  const { send, result, calls } = scripted();
  send({ id: 3, result: { thread: { id: "old" } } });
  await assert.rejects(result, { status: 426 });
  assert.equal(
    calls.some((call) => call.method === "turn/start"),
    false,
  );
  assert.equal(JSON.stringify(calls).includes("question"), false);
});
test("cancellation and failed turns discard incomplete answers", async () => {
  const cancelled = scripted();
  cancelled.stop.abort();
  await assert.rejects(cancelled.result, { status: 408 });
  const { send, result, isolate } = scripted();
  isolate();
  send({ id: 4, result: { thread: { id: "t" }, model: "test" } });
  send({
    method: "turn/completed",
    params: { threadId: "t", turn: { status: "failed", error: { message: "private text" } } },
  });
  await assert.rejects(result, { status: 502, message: "Codex request failed" });
});
