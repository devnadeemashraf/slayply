# Slayply 2.0.0

One click now fills in the whole application. You read it and press submit.

## What is new

- **One click.** Slayply reads the job and the form, writes the answers and fills them in. The capture, generate, copy and paste steps are gone.
- **Your resume does the setup.** Add a PDF and Slayply reads your experience, projects, education and skills from it. Then it asks for your target roles, level, locations and ways of working.
- **Answers that are checked before you see them.** Each one is compared with your facts and rewritten until it passes. One that still fails is handed to you and not filled in.
- **Answers a recruiter can read in seconds.** The first sentence is the answer. Short paragraphs follow in a set order: the problem, what you did, the outcome. Every part of a question gets answered.
- **Go deeper, or shorter.** One click gives the same answer in more detail, or cuts it down.
- **Cover letters that are not your resume again.** A greeting, a hook from the job post, one story, and why it matters there. Tell Slayply what you enjoy about the work, under "How you sound", and it uses that.
- **No robot characters.** Long dashes, double hyphens, curly quotes, bullets and emoji never reach the form.
- **It asks once.** When a fact is missing, Slayply asks you, remembers the answer and uses it next time.
- **One score.** A number from 0 to 100 for how well your profile matches the job, with the reasons.
- **Personal questions stay yours.** They are filled only from answers you saved, and are never sent to the AI.
- **No server.** The extension calls Claude, OpenAI or Gemini directly with your key.
- **You always see what it is doing.** Testing a key, reading a resume and filling a form each show the step, the time and a way to stop.
- **A panel that works like an app.** Home, Jobs, Profile and Settings have their own screens with a way back. Jobs can be searched, sorted and filtered, and each one keeps your notes.
- **A new look and voice** for the panel and the website, in light and dark. The form is a page of a sticker album: filled fields are stickers, and dashed orange slots need you.

## Upgrading from version 1

Replace the folder you loaded and press the reload button on `chrome://extensions`. Your profile, saved jobs, key and the text of your resumes are kept. Version 1 did not store the PDF itself, so add your resume again if you want it attached to forms. Chrome asks once for permission to reach your AI provider. To be safe, export your data from Settings first.

Drafted cover letters, recruiter messages and cold emails are no longer made. A cover letter that a form asks for in a text box is written for you. One it wants as a file is still yours to attach.

## Known limits

- Automated tests use scripted AI replies, and the graded run against real models has not been recorded for version 2. It has had little use with real keys so far. Read every answer before you send it.
- Kinds of question are recognised by their English wording. Questions in other languages get the general shape.
- A free Gemini key cannot use every Gemini model. Gemini 4 Neon and Gemini 4 Carbon need billing turned on with Google. The recommended model works on a free key, within Google's limits by the minute and by the day.
- Filled on live forms: Greenhouse, Ashby, Lever, Gem and Workable (except Workable's resume box). Workday and LinkedIn Easy Apply are tested on copies of their forms only.
- LinkedIn Easy Apply is off until you switch it on in Settings, because LinkedIn's terms forbid it.
- It is not on the Chrome Web Store, so Chrome will not update it for you.
