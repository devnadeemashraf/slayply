# ADR-0026: Every written answer has a set shape, and code enforces it

- **Status:** Accepted
- **Date:** 2026-12-24
- **Extends:** ADR-0025

## Context

Answers were true but read like the resume over again, cover letters most of all. The writer was told to repeat facts and add nothing, every question got the same loose instructions, and nothing asked the person for anything a resume does not say. Some answers also held characters that mark a text as machine-made, such as long dashes and curly quotes. A recruiter gives each answer seconds, so the point has to come first.

## Decision

- **A shape for each kind of question.** Code picks it from the question and the room in the box: letter, motivation, story or general. Each is a fixed list of short paragraphs. The first sentence is always the answer, and can stand alone.
- **The writer returns paragraphs, not a block of text.** Code checks their number, the greeting, the sign-off, the length of the first sentence and the total, then lays them out. A question with several parts gets every part answered.
- **Short first.** Answers start concise. "Go deeper" and "Shorter" change the answer that is there.
- **Typed characters only.** `typed()` turns every reply into what a keyboard produces before it is checked, shown or filled in. It does not depend on the AI obeying.
- **No retelling.** Code reports eight words in a row copied from a resume fact, a resume-style opening, and a run of sentences that start with I. Figures may be quoted exactly.
- **Judgement is allowed, history is not.** The writer may say why a problem matters or what the person would look into first. It may not add an event, a skill, a result or a feeling.
- **Something to be personal with.** The profile asks what the person enjoys, what they believe about their work, what people come to them for, and for a few lines they wrote. The first three become facts in their own words. The sample guides rhythm only, and is left out if it holds contact details.
- **Style costs one rewrite, not two.** A checked draft that is true is kept, so a worse rewrite can never replace it.

## Options considered

1. **Ask for all this in the prompt.** Tried first, in ADR-0025. It works often, not always.
2. **Labels such as "Situation:" and "Result:".** Quick to scan, but they read like a template.
3. **Shapes that code can check.** Chosen.

## Consequences

- An unusual question gets the general shape, because the kinds are recognised by English wording. The writer still answers in the form's language.
- Some answers take one more rewrite than before.
- `pnpm quality` now also grades whether the first sentence is enough and whether an answer retells the resume. Run it after changing a shape.
