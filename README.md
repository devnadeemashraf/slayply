<div align="center">

<img src="apps/site/src/icon.svg" width="72" height="72" alt="" />

# Slayply

**One click fills in the job application. You press submit.**

A Chrome extension that reads a job application, writes an answer to each question from your own facts, and fills the form in. It runs on your own Claude, OpenAI or Gemini key, or through Codex on your computer.

[![CI](https://github.com/devnadeemashraf/slayply/actions/workflows/ci.yml/badge.svg)](https://github.com/devnadeemashraf/slayply/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/devnadeemashraf/slayply)](https://github.com/devnadeemashraf/slayply/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/devnadeemashraf/slayply/slayply-extension.zip)](https://github.com/devnadeemashraf/slayply/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[Website](https://slayply-site.onrender.com) · [Install](#install) · [How it works](#how-it-works) · [What has been tested](#what-has-been-tested) · [Architecture](docs/ARCHITECTURE.md) · [Case study](docs/CASE_STUDY.md)

<img src="docs/media/demo.gif" width="960" alt="Slayply filling in a job application: contact details, resume and two written answers go in, and five questions are left for the person." />

<sub>The real extension on a made-up application. The AI's replies are scripted for the film.</sub>

</div>

## Why

Every application asks for the same details again, then adds two or three questions that decide whether anyone reads it. Retyping is slow, and AI drafts tend to invent things: a number you never hit, a tool you never used.

Slayply learns about you once. After that, each form takes one click and a read-through.

## What it does

- **Learns about you.** It reads your resume and asks what roles, level, locations and ways of working you want.
- **Scores the job.** One number says how well your profile matches, with the requirements you meet and miss.
- **Fills the form.** Contact details, resume, drop-downs, dates and the questions you have answered before.
- **Suggests a salary for review.** For a minimum salary question, check the amount and its source under **Need you**. Edit it or click **Approve and fill** for that job only. The estimate uses a matching pay range and relevant experience. You decide what you can accept.
- **Writes the rest.** Each open question gets a short answer built from your facts: the point in the first sentence, then the proof. It is checked and rewritten until it passes, and it lists the facts it used. **Go deeper** adds detail when you want it.
- **Sounds like you.** Cover letters and "why us?" answers use what you say you enjoy, believe and are known for, so they add to your resume and do not repeat it. No long dashes, curly quotes or emoji.
- **Asks when it does not know.** If a question needs something you never told it, it asks you once and remembers.
- **Never submits.** It never presses submit and never touches a captcha.

## Install

It is not on the Chrome Web Store yet.

1. Download [slayply-extension.zip](https://github.com/devnadeemashraf/slayply/releases/latest/download/slayply-extension.zip) and unzip it.
2. Open `chrome://extensions` and switch on **Developer mode**.
3. Choose **Load unpacked** and pick the folder.
4. Click the Slayply icon. It asks for your AI connection, your resume and the roles you want.

Then open a job application and click the icon, or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>. Read the [disclaimer](#disclaimer) first.

For a multi-step form, advance it yourself and click **Fill this step** in the panel. Slayply keeps the job description for the same application. If a question is missing, use **Show on page** and paste the question into the panel. See the [application pipeline audit](docs/APPLICATION_PIPELINE.md) for supported controls and limits.

## Connect local Codex

Choose **Codex** during setup or in **Settings → AI**. Copy the setup prompt and paste it into Codex on the same computer. It includes the [complete Node script](apps/extension/src/ai/slayply-codex.mjs). You need Node 24.21+ and a signed-in Codex CLI on your PATH with support for isolated dynamic tools. Tested with CLI 0.180.0-alpha.5.1. The app-server protocol is experimental.

Keep the script running, click **Connect and test**, and allow Chrome to reach 127.0.0.1. Slayply asks a small question before saving the connection. Choose a model from Codex or keep its default. Auto picks the thinking effort per question. Your Codex provider receives the same filtered questions as a key-based provider and its usage limits apply. This is not offline inference.

To restart, run `node slayply-codex.mjs` in the folder Codex created. Stop that process when finished. Use a trusted computer. The adapter listens only on 127.0.0.1:47321 and checks the extension origin, but other local programs can impersonate a browser or occupy the port. Never expose or forward it.

## How it works

```mermaid
flowchart LR
    Click(["Your click"]) --> Agent

    subgraph Browser["Your browser"]
        Agent["Page agent<br/>reads and fills the form"]
        Core["Core<br/>decides each field"]
        Store[("Your profile,<br/>resume and answers")]
        Agent <--> Core
        Store --> Core
    end

    Core <-- "job, questions, facts" --> AI["Claude, OpenAI,<br/>Gemini or Codex"]
```

1. **Read.** The click gives Slayply access to that one tab. It finds the fields, their labels and the job description.
2. **Decide.** Plain code sorts every field: fill it from your profile, reuse a saved answer, write it, ask you, or leave it. No AI is involved, so the form starts filling at once.
3. **Match and write.** The job is scored and the answers are drafted at the same time.
4. **Check.** Code checks numbers, names and length limits. A second AI pass looks for claims your facts do not support. What fails is rewritten up to twice. What still fails is handed to you and not filled in.
5. **Fill.** Answers go in as they pass. You read them, change what you like and submit.

There is no Slayply server. [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) has the details, and the [decision records](docs/adr/README.md) say why.

## What has been tested

| Site | Tested so far |
| :-- | :-- |
| Greenhouse (also embedded), Ashby, Lever, Gem | Live forms filled with made-up details, never submitted |
| Workable | The same, except the resume box |
| Workday | A copy of its form. The real one needs an account |
| SmartRecruiters | Job descriptions read live. Its form is behind a bot check, so filling is untested |
| LinkedIn Easy Apply | Local Codex on four live drafts, covering one cover letter and three contact pages. No submissions. Multi-step transitions tested on sample forms. Off by default because LinkedIn's terms forbid it |
| Other career sites | A general filler. No field failed on live Breezy and Teamtailor forms; expect gaps elsewhere |

**AI testing.** A signed-in Codex CLI read a fictional resume and filled a sample application in Chromium. It wrote two answers and left a question about missing experience for the applicant. The regular automated suite uses scripted replies. The graded run against real models has not been recorded for version 2. If you try it, please [say how it went](https://github.com/devnadeemashraf/slayply/issues/new/choose), and never paste your key into an issue.

## Privacy

| What | Where it goes |
| :-- | :-- |
| The job post, the form's open questions, and your profile's facts | To the AI provider you chose, using your key or local Codex |
| Your email, phone, address and links | Into the form, never to the AI |
| Your answers to personal and legal questions | Into the form, never to the AI |
| Your resume | The file goes into the form. Its text, without contact details, goes to your AI provider |
| Your API key | To the AI provider it belongs to, with each request |
| Your saved jobs | They stay in your browser |

The extension has no accounts, analytics or tracking. The website counts visits, without cookies. Nothing is granted at install beyond the page you click. Details are on the [privacy page](https://slayply-site.onrender.com/privacy.html).

## Build it yourself

You need Node 24.21 or newer, pnpm 12.10 or newer, and Chrome.

```bash
git clone https://github.com/devnadeemashraf/slayply.git
cd slayply
pnpm install
pnpm exec turbo run build --filter=@slayply/extension
```

Load `apps/extension/.output/chrome-mv3` as an unpacked extension.

| Folder | What it holds |
| :-- | :-- |
| `packages/core` | The rules: what to do with each field, the match score, writing and checking. No browser code |
| `packages/providers` | Claude, OpenAI and Gemini behind one small interface |
| `packages/ui` | Colours, type and controls, shared by the panel and the site |
| `apps/extension` | The extension: page agent, side panel and storage |
| `apps/site` | The website |

`pnpm run check` runs everything CI does except the browser tests, and `pnpm run test:e2e` runs those. [`CONTRIBUTING.md`](CONTRIBUTING.md) has the rest.

## Contributing

If Slayply saved you some retyping, [star it](https://github.com/devnadeemashraf/slayply), so the next person can find it.

Bug reports, forms that do not fill and ideas are all welcome: [open an issue](https://github.com/devnadeemashraf/slayply/issues/new/choose). To change the code, start with [`CONTRIBUTING.md`](CONTRIBUTING.md). Everyone here follows the [code of conduct](CODE_OF_CONDUCT.md). Report security problems [privately](SECURITY.md).

## Disclaimer

Slayply is free, open-source software under the MIT licence, provided **as is**, without warranty of any kind. You use it at your own risk.

- **Not affiliated.** Slayply is not affiliated with, endorsed by or sponsored by any company named here, or by any employer. Names and trademarks belong to their owners.
- **AI can be wrong.** The checks help, but they do not guarantee accuracy. You are responsible for everything you submit under your name.
- **Your accounts and costs.** You are responsible for following the terms of the websites you use it on and of your AI provider, and for any charges on your API key.
- **No guarantees.** It does not promise interviews, offers or any other outcome. It is not legal, career or professional advice.
- **Limit of liability.** To the fullest extent the law allows, the author is not liable for any loss or damage from using it, including rejected applications, account action by a third party, API charges or lost data.
- **Downloads are unsigned.** Check the zip's SHA-256 against the value on the release page, or build it from source.

## License

[MIT](LICENSE) © 2026 Nadeem Ashraf. The licences of the code and typefaces it includes ship inside the extension as `licences.txt`.
