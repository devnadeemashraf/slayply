# Architecture

Slayply is a Chrome extension with no hosted backend. This page explains how a click becomes a filled form. What it must do is in [SPEC.md](SPEC.md), and why it is built this way is in the [decision records](adr/README.md).

## The parts

```mermaid
flowchart TB
    subgraph ext["apps/extension"]
        BG["entrypoints/background<br/>turns the click into a message"]
        Panel["entrypoints/sidepanel<br/>joins everything together"]
        Features["features/<br/>apply, home, jobs, profile, settings, setup"]
        Page["page/<br/>reads and fills the page"]
        Data["data/<br/>IndexedDB and settings"]
        AI["ai/<br/>key, permission, one question"]
    end
    Core["packages/core<br/>decides, scores, writes, checks"]
    Providers["packages/providers<br/>Claude, OpenAI, Gemini"]
    UI["packages/ui<br/>colours, type, controls"]

    BG --> Panel --> Features
    Features --> Page & Data & AI & UI
    Features --> Core
    AI --> Providers
```

Dependencies point one way, and `scripts/boundaries.test.mjs` fails the build when they do not:

- `packages/core` imports only Zod. It knows nothing about browsers, storage or AI vendors, so all the rules run in fast tests.
- `page/` and `data/` know nothing about each other or about the features.
- Features do not import one another. Setup is the exception: it reuses the profile and settings forms.

## One click, step by step

```mermaid
sequenceDiagram
    actor You
    participant Agent as Page agent
    participant Session as Apply session
    participant Core
    participant AI as Your AI provider

    You->>Session: click the icon
    Session->>Agent: read this page
    Agent-->>Session: fields, job text
    Session->>Core: runApplication
    Core-->>Session: a decision for each field, no AI used
    Session->>Agent: fill what is known
    par Read the job
        Core->>AI: job post and facts
        AI-->>Core: requirements, each with the facts that meet it
        Core-->>Session: match score
    and Write the answers
        Core->>AI: questions, job post and facts
        AI-->>Core: drafts with fact IDs
        Core->>Core: check numbers, names, limits
        Core->>AI: second pass for unsupported claims
        Core-->>Session: ready, missing a fact, or held
    end
    Session->>Agent: fill each answer that passed
    You->>You: read, change, submit
```

### Reading the page

`page/agent.ts` is injected into the clicked tab with `activeTab`. It runs in the extension's isolated world, so the page's own scripts cannot call it. It returns plain data: for each field a label, a kind, its options and limits. Embedded forms are read frame by frame and joined into one list.

It works from labels and roles, not from one hard-coded selector per site. The differences between sites are kept in three places: `widgets.ts` and `menus.ts` for controls that behave unusually, `job-source.ts` for a site's public job data, and `stage.ts` for telling a form from a sign-in page.

The [application pipeline audit](APPLICATION_PIPELINE.md) covers the multi-step reader and its limits. A field-only rescan bypasses job retrieval. The session checks the job key, frame, active dialog and available step marker before treating a new field as a conditional follow-up. The user starts each new step manually. A posting snapshot restores job context after a panel restart, while field references and drafts stay in the running session.

### Deciding

`core/plan.ts` gives every field one outcome before any AI is asked. `core/topics.ts` names what a field asks for: an identity detail, a repeated question such as notice period, a sensitive one, or an open question. Only open questions are written by the AI. The order matters for safety: a personal question is recognised here and never reaches a prompt.

### Suggesting pay

`core/salary.ts` calculates a review-only amount on the device. `planField` routes a minimum, numeric or unit-specific pay request to the applicant before looking up saved answers. The editor reads structured profile entries and saved jobs locally. Approval uses the ordinary fill queue with the page's typing protection enabled.

