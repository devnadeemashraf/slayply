# Claude Code

Read [`AGENTS.md`](AGENTS.md) first. It has the rules, the commands and the reading order.

Hooks in `.claude/settings.json` run `scripts/claude-guard.mjs`. They block edits to the lockfile and generated files, reading secrets, force-pushes, commits or pushes on `main` and merging pull requests, and they format files after an edit.
