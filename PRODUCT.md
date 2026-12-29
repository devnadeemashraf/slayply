# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Gen-Z job hunters: students, new grads and people a few years in, applying to many jobs from a
laptop, often in the evening. Each
application asks for the same details again, then adds two or three questions that decide whether
anyone reads it. They are tired of retyping and wary of tools that invent experience or submit
things for them. The first user is the author, a software engineer applying to roles in several
countries.

## Product Purpose

Slayply learns about a person once, from their resume and a questionnaire. On a job application, one
click reads the job and the form, says how well the person matches the job, writes an answer to each
custom question, and fills the form in. The person checks it and presses submit.

It works when an application takes only the time needed to read it through, and every sentence in it
is true.

## Positioning

- Every written answer is built from facts the person gave, and each answer can show those facts. An
  answer that fails its check is rewritten; one that still fails is handed back, not filled in.
- Written answers are short, lead with the point and follow a set shape. They add to the resume with what
  the person enjoys, believes and is known for, and never use characters nobody types.
- When a fact is missing, Slayply asks once and remembers.
- There is no Slayply server. Requests use the person's own key or a local Codex connection.
- It never submits. There is no code in it that can.

## Operating Context

A Chrome side panel, 360 to 500 px wide, open beside the application form it is filling. The form is
the main thing on screen; the panel is where progress, questions and problems appear. The click comes
from the toolbar icon or a keyboard shortcut. The AI writes, checks and rewrites, so a
run is long enough to need visible progress.

## Capabilities and Constraints

- Works on Greenhouse, Ashby, Lever, Workable and Gem forms, and on other forms through a general
  filler. LinkedIn Easy Apply is a separate switch, off by default, with a warning.
- One score only, for how well the profile matches the job. Answers never get a score.
- Personal and legal questions (demographics, visa, agreements) are filled only from answers the
  person saved, and are never sent to the AI. Contact details are never sent to the AI.
- Captchas and the submit button are always the person's.
- Use a Claude, OpenAI or Gemini key or connect local Codex.
- Everything is stored in the browser, with export, import and delete.

## Brand Commitments

- Name: Slayply.
- Look: a sticker album. Playful on the surface, strict about what each shape and colour means.
- Voice: a friend who is good at this. Short, warm, a bit cheeky, with a little slang where it lands
  ("Watch it cook", "Your lore"). At most one joke on a screen, and never at the applicant's
  expense. Buttons name their action. Errors, consent, privacy and legal text stay plain. No hype.

## Evidence on Hand

- The product itself, filmed on a made-up form (`docs/media`, `apps/site/src/media`), and the table of
  tested sites in `README.md`.
- No users, testimonials, success rates or time savings have been measured. Never claim any.

## Product Principles

1. The person holds the pen: nothing is sent, agreed to or submitted for them.
2. True before impressive.
3. Ask once.
4. Show what needs the person first; keep what is done quiet.
5. Say plainly what is sent, where, and what could not be done.

## Accessibility & Inclusion

WCAG 2.2 AA, full keyboard use, reduced motion, and light and dark themes.
