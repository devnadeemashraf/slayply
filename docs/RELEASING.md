# Releasing

## A new version

1. Set `version` in `apps/extension/package.json` and write `docs/RELEASE_NOTES_v<version>.md`. A test fails if the notes are missing.
2. Run the full set of checks:

   ```bash
   pnpm run check
   pnpm exec turbo run build
   pnpm run test:e2e
   pnpm run budget && pnpm run smoke && pnpm run smoke:site
   ```

3. After any change to a prompt, run `pnpm quality` with a real key. It costs money. Read the answers as well as the result.
4. If the panel changed, run `pnpm run showcase`, look at the pictures and commit them.
5. Load the build in your own Chrome and fill in one live form. Do not submit it.
6. Merge to `main` (the pre-push hook sends contributors through a pull request; the maintainer can push a release with `git push --no-verify`), then tag the commit: `git tag v<version>` and `git push origin v<version>`. The release workflow runs the checks again and publishes the zip with its checksum.
7. Download the published zip, check its SHA-256 and load it once.

## The website

Render builds it from `main` using `render.yaml`. Every push to `main` publishes it.

The site's download button always gives the latest GitHub release, and a tag is accepted only once its commit is on `main`. So when the site describes something new, publish the release first:

1. In Render, switch off auto-deploy for `slayply-site`.
2. Push `main`, then the version tag.
3. Check that the release and its zip are on GitHub.
4. Deploy the site by hand in Render and check that the install page names the new version. Then switch auto-deploy back on.

## The version 1 relay

Version 1 of the extension calls a small server. It runs from the `v1-relay` branch and never redeploys by itself.

- Push `v1-relay` before pushing a `render.yaml` that names it, or Render cannot sync the blueprint.
- To switch it off, delete its block from `render.yaml` and the service in Render's dashboard. Delete the branch last.

## Chrome Web Store

See the [update roadmap](UPDATE_PLAN.md) for the migration, automatic update tests and rollback plan.

Upload the zip from the GitHub release and paste the text from [STORE_LISTING.md](STORE_LISTING.md). The manifest carries a public key, which keeps the extension's ID the same for everyone who installs from the zip. The store may give it a different ID, and saved data does not move between IDs. People who switch should export from Settings first and import afterwards.
