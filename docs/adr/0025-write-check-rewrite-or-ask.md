# ADR-0025: Write, check, rewrite, or ask

- **Status:** Accepted
- **Date:** 2026-12-24
- **Replaces:** ADR-0006 and 0010

## Context

Version 1 drafted an answer and marked unsupported sentences in red. With one-click filling, a flagged answer would already be in the form. Marking is not enough: an answer has to be right before it goes in.

## Decision

- Every fact has an ID, and every draft lists the facts it used.
- Code checks numbers, names, limits and stock phrases. A second AI call, with its own instructions, checks meaning.
- A draft that fails is rewritten with the exact problems, up to twice.
- After that, a remaining point of style does not block a true answer. An unsupported claim or a broken limit does: the answer is shown to the person and not filled in.
- When a fact is missing, the writer asks one short question. The reply becomes a fact.
- Answers get no score. The only score is how well the profile matches the job, and code adds it up.

## Options considered

1. **One careful prompt.** Cheapest, but nothing catches the times it is wrong.
2. **Code checks only.** Catches a wrong number, but not a claim that is stronger than the fact.
3. **Code and a second AI pass.** Chosen.

## Consequences

- Up to ten questions take two to six AI calls, and reading the job takes one more. The person pays for them.
- The two AI passes can share a blind spot. `pnpm quality` grades answers with a third set of instructions, and it must be run by hand with a key.
