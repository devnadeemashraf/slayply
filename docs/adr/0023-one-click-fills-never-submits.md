# ADR-0023: One click fills the form, and nothing submits it

- **Status:** Accepted
- **Date:** 2026-12-24
- **Replaces:** ADR-0015, 0016, 0017 and 0018

## Context

Version 1 promised never to write into a page. That kept it safe and left the person with most of the work: capture, generate, copy, paste, for every question. The product exists to remove that work.

## Decision

- A click on the toolbar icon, or its shortcut, reads the open application and fills it in.
- No code presses submit, apply, next or sign-in, or touches a captcha.
- `activeTab` gives access to the clicked tab only. Access to another site is asked for only when a form is embedded from it.
- A field the person has filled in is left alone, even when they do it while an answer is being written. Undo removes only what Slayply filled and the person has not changed.
- LinkedIn Easy Apply is a separate switch, off by default, with a warning, because LinkedIn's terms forbid it.

## Options considered

1. **Keep copy and paste.** Safest, but it does not solve the problem.
2. **Fill on click and leave submit to the person.** Chosen. The person reads everything before it is sent.
3. **Fill and submit.** Rejected. A wrong or untrue answer would go out in someone's name before they saw it.

## Consequences

- Forms differ a lot, so filling needs a page agent and tests in a real browser.
- Some sites save what is typed before it is submitted. The privacy text says so.
- The page can refuse a value. Every fill is read back, and a refusal is shown to the person.
