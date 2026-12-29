# Legal and privacy notes

Written by the project, not by a lawyer. Have a lawyer review it before shipping this commercially or accepting money.

## Licence

Slayply is released under the [MIT licence](../LICENSE). Dependencies must use a permissive licence (MIT, ISC, BSD, Apache-2.0). GPL and AGPL code is not accepted. The licence texts of everything built into the extension ship with it as `licences.txt`. The typefaces, Lilita One and Figtree, ship under the SIL Open Font License, with its texts in `packages/ui/src/fonts/`.

## Websites' terms

Some websites forbid software that fills in or reads their pages. The person using Slayply is responsible for following the terms of the sites they use it on.

**LinkedIn.** Section 8.2 of the [LinkedIn User Agreement](https://www.linkedin.com/legal/user-agreement) forbids, among other things, software and browser extensions that automate or modify its site. LinkedIn may restrict accounts that use them. Slayply therefore does nothing on LinkedIn until the person turns on a separate switch that states this risk. Even then it fills only the open Easy Apply window, once for each click. Read the current text of the agreement before relying on this note.

**Everywhere.** Slayply acts only when clicked, on that tab. It does not browse, search, collect listings, submit, sign in, or get past captchas and bot checks.

## Privacy

- The extension has no server, accounts or analytics. The website counts visits with GoatCounter, without cookies. The profile, resumes, saved jobs, saved answers and API key are stored only in the browser.
- The job post, the form's open questions and the profile's facts go to the AI provider the person chose, using the person's own key or through Codex on their computer. The optional local adapter forwards requests to Codex without receiving an API key. That provider's terms cover what it keeps.
- Email, phone, address, links, current pay and answers to personal and legal questions are never sent to the AI.
- When a form does not show the job description, Slayply requests it from that job site's public data. The request contains only the job's public address.
- The website sets no cookies. Its home page asks GitHub for the newest version number.

The [privacy page](../apps/site/src/privacy.html) is the version people see. Keep the two in step.

## Chrome Web Store

The extension has a single purpose, contains no remotely hosted code and does not hide its code. It asks for access to a provider or an embedded form only when it is needed.

## Disclaimer

The disclaimer is in the [README](../README.md#disclaimer) and on the [website](../apps/site/src/index.html). Keep the two in step.
