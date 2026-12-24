# Case study: one click, one application

## The problem

Job applications ask for the same details again and again, then add two or three questions that decide whether anyone reads them. The first version of Slayply helped with those questions only. You captured the job, moved through three steps, copied each answer and pasted it into the form. It wrote honestly, but it left you with most of the work.

Version 2 started from one sentence: *you are the pilot, but one click does the rest, and all you do is press submit.*

## What had to change

The first version was built around the opposite promise. Its specification said it would never write into a page. Its server, its screens and its prompts all followed from that. So this was a rebuild of the core, not an extra button.

| | Version 1 | Version 2 |
| :-- | :-- | :-- |
| To finish a form | Capture, review, generate, copy, paste, for each question | One click, then read |
| Requests | Through a hosted relay | Straight from the browser to the AI provider |
| Unsupported claims | Marked in red for you to remove | Rewritten, or handed to you and not filled in |
| Site access at install | The relay | None |

## The hard parts

### Filling a form that does not want to be filled

A modern form is rarely made of plain inputs. React ignores a value that is set directly. A "drop-down" is often a text box that opens a list on mouse-down and forgets what you typed unless you pick a suggestion. Workday searches only after Enter is pressed.

The first instinct is a list of selectors for each site. Those break whenever a site changes its markup. The page agent works from what a person sees: labels, roles and visible options. After it sets a value, it reads the value back. If the page did not take it, the field goes on your list and is not reported as done.

### Making "top notch" something a machine can check

An AI answer usually fails in one of two ways: it claims something untrue, or it could be sent to any company.

- Facts have IDs, and every draft must cite the ones it used.
- Code catches what code can: a number, product name or employer that is in neither the facts nor the job post, a broken length limit, a stock phrase.
- A second AI call with different instructions looks for claims that go further than the facts, and for sentences that would suit any company.
- A draft that fails goes back with the exact problems, twice at most. After that it is yours to decide.

When a fact is missing, the writer is told not to work around it. It asks one short question, and your answer becomes a new fact.

### Making it sound like a person

The first true answers were also dull. A cover letter came back as the resume in full sentences, because the writer had been told to repeat facts and add nothing.

- Each kind of question now has a set shape, with the answer in its first sentence. The AI returns paragraphs, so code can check the shape instead of hoping for it.
- The profile asks for what a resume leaves out: what you enjoy, an opinion you hold, what people come to you for, and a few lines you wrote.
- The writer may add judgement about the work, never history. The second pass knows the difference.
- Long dashes, curly quotes and emoji are replaced by code after every reply. Asking the AI not to use them was not reliable enough.

### Keeping private answers away from the AI

Forms ask about gender, disability and visa status next to "why us?". Sending the whole form to an AI would be simpler and wrong. Code recognises these questions before any prompt is built. They are filled only from an answer you saved. The code that turns a profile into facts for the AI cannot be given the private part: it does not compile.

### Removing the server

The relay existed to keep provider calls out of the browser. For a tool that runs on your own key, that added a server to trust, a cold start and a timeout, and protected nothing. All three providers accept calls from an extension once you allow it, so the relay was deleted.

## Results

These were measured during the rebuild, and nothing else is claimed.

- **Live forms.** Filling a live form at Greenhouse, an embedded Greenhouse, Gem, Ashby, Lever and Workable left no field failed. The details were made up, uploads were blocked and nothing was submitted. Workable's resume box was skipped.
- **Less code.** The packages went from about 14,200 lines of TypeScript to about 11,400, not counting tests, while the product does more.
- **Size.** The built extension is 2.2 MB, against a limit of 3.5 MB.
- **Tests.** More than 500 automated tests, including the built extension driven in a real browser.

## What is not proven

- The graded run against real AI models has not been recorded for version 2, and it has had little use with real keys. A quality set is ready: four made-up applicants, each with a trap question, graded for invented claims.
- Workday and LinkedIn are tested on copies of their forms. SmartRecruiters, iCIMS and SuccessFactors forms could not be reached for testing.
- No user has been studied, so there are no claims about time saved or interviews won.
