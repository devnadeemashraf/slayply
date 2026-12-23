# Instructions for coding agents

Slayply is a Chrome extension that fills in a job application in one click. Read [`docs/SPEC.md`](docs/SPEC.md) for what it must and must never do, [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for where things go, and [`CONTRIBUTING.md`](CONTRIBUTING.md) for how to work. For anything on screen, read [`DESIGN.md`](DESIGN.md) and [`PRODUCT.md`](PRODUCT.md) too.

If documents disagree, the specification wins.

## Commands

| Command | What it does |
| :-- | :-- |
| `pnpm run check` | Tool versions, format, lint, tests and types |
| `pnpm exec turbo run build` | Builds everything. Needed before the browser tests |
| `pnpm run test:e2e` | Browser tests on sample forms, with a scripted AI |
| `pnpm run budget`, `smoke`, `smoke:site` | Size limit, and the built extension and site in a browser |
| `pnpm run fmt` | Formats |

## How to work

- Check a version, API or limit in its official documentation or by running it. Do not rely on memory.
- Write the failing test first. Never weaken, skip or delete a test to get a green build.
- Finish what you start: no stubs and no placeholders.
- Update the documents that a change makes untrue, in the same commit. The table of tested sites in the README must stay true.
- Report what you ran and what you did not.

## Never

- Add anything that presses submit, next or sign-in, gets past a captcha or bot check, or acts without a click.
- Send contact details or personal answers to an AI, or log keys, prompts or profile data.
- Submit a form on a real job site, even as a test.
- Read or change `temp/`, `.env*` or `*.pem`, or print a key.
- Edit `pnpm-lock.yaml`, `dist/`, `.output/` or `.wxt/` by hand.
- Force-push, or commit or push to `main`, unless the maintainer asks for it.
- Add tool or AI attribution to commits or pull requests.

`scripts/claude-guard.mjs` enforces some of these for Claude Code. Other tools must follow them unaided.
