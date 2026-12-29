# Slayply specification

What version 2 does and must never do. The reasons are in the [decision records](adr/README.md); the way it is built is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Promise

You open a job application and click once. Slayply reads the job and the form, says how well you match, writes an answer to each question from your own facts, and fills the form in. You check it and press submit.

## Rules that never bend

1. **It never submits.** No code presses a submit, apply, next or sign-in button, or touches a captcha.
2. **It acts only on a click.** Nothing is read or filled in the background or on a page you did not click it on.
3. **It does not make things up.** An answer may claim only what your facts say about you. It may give a reason or an opinion about the work, never a new event, skill or result. If a fact is missing, it asks you.
4. **Personal and legal answers are yours.** Demographics, right to work, visa and agreements are filled only from an answer you saved, and never sent to the AI.
5. **Contact details are never sent to the AI.** Email, phone, address and links go from your device into the form.
6. **There is no server.** Your key and data stay in your browser. Requests go straight to the AI provider you chose.
7. **It leaves your typing alone.** A field that already has something in it is not changed, even if you typed it while an answer was being written.

## What it does

### Learning about you

- Reads a PDF resume on the device, removes contact details, and asks the AI for structured facts. Any name or number that is not in the resume is dropped.
- A questionnaire covers experience, projects, education, skills, stories, voice, target roles, seniority, locations, work modes, pay and dealbreakers, and things never to claim.
- Reading a resume fills gaps only. It never changes what you typed.

### Filling a form

Each field gets exactly one outcome:

| Outcome | When |
| :-- | :-- |
| Filled | It is in your profile, you saved an answer, or a written answer passed its checks |
| Needs you | It is personal or legal, a fact is missing, a written answer failed its checks, or the page refused the value |
| Left blank | It is optional and there is nothing true worth adding |

- An answer you give can be remembered for the next form. Right to work, sponsorship and pay are remembered for each country, because the true answer changes.
- "Take answers off" removes everything Slayply filled from the page again.
- Later pages of the same application reuse the job that was already read. The applicant advances the page and clicks **Fill this step**. A follow-up scan only handles questions revealed on the same step.
- When the question cannot be read, let the person supply its wording and run the same topic and privacy checks. A supplied job description belongs to this job only. Never teach either input as a candidate fact.

### Reviewing a salary

- Minimum salary questions and requests for specific currencies, periods or numeric amounts require review. A generic salary expectation can still use a saved answer or profile range.
- Show one editable suggestion, its currency and period, and the basis for the amount. Only **Approve and fill** enters the suggestion, as digits for this application. A suggestion is never remembered for another job.
- Use a comparable pay range and related experience, respecting a higher minimum in the same currency from the profile. Calculate locally. Never estimate current or past pay, convert currencies or invent market data. When the evidence is missing or units conflict, ask for a manual answer.

### The match score

One number from 0 to 100, for how well your profile matches the job. The AI judges each requirement and must cite a fact; code adds the score up. Requirements carry 70 points, role 12, location 10 and seniority 8. A target you never set is left out. A job that hits one of your dealbreakers cannot score above 30. Answers never get a score.

### Written answers

- Written in the first person, in your voice, inside the form's limits.
- Short, in a set shape. The first sentence answers the question by itself; the paragraphs after it follow a fixed order:

  | Question | Paragraphs |
  | :-- | :-- |
  | A story ("one challenge you faced...") | The short version, the problem, what you did, the outcome |
  | A reason ("why us?") | The reason, the proof, what you would do there |
  | Anything else open | The answer, the proof, and what it means for the job if that adds something |
  | A cover letter | Greeting, hook, one story, link to the job, close, sign-off |

- "Go deeper" gives the same answer in more detail and "Shorter" cuts it. You can also ask for a change in words.
- Only characters a person types: no long dashes, curly quotes, bullets, markdown or emoji. Code guarantees this.
- Adds to the resume and does not repeat it. It draws on what you say you enjoy, believe and are known for.
- Checked by code for numbers, names, limits, shape, copied resume lines and stock phrases, then by a second AI pass for meaning.
- Rewritten up to twice, and once for style. An answer that still makes an unsupported claim or breaks a limit is shown to you and not filled in.
- Each answer shows the facts it rests on. You can edit it.
- If the employer states a rule about using AI, the panel shows it in their words.

### Keeping track

Each application is saved with its answers and a status: saved, applied, interviewing, offer or rejected. Everything can be exported, imported and deleted.

## Sites

- **Greenhouse, Ashby, Lever, Workable, Gem, Workday, SmartRecruiters:** the job description is also read from the site's public data when the form does not show it.
- **LinkedIn Easy Apply:** a separate switch, off by default, with a warning that LinkedIn's terms forbid it. Read only the active application modal for fields. Keep each question's choices together and preserve prefilled selections. Use a unique international phone prefix locally for the calling code. Leave read-only work history cards and page navigation to the applicant. When the description is missing, try the matching posting on the same site by numeric job ID.
- When facts cannot resolve a choice, show the available options for the applicant to pick. Never invent a preference.
- **Everywhere else:** a general filler that works from labels and standard controls.

What has been proven on live forms is in the [README](../README.md#what-has-been-tested). Keep that table true.

## Limits

| Limit | Value | Checked by |
| :-- | :-- | :-- |
| Extension size | 3.5 MB unpacked | `pnpm run budget` |
| Panel memory | 60 MB | `pnpm run smoke` |
| Access at install | None beyond the page you click | `apps/extension` tests |
| Accessibility | WCAG 2.2 AA contrast in both themes, full keyboard use, reduced motion | `packages/ui` tests, by hand |

## Out of scope

Submitting, finding or applying to jobs in bulk, creating accounts, solving captchas, accounts or sync, and analytics in the extension.
