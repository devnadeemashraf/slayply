# Chrome Web Store listing

Text to paste into the developer dashboard. Slayply is not on the store yet.

## Name and summary

- **Name:** Slayply
- **Summary:** Fills in a job application in one click, with answers written from your own facts. You check it and press submit.
- **Category:** Workflow and planning. **Language:** English.

## Description

Slayply fills in job applications, and leaves the submit button to you.

It learns about you once, from your resume and a few questions. On a job application, click its icon. It reads the job, tells you how well you match, writes an answer to each question from your own facts, and fills the form in.

- Written answers are short and lead with the point. They draw on what you enjoy and believe about your work, not only your resume. One click adds more detail.
- Every written answer is checked against your facts and rewritten until it passes. You can see which facts it used.
- When it does not know something, it asks you once and remembers.
- Personal and legal questions are filled only from answers you saved, and are never sent to the AI.
- It never presses submit and never touches a captcha.
- It runs on your own Claude, OpenAI or Gemini key. You pay your provider directly.
- No account, no server and no tracking. Your data stays in your browser.

Free and open source (MIT).

## Privacy tab

- **Privacy policy:** https://slayply-site.onrender.com/privacy.html
- **Single purpose:** Fill in a job application that the user has open, using the user's own saved information.
- **Remote code:** No. Everything runs from the package.
- **Data handled:** personally identifiable information (the profile and resume the user saves) and website content (the job post and form the user clicks on). It stays in the browser, except for what is sent, at the user's request, to the AI provider they chose. It is not sold, not used for anything else and not used for lending decisions.

| Permission | Why it is needed |
| :-- | :-- |
| `sidePanel` | The whole interface is the browser's side panel. |
| `storage` | Keeps settings and the API key on the device. |
| `activeTab` | Lets Slayply read and fill the one tab where the user clicks its icon. |
| `scripting` | Runs the form reader in that tab. |
| Optional: `api.anthropic.com`, `api.openai.com`, `generativelanguage.googleapis.com` | Asked for when the user adds a key for that provider. |
| Optional: `https://*/*` | Never asked for as a whole. Slayply asks for one site at a time, when an application form on the page is embedded from that site. |

## Screenshots

Four at 1280x800, made by `pnpm run showcase`:

1. `media/store-1-filled.png`: a form after one click
2. `media/store-2-answer.png`: a written answer and the facts behind it
3. `media/store-3-profile.png`: the profile
4. `media/store-4-jobs.png`: saved jobs

They show a made-up person, employer and form.
