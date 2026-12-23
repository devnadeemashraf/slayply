# ADR-0024: Call the AI provider from the browser, with no relay

- **Status:** Accepted
- **Date:** 2026-12-24
- **Replaces:** ADR-0002, 0003, 0004, 0011, 0012, 0013 and 0014

## Context

Version 1 sent every request through a small hosted server. It held no keys and stored nothing, but people had to trust that. It slept on a free plan, and its two-minute limit cut off slow models. The person already brings their own key, so the server protected nothing.

## Decision

- The panel calls Claude, OpenAI or Gemini directly. Chrome asks for access to that one provider when the key is added.
- `packages/core` depends on one function type, `Ask`: a question in, checked JSON out.
- `packages/providers` has one file per vendor. Streaming, retries and errors are shared.
- The relay keeps running from the `v1-relay` branch until people on version 1 have moved.

## Options considered

1. **Keep the relay.** One place to fix provider changes, but it adds a server to trust, run and wait for.
2. **Direct calls.** Chosen. Fewer parts, and a privacy promise anyone can check in the network tab.
3. **Offer both.** Version 1 did. It doubled the paths to test.

## Consequences

- The key is stored in the browser's extension storage. Other extensions and websites cannot read it, but someone with access to the computer's files could. The security policy says so.
- A provider change needs a new extension release.
