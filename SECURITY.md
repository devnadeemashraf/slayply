# Security policy

## Reporting a problem

Please report it privately: open the repository's **Security** tab and choose [**Report a vulnerability**](https://github.com/devnadeemashraf/slayply/security/advisories/new). Do not open a public issue.

Say what you found, how to reproduce it and what it could lead to. This is a one-person project, so allow a few days for a reply.

## What matters most

A report is in scope if it shows any of these:

- An API key reaching anything other than the provider it belongs to.
- Email, phone, address, links, or answers to personal and legal questions reaching the AI.
- Slayply reading or changing a page without a click, or on a tab that was not clicked.
- Slayply pressing submit, or a page making it do so.
- A job page or AI reply that runs code or HTML in the extension, or makes it do anything other than put text in a field or pick an offered option.
- A backup file or resume that runs code, or damages saved data.

## What to know

- Your key and data are stored in Chrome's storage for this extension. Websites and other extensions cannot read them. They are not encrypted, so someone who can read your computer's files could.
- A job page can contain hidden instructions for the AI. Prompts mark page text as untrusted, and answers are checked against your facts, but read every answer before you submit.
- If you think a key has leaked, revoke it with the provider straight away.

## Supported versions

Only the latest release gets fixes. The version 1 relay is kept running for people who have not moved and gets security fixes only.
