import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const blueprint = fs.readFileSync(`${root}render.yaml`, "utf8");
const [site, relay] = blueprint.split(/\n(?= {2}- type:)/).slice(1);

test("the static site publishes the folder its build writes", () => {
  assert.match(site, /name: slayply-site/);
  assert.match(site, /runtime: static/);
  assert.match(site, /staticPublishPath: apps\/site\/dist/);
  assert.match(site, /buildCommand: node apps\/site\/build\.mjs/);
});

test("the site may load only its own files, ask GitHub for its numbers and count a visit", () => {
  const policy = /name: Content-Security-Policy\n\s+value: "(.+)"/.exec(site)?.[1] ?? "";
  assert.match(policy, /^default-src 'self';/);
  assert.deepEqual(policy.match(/https:\/\/[^\s;]+/g), [
    "https://api.github.com",
    "https://slayply.goatcounter.com",
  ]);
  // A server may be asked or told something, but it may never supply code.
  assert.doesNotMatch(policy, /(?:script|style|img|frame)-src/);
  assert.doesNotMatch(policy, /unsafe|\*/);
});

test("the version 1 relay stays on its own branch, because main no longer has its code", () => {
  assert.match(relay, /name: slayply-relay/);
  assert.match(relay, /branch: v1-relay/);
  assert.match(relay, /autoDeployTrigger: "off"/);
  assert.equal(fs.existsSync(`${root}apps/relay`), false);
});

test("production secrets are never written into the blueprint", () => {
  for (const key of ["EXTENSION_IDS", "TRUST_PROXY_HOPS"]) {
    assert.match(relay, new RegExp(`key: ${key}\\n\\s+sync: false`), key);
  }
  assert.doesNotMatch(blueprint, /sk-|AIza/);
});