The first choice is an explicit range from the job page. Otherwise use the median endpoints of at least three comparable postings from other companies saved in the last 180 days, matching title, country and currency. For GBP questions about supported roles in the UK or with no known country, the final range source is a dated snapshot of nine [National Careers Service profiles](https://nationalcareers.service.gov.uk/explore-careers). Each result links to the relevant profile. Check the linked starter and experienced figures before extending the snapshot beyond 29 December 2027.

The experience adjustment is a Slayply heuristic. Each completed year in related roles moves the suggestion 10% of the way from the lower end towards the upper end, capped at the midpoint. Overlapping months count once. Use a higher profile minimum, or the minimum alone when no range is available. Divide an annual estimate by 12 for a monthly request and round up. Only the applicant can decide their actual minimum.

### Writing

`core/write.ts` drafts, checks and rewrites. Facts carry IDs such as `F07`, and each draft must cite the ones it used. `core/grounding.ts` then compares the draft's numbers and names with the facts and the job post. A second AI call, with its own instructions, looks for claims the facts do not support. A draft gets two rewrites, and a true one gets a single rewrite for style.

`core/format.ts` picks a shape from the question and the size of its box, describes it to the writer, and checks what comes back paragraph by paragraph. `core/typed.ts` replaces every character a person would not type. Both are described in [ADR-0026](adr/0026-answers-have-a-shape.md).

Text from the page is marked as untrusted in every prompt. The AI's reply can only become text in a field, or a choice from the options the page offered. It cannot cause an action.

### Talking to a provider

`packages/core` needs one thing from an AI: a question in, checked JSON out. That is the `Ask` type. `packages/providers` implements it for three vendors. Each vendor is one file that describes its requests, events and errors. Everything else is shared in `client.ts`:

- **Limits.** A provider's "too many requests" can mean four things: too fast, nothing left today, a model the plan leaves out, or no credit. Only the first passes by waiting. The client waits as long as the provider asks, up to 75 seconds, holds back every other question to that model, and then asks one at a time. The other three are explained at once.
- **Thinking models.** Hidden thinking uses up the reply's length and can take minutes. There is no total time limit, only a limit on silence. A reply that thinking has cut short is asked for again with less thinking.
- **Rejected settings.** If a model refuses the effort setting or the schema, the client leaves it out, and remembers that once it has worked.
- **Which model.** "Recommended" is a good everyday model that a free key can use where the provider has one. If the person's plan does not cover it, `ai/ask.ts` moves on to the next one. **Save and test** has the model answer a small question, because a key that can list models may still not be allowed to use them.

### Local Codex

The extension's `ai/codex.ts` implements the same JSON and model-list operations without a provider key. On a click Chrome can grant optional HTTP access to 127.0.0.1. Requests use only port 47321, omit cookies and reject redirects. The setup prompt includes `ai/slayply-codex.mjs` as text. The user runs this adapter locally with Node, outside the extension.

The adapter checks Host and the pinned extension Origin and accepts only POST /models and /ask. It speaks JSON-RPC over standard input and output to one Codex app-server process per request. It lists visible models with the default first. Before sending a question it checks that Codex enforces isolated dynamic tools. Each turn is ephemeral with no tools or environments, uses the chosen model and effort, and supplies the core's JSON schema. Only a completed turn's final message goes back through the usual validation. Disconnecting stops the child. Codex handles its own sign-in and provider traffic.

### Showing progress

`panel/` holds what every screen shares: `nav.tsx` knows which tab and which screen inside it is open, `parts.tsx` has the screen frame, problems and working lines, and `toast.tsx` has the short confirmations. Work that waits on the AI is started with an abort signal, so each wait can be cancelled. A resume is read by a small store outside React, so it carries on while the person looks at another tab.

### Filling

The page can only operate one drop-down at a time, so fields are filled in order from a queue. After setting a value the agent reads it back, and a field that did not take it is shown as "needs you".

## Where data lives

| What | Where |
| :-- | :-- |
| Profile, questionnaire, resumes, saved jobs, saved answers | IndexedDB, in the extension's own origin |
| Settings and API keys | `chrome.storage.local` |
| Latest posting, job facts and match per application tab | Validated in `chrome.storage.session`, removed on tab close, data wipe or browser exit |
| The latest click | `chrome.storage.session`, gone when the browser closes |

Everything read from storage, a backup file, an AI reply or a page is checked with a Zod schema first. If saved data does not match, loading stops and nothing is overwritten.

## Tests

| Command | What it proves |
| :-- | :-- |
| `pnpm test` | The rules, providers, stores and panel logic, without a browser or network |
| `pnpm run test:e2e` | The real page agent and the real built panel in Chromium, on sample forms, with a scripted AI |
| `pnpm run smoke` | The built extension loads, stays inside its memory limit and logs no errors |
| `pnpm quality` | Real answers from a real AI, graded for invented claims. It needs a key and costs money |
| `pnpm run showcase` | Films the built extension for the README, the site and the store |
