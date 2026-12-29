# Slayply updates

Proposed plan for the unpacked GitHub release and a future Chrome Web Store release.

## What works today

Keep the original folder and the existing extension installed. Export a backup in Settings. Close Slayply, extract the new release into a staging folder, then replace the contents of the original extension folder. Keep manifest.json directly inside it. Open chrome://extensions and click Reload on Slayply. Refresh any application tab before the next fill. Check the version and profile before deleting the staged files.

Chrome can [reload a changed unpacked build](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#reload). Its [runtime reload API](https://developer.chrome.com/docs/extensions/reference/api/runtime#method-reload) only reloads what is installed. Pointing an unpacked Windows install at a GitHub zip does not enroll it in [Chrome distribution](https://developer.chrome.com/docs/extensions/how-to/distribute).

## Recommended path for automatic updates

1. Publish a Chrome Web Store build. Keep GitHub zip releases available. Build both artifacts from the same tested commit and check the manifest version against the release tag. Start with a limited test audience and confirm store review and signing before advertising auto-updates.
2. Check the assigned extension ID before migrating anyone. The Codex adapter and setup prompt currently pin the unpacked ID. Generate both from one build-specific ID, check that it matches the running extension and continue rejecting every other origin. Test that older adapters either work or give a clear restart and setup instruction.
3. Guide existing users through a one-time move. Export from the unpacked copy, disable it, install the store copy and verify the data. If the ID changes, import into the new copy and reconnect AI. Backups exclude keys and settings. Keep the old copy disabled until the new one is verified. Test a same-ID migration separately before promising it preserves data.
4. Let Chrome handle [download and installation when idle](https://developer.chrome.com/docs/extensions/develop/concepts/extensions-update-lifecycle). An open side panel can delay installation. Never interrupt a resume read, fill or edit. If Chrome reports a pending update, offer a quiet prompt to close the panel after saving. Avoid polling GitHub or forcing reloads.
5. Release a second test version through the store. Verify that Chrome updates without reinstalling, the ID stays stable, the profile, PDF, saved answers and provider settings survive, and a sample application still fills without submitting. Test an open panel and a stopped Codex adapter. For rollback, ship a higher version containing the last known good code and compatible storage migrations.

## Optional shortcut for unpacked Windows users

If the store route is delayed, offer a separate, user-launched updater. The first run selects the existing extension folder. Later runs would check the official release, show both versions and ask before replacing files. The final step is still Reload in Chrome. No background tasks or new browser permissions.

- First add signed release metadata and pin its verification key in the updater. A checksum from the same download location alone cannot authenticate a release.
- Reject a wrong extension ID, a downgrade, an invalid signature, unexpected permissions, unsafe archive paths and links. Refuse targets that are source checkouts or unrelated folders.
- Stage beside the selected folder. Validate the complete build before swapping folders. Keep the prior version and restore it on failure. Never change Chrome profile storage or add file-write or command execution routes to the Codex adapter.
- Test a clean upgrade and repeat run, damaged downloads, disk-full and locked-file failures, a cancelled update and rollback. Verify that failures leave the current installation usable.

Decide on the store route before taking on maintenance of a separate Windows updater. Neither path requires Slayply to execute downloaded scripts inside the extension.
