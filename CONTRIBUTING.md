# Contributing

Thanks for helping. Slayply handles people's resumes and fills forms in their name, so a few rules are fixed.

## Rules

- **It never submits.** No change may press submit, next or sign-in, or touch a captcha.
- **It acts only on a click**, and only on that tab.
- **It does not make things up.** Do not weaken the checks in `packages/core/src/grounding.ts` or `write.ts`.
- **Every written answer keeps its shape** and uses only typed characters. See [ADR-0026](docs/adr/0026-answers-have-a-shape.md).
- **Personal answers and contact details never reach a prompt.**
- **No server, accounts or analytics in the extension.** The website counts visits: see [ADR-0027](docs/adr/0027-the-site-counts-visits.md).

[`docs/SPEC.md`](docs/SPEC.md) has the full list. To change one of these, open an issue first.

## Setup

You need Node 24.21 or newer, pnpm 12.10 or newer, and Git.

```bash
git clone https://github.com/devnadeemashraf/slayply.git
cd slayply
pnpm install                                  # also sets up the git hooks
pnpm run check                                # format, lint, tests, types
pnpm exec playwright-core install chromium    # once, for the browser tests
pnpm exec turbo run build
pnpm run test:e2e
```

To work on the panel, run `pnpm --filter @slayply/extension dev`, then load `apps/extension/.output/chrome-mv3-dev`. After a change in `packages/core` or `packages/providers`, build that package so the extension sees it.

No API key is needed. The browser tests use a scripted AI in `apps/extension/e2e/fake-claude.ts`.

## Making a change

1. Branch from `main`.
2. Write a test that fails without your change. Cover bad and hostile input as well as the normal case. Tests must not use the network or a real key.
3. Make the smallest change that passes.
4. Run `pnpm run check` and `pnpm run test:e2e`.
5. Commit with [Conventional Commits](https://www.conventionalcommits.org/), such as `fix(extension): read labels inside a fieldset`, and open a pull request.

If you change a prompt, run `pnpm quality` with your own key and paste the result into the pull request. It costs money.

### Supporting another job site

Most sites need no code of their own. Copy the smallest piece of the form's markup that fails into a page in `apps/extension/e2e/forms/`, with made-up text, and add a test in `agent.test.ts`. Then fix the general rule if you can. Please do not submit test applications to real employers.

### Adding a dependency

It needs a permissive licence (MIT, ISC, BSD, Apache-2.0). If its code ends up in the extension, add it to `BUNDLED` in `apps/extension/licences.ts`, so its licence ships too. A test fails if you forget.

## Style

- Biome formats and lints: `pnpm run fmt` and `pnpm run lint`.
- TypeScript is strict. Use `unknown` and a check, not `any`.
- Anything from a page, a file, storage or an AI is checked with a schema before it is used, and shown as text, never as HTML.
- Never log a key, a prompt, an answer or profile data.
- A comment says why, not what.
- Words on screen are short and friendly, in the voice that `PRODUCT.md` describes. Say what happened and what to do next.

[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) explains where things go. A test enforces it.

## Problems

[Open an issue](https://github.com/devnadeemashraf/slayply/issues/new/choose) for bugs and ideas. For a security problem, follow [`SECURITY.md`](SECURITY.md). Never include an API key or a real application in an issue.

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md). Your work is released under the [MIT licence](LICENSE).
