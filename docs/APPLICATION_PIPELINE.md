# Application pipeline audit

## What failed

An Easy Apply application showed a six-page dialog. Page three was a work history summary with an Edit button. The panel still showed the previous cover letter and offered to learn the job description as a candidate fact. The application title was generic. Opening the matching numeric job URL separately showed a role, company and an About the job heading followed by a list.

The page reader only looked for specific description containers on LinkedIn. It had no separate posting source there. Every scan could call a posting source, even a scan for conditional fields. The panel already reused some AI results but lost them when closed and preferred the longest text, which could be instructions. On other sites the fallback could include form text. Field detection could succeed when question extraction failed.

## How to fill a multi-step application

1. Start with the icon or shortcut. On LinkedIn, enable Easy Apply in Settings only if you accept the account risk explained there.
2. Advance the form yourself. Click **Fill this step** in the panel after each change. For a read-only history card, use the site's pencil first. Review all details before continuing.
3. If the posting is missing, paste its text in the cover letter editor. If a question is missing, use **Show on page**, paste the question alone and choose **Use question**. Neither input is a fact about you.

## Decisions and verification

| Stage | Behavior | Regression coverage |
| :-- | :-- | :-- |
| Identify the job | Use LinkedIn's numeric posting ID across search, detail and application URLs. Preserve IDs after an apply path elsewhere. | job-source.test.ts |
| Read the posting | Prefer posting data or a bounded description section. Try the same-origin posting URL without tracking parameters when LinkedIn's application lacks context. Ignore redirects and never automate sign-in. | agent.test.ts |
| Find questions | Use the active dialog, associated labels, accessible names, nearby text and descriptions. Keep explicit multiline prompts together. | agent.test.ts |
| Decide and write | Reclassify supplied questions before writing. Keep candidate facts, posted requirements and form answers separate. Check generated drafts as before. | session.test.ts |
| Fill and verify | Recheck step identity and editable labels, preserve existing values, wait for menu choices and check that the site retained selections. | agent.test.ts |
| Continue | Reuse job text and match. Follow-up scans read fields only and stop at a changed step. Restore a validated snapshot after reopening the panel. | steps.test.ts |

## Limits

The reader can use rendered controls, open shadow roots and permitted frames. It cannot inspect closed shadow trees or inaccessible frames, infer invisible choices in a virtualized list, or guarantee that a remote response contains JavaScript-rendered content. A separate employer domain needs its own click and a reliable posting identity. The extension does not associate jobs by company name alone.

Live checks used local Codex on one cover letter and the contact pages of three other applications. The cover letter remained unchanged after rescanning, switching tabs and reopening the panel. No application was submitted. The automated browser suite uses local fixtures and scripted responses to verify request counts and multi-step transitions.
