import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { checkBashCommand, checkFilePath, evaluateToolCall } from "./claude-guard.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const feature = { currentBranch: "feat/one-click-fill" };
const main = { currentBranch: "main" };

test("blocks edits to protected and generated paths", () => {
  for (const file of [
    "pnpm-lock.yaml",
    "packages/core/dist/index.js",
    "apps/extension/.output/chrome-mv3/manifest.json",
    "temp/context.md",
    ".env",
    "apps/extension/.env.local",
    "keys/server.pem",
  ]) {
    assert.match(checkFilePath(file, ROOT) ?? "", /Blocked/, file);
  }
});

test("allows ordinary source, docs and .env.example", () => {
  for (const file of [
    "packages/core/src/schema.ts",
    "docs/SPEC.md",
    "README.md",
    "apps/extension/.env.example",
  ]) {
    assert.equal(checkFilePath(file, ROOT), null, file);
  }
});

test("allows reading the lockfile, generated output and installed packages", () => {
  for (const file of [
    "pnpm-lock.yaml",
    "packages/core/dist/index.d.ts",
    "node_modules/zod/dist/index.d.ts",
  ]) {
    assert.equal(checkFilePath(file, ROOT, "read"), null, file);
  }
});

test("still blocks reading secrets, key material and temp/", () => {
  for (const file of ["temp/context.md", ".env", "apps/extension/.env.local", "keys/server.pem"]) {
    assert.match(checkFilePath(file, ROOT, "read") ?? "", /Blocked/, file);
  }
});

test("blocks editing installed packages", () => {
  assert.match(checkFilePath("node_modules/zod/dist/index.js", ROOT) ?? "", /Blocked/);
});

test("evaluateToolCall treats Read as read access and Edit/Write as write access", () => {
  const call = (tool_name) => ({
    tool_name,
    cwd: ROOT,
    tool_input: { file_path: "pnpm-lock.yaml" },
  });
  assert.equal(evaluateToolCall(call("Read")), null);
  assert.match(evaluateToolCall(call("Edit")) ?? "", /Blocked/);
  assert.match(evaluateToolCall(call("Write")) ?? "", /Blocked/);
});

test("normalizes absolute, backslash and dot-segment paths", () => {
  assert.match(checkFilePath(path.join(ROOT, "pnpm-lock.yaml"), ROOT) ?? "", /Blocked/);
  assert.match(checkFilePath(".\\pnpm-lock.yaml", ROOT) ?? "", /Blocked/);
  assert.match(checkFilePath("packages\\core\\dist\\index.js", ROOT) ?? "", /Blocked/);
  assert.match(checkFilePath("packages/core/../../pnpm-lock.yaml", ROOT) ?? "", /Blocked/);
});

test("does not police paths outside the repository", () => {
  assert.equal(checkFilePath(path.join(ROOT, "..", "elsewhere", "pnpm-lock.yaml"), ROOT), null);
});

test("blocks pushes to main in every spelling", () => {
  for (const cmd of [
    "git push origin main",
    "git push origin HEAD:main",
    "git push origin HEAD:refs/heads/main",
    "git push -u origin master",
    "git add . && git push origin main",
  ]) {
    assert.match(checkBashCommand(cmd, feature) ?? "", /Blocked/, cmd);
  }
});

test("blocks force pushes on any branch", () => {
  for (const cmd of [
    "git push --force origin feat/x",
    "git push -f origin feat/x",
    "git push --force-with-lease origin feat/x",
  ]) {
    assert.match(checkBashCommand(cmd, feature) ?? "", /force-push/, cmd);
  }
});

test("allows pushing a feature branch", () => {
  assert.equal(checkBashCommand("git push -u origin feat/one-click-fill", feature), null);
  assert.equal(checkBashCommand("git push", feature), null);
});

test("blocks commits and bare pushes while on main", () => {
  assert.match(checkBashCommand('git commit -m "fix: x"', main) ?? "", /Blocked/);
  assert.match(checkBashCommand("git push", main) ?? "", /Blocked/);
  assert.equal(checkBashCommand('git commit -m "fix: x"', feature), null);
});

test("blocks merging PRs but lets a tested branch merge into main", () => {
  assert.match(checkBashCommand("gh pr merge 3 --squash", feature) ?? "", /never merge/);
  assert.equal(checkBashCommand("git merge --no-ff feat/x", main), null);
  assert.equal(checkBashCommand("git merge origin/main", feature), null);
});

test("ignores harmless commands and text that merely mentions git", () => {
  assert.equal(checkBashCommand("pnpm run check", feature), null);
  assert.equal(checkBashCommand('echo "do not git push origin main"', feature), null);
  assert.equal(checkBashCommand(undefined, feature), null);
});

test("evaluateToolCall routes by tool and tolerates malformed input", () => {
  assert.match(
    evaluateToolCall({
      tool_name: "Edit",
      cwd: ROOT,
      tool_input: { file_path: "pnpm-lock.yaml" },
    }) ?? "",
    /Blocked/,
  );
  assert.match(
    evaluateToolCall(
      { tool_name: "Bash", tool_input: { command: "git push origin main" } },
      feature,
    ) ?? "",
    /Blocked/,
  );
  for (const input of [undefined, null, {}, { tool_name: "Read" }, { tool_input: "x" }]) {
    assert.equal(evaluateToolCall(input, feature), null);
  }
});

test("CLI exits 2 with the reason on stderr for a blocked call", () => {
  const result = spawnSync("node", ["scripts/claude-guard.mjs", "pre-tool"], {
    cwd: ROOT,
    input: JSON.stringify({
      tool_name: "Write",
      cwd: ROOT,
      tool_input: { file_path: "pnpm-lock.yaml" },
    }),
    encoding: "utf8",
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Lockfiles are generated/);
});

test("CLI exits 0 for an allowed call and for garbage stdin", () => {
  const run = (input) =>
    spawnSync("node", ["scripts/claude-guard.mjs", "pre-tool"], {
      cwd: ROOT,
      input,
      encoding: "utf8",
    });
  assert.equal(
    run(JSON.stringify({ tool_name: "Edit", cwd: ROOT, tool_input: { file_path: "README.md" } }))
      .status,
    0,
  );
  assert.equal(run("not json").status, 0);
});
