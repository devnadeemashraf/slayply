# ADR-0027: The website counts visits, and the extension counts nothing

- **Status:** Accepted
- **Date:** 2026-12-24

## Context

There was no way to know whether anyone finds the website. GitHub counts downloads and stars, but not who reached the site or from where. The product promises no tracking, and that promise has to stay true.

## Decision

- The website counts visits with GoatCounter, from `apps/site/src/visits.js`. It sets no cookie, stores nothing in the browser and keeps no IP address.
- We send the request ourselves, so the site still loads no one else's code. The security policy allows a connection to that one address and nothing more.
- A browser that sends Do Not Track or Global Privacy Control is not counted.
- Downloads and stars come live from GitHub, and the home page shows them. If GitHub does not answer, the numbers stay hidden. A download is never called a user.
- The extension has no counter, and never will. The privacy page says all of this.

## Options considered

1. **Google Analytics.** Cookies, consent banners and profiles. It breaks the promise.
2. **Cloudflare Web Analytics.** Private enough, but it needs their script on every page.
3. **Only GitHub's numbers.** No new service, but they say nothing about the site.
4. **GoatCounter.** Open source, free at this size, and one small request. Chosen.

## Consequences

- Visits are undercounted, because blockers and opted-out browsers are left out.
- The counter's address is in `visits.js` and in `render.yaml`. Change both together.
