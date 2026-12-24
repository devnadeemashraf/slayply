---
name: Slayply
description: A sticker album for job applications. Every field is a slot, and what needs you stands out.
colors:
  album: "#077d47"
  album-ink: "#ffffff"
  album-page: "#bfe9ff"
  album-page-ink: "#06402a"
  album-sun: "#ffd21f"
  album-need: "#b83406"
  album-need-soft: "#fff0e6"
  sticker-edge: "#ffffff"
  sticker-ink: "#ffffff"
  sticker-profile: "#1268ea"
  sticker-written: "#dd1f66"
  sticker-saved: "#7a3cff"
  sticker-you: "#ffd21f"
  sticker-you-ink: "#06402a"
  sticker-page: "#077d47"
  sticker-need: "#ff5a1f"
  shell: "#077d47"
  shell-ink: "#ffffff"
  page: "#bfe9ff"
  page-ink: "#06402a"
  page-muted: "#2b5a4b"
  page-line: "#4b7f80"
  bg: "#ffffff"
  surface: "#eef8f3"
  surface-2: "#dcefe5"
  ink: "#06281b"
  ink-muted: "#4a6257"
  accent: "#06402a"
  accent-ink: "#ffffff"
  accent-hover: "#0b5f3f"
  line: "#d2e4da"
  control: "#668073"
  held: "#b83406"
  held-ink: "#ffffff"
  held-soft: "#fff0e6"
  mark: "#ffe680"
  focus: "#06402a"
  shell-dark: "#0b4a2e"
  shell-ink-dark: "#f2fff7"
  page-dark: "#12303f"
  page-ink-dark: "#d9f1ff"
  page-muted-dark: "#a5c6d8"
  page-line-dark: "#6d95aa"
  bg-dark: "#0d1512"
  surface-dark: "#16221c"
  surface-2-dark: "#21312a"
  ink-dark: "#e9f5ee"
  ink-muted-dark: "#a3b8ad"
  accent-dark: "#ffd21f"
  accent-ink-dark: "#06281b"
  accent-hover-dark: "#ffe066"
  line-dark: "#2b3c34"
  control-dark: "#7c9487"
  held-dark: "#ffa07a"
  held-ink-dark: "#2e0f00"
  held-soft-dark: "#371c10"
  mark-dark: "#5c4d12"
  focus-dark: "#ffd21f"
typography:
  display:
    fontFamily: "Lilita One, Figtree, Arial Rounded MT Bold, sans-serif"
    fontSize: "clamp(3.25rem, 7.1vw, 6rem)"
    fontWeight: 400
    lineHeight: 0.95
  headline:
    fontFamily: "Lilita One, Figtree, Arial Rounded MT Bold, sans-serif"
    fontSize: "clamp(2.125rem, 4.6vw, 3.5rem)"
    fontWeight: 400
    lineHeight: 1
  title-xl:
    fontFamily: "Lilita One, Figtree, Arial Rounded MT Bold, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 400
    lineHeight: 1.1
  title:
    fontFamily: "Lilita One, Figtree, Arial Rounded MT Bold, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 400
    lineHeight: 1.1
  slot-number:
    fontFamily: "Lilita One, Figtree, Arial Rounded MT Bold, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1
  lead:
    fontFamily: "Figtree, Segoe UI, Helvetica Neue, Arial, sans-serif"
    fontSize: "clamp(1.125rem, 1.5vw, 1.3125rem)"
    fontWeight: 500
    lineHeight: 1.45
  body-site:
    fontFamily: "Figtree, Segoe UI, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.55
  body:
    fontFamily: "Figtree, Segoe UI, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Figtree, Segoe UI, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 700
    lineHeight: 1.45
  small:
    fontFamily: "Figtree, Segoe UI, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  slot: "7px"
  tab: "9px"
  base: "10px"
  slot-large: "12px"
  site-control: "14px"
  page: "18px"
  spread: "20px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
  "6": "40px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.base}"
    padding: "7px 16px"
    height: "38px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
    textColor: "{colors.accent-ink}"
  button-plain:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.base}"
    padding: "7px 16px"
    height: "38px"
  button-plain-hover:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
  button-quiet:
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    padding: "7px 8px"
    height: "38px"
  button-danger:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.held}"
    rounded: "{rounded.base}"
    padding: "7px 16px"
    height: "38px"
  button-danger-hover:
    backgroundColor: "{colors.held}"
    textColor: "{colors.held-ink}"
  button-site:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.site-control}"
    padding: "7px 28px"
    height: "56px"
  input:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.base}"
    padding: "7px 11px"
    height: "40px"
  tab:
    textColor: "{colors.shell-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.tab}"
    padding: "0 9px"
    height: "42px"
  tab-selected:
    backgroundColor: "{colors.page}"
    textColor: "{colors.page-ink}"
  slot:
    textColor: "{colors.page-ink}"
    typography: "{typography.slot-number}"
    rounded: "{rounded.slot}"
    width: "26px"
    height: "32px"
  slot-need:
    backgroundColor: "{colors.held-soft}"
    textColor: "{colors.held}"
  sticker-profile:
    backgroundColor: "{colors.sticker-profile}"
    textColor: "{colors.sticker-ink}"
    rounded: "{rounded.slot}"
  sticker-written:
    backgroundColor: "{colors.sticker-written}"
    textColor: "{colors.sticker-ink}"
    rounded: "{rounded.slot}"
  sticker-saved:
    backgroundColor: "{colors.sticker-saved}"
    textColor: "{colors.sticker-ink}"
    rounded: "{rounded.slot}"
  sticker-you:
    backgroundColor: "{colors.sticker-you}"
    textColor: "{colors.sticker-you-ink}"
    rounded: "{rounded.slot}"
  sticker-page:
    backgroundColor: "{colors.sticker-page}"
    textColor: "{colors.sticker-ink}"
    rounded: "{rounded.slot}"
---

# Design System: Slayply

## Overview

**Creative North Star: "The Sticker Album"**

A job application is a page in a sticker album. Every field is a numbered slot. Most slots can be filled with what you already have, and a few only you can fill. The cover is green, the page that holds the slots is sky blue, and answers are flat, bright stickers with a white border and a slight tilt.

It is playful on the surface and strict underneath. Each shape and each colour has one meaning. The side panel is the album at working size: 360 to 500px wide, compact, and white (or near black) wherever you read and type. The website is the same album at page size, where one flat colour can own a whole section.

The shared parts are in `packages/ui`: tokens in [`theme.css`](packages/ui/src/theme.css) and controls in [`components.css`](packages/ui/src/components.css). The panel and the website both use them. If this document and the code disagree, the code is right. Fix the document in the same change.

**Key Characteristics:**

- Green cover, sky page, plain ground for reading.
- Numbered slots and tilted stickers with white borders.
- Shape says the state. Colour says the source.
- Orange marks what needs the person.
- One loud typeface and one quiet one.
- One large movement: the slap.

## Colors

The palette is flat and bright, held together by deep green ink. There are three groups: album colours, sticker colours, and theme colours that change between light and dark. Names ending in `-dark` in the frontmatter are the dark values of the same token.

### Primary

- **Cover Green** (`album`, `shell`): the panel header, and the site's header and footer. In the panel it darkens in dark mode.
- **Sky Page** (`album-page`, `page`): holds the slots. In the panel: the head of every screen, the strip of slots and empty states. On the site: the open spread, some full sections, and the title of every reading page.
- **Deep Green** (`accent`, `album-page-ink`): the main button, ticked controls and focus in light mode, and the ink on sky and yellow.

### Secondary

- **Sun Yellow** (`album-sun`, `accent-dark`): owns whole sections on the site, and the button in its top bar. In dark mode it becomes the main button, ticked controls and focus. The same yellow is the sticker for an answer you gave.
- **Need-you Orange** (`held`, `held-soft`, `sticker-need`): `held` is the readable ink and border, `held-soft` is the ground behind it, and `sticker-need` is for the big "Need you." sticker on the site.

### Tertiary

Sticker colours say where an answer came from. They are the same in both themes.

- **Profile Blue** (`sticker-profile`): from your profile.
- **Written Pink** (`sticker-written`): written for this job.
- **Saved Violet** (`sticker-saved`): an answer you saved.
- **Your Yellow** (`sticker-you`): you, just now. It takes deep green ink, not white. Finished setup steps use it too.
- **Page Green** (`sticker-page`): already on the page.
- **Sticker White** (`sticker-edge`): the border of every sticker. A whole white sticker means no source is known yet.

### Neutral

- **Ground** (`bg`): where you read and type.
- **Pale Mint** (`surface`, `surface-2`): notices, hovers, pressed buttons and code.
- **Ink** (`ink`) and **Soft Ink** (`ink-muted`): text, and secondary text.
- **Page Ink** (`page-ink`, `page-muted`): the same two roles on sky.
- **Hairline** (`line`): dividers only.
- **Control Line** (`control`) and **Slot Line** (`page-line`): borders of controls and empty slots.
- **Marker** (`mark`): selected text.

### Named Rules

**The Source Rule.** A sticker's colour says where the answer came from, and nothing else. A new source needs a new token, and a contrast check.

**The Orange Rule.** Orange means one thing: this needs you. That covers open slots, the "Need you" group, problems to fix and the second click on a deletion. Never use it as decoration or as a general accent.

**The Two Grounds Rule.** On the site, the album colours are fixed in both themes and plain sections follow the system. In the panel, the cover and the sky page have dark versions, but the stickers do not change.

**The Checked Pairs Rule.** `theme.test.ts` lists the colour pairs in use. Text needs 4.5:1. Focus rings and control borders need 3:1. White on `sticker-need` is checked only to 3:1, so use it only for very large type. Add a new pair to the test before you use it.

## Typography

**Display Font:** Lilita One (with Figtree, Arial Rounded MT Bold)
**Body Font:** Figtree (with Segoe UI, Helvetica Neue, Arial)

**Character:** Lilita One is fat and round, like the name on a sticker. Figtree is plain and friendly, and does all the explaining. Both are served from our own files.

### Hierarchy

- **Display** (400, clamp(3.25rem, 7.1vw, 6rem), 0.95): the home page title. Reading pages stop at 4.5rem. The closing lines are close to this size.
- **Headline** (400, clamp(2.125rem, 4.6vw, 3.5rem), 1): section titles on the site, up to 20 characters wide.
- **Title XL** (400, 1.625rem, 1.1): screen titles in the panel, and headings in legal and privacy text. Empty states go up to 2.125rem.
- **Title** (400, 1.1875rem, 1.1): group titles and the status line in the panel.
- **Slot number** (400, 0.8125rem, 1): the number in a slot. It grows with the slot.
- **Lead** (500, clamp(1.125rem, 1.5vw, 1.3125rem), 1.45): the sentence under a title on the site.
- **Body** (400, 0.9375rem in the panel with 1.45, 1.0625rem on the site with 1.55): text, up to 68 characters wide.
- **Label** (700, 0.9375rem): field names, buttons and tabs.
- **Small** (400, 0.8125rem): hints, notes and dates.

### Named Rules

**The Two Voices Rule.** Lilita One is for titles, slot numbers, counts and statuses. Figtree is for everything a person reads: sentences, labels, buttons, tabs and form text.

**The One Weight Rule.** Lilita One has one weight, 400. Never ask for bold. Make it louder with size.

**The Plain Words Rule.** The jokes live in titles, statuses and empty states, at most one on a screen. Buttons name their action. Consent, error, privacy and legal text stay plain.

## Layout

The spacing scale has six steps, from 4px to 40px. In the panel, blocks have 24px above and below and 16px at the sides. Rows have 12px above and below.

The panel is one column. The green cover holds four tabs in one row, down to 360px. Chrome already shows the name above the panel, so only setup repeats it. Under the cover, every screen has the same three parts: a sky head with its title, a body that scrolls, and a foot for its actions when it has any. On the Apply tab the slots also stick to the top. A long form scrolls inside its strip of slots (122px at most), so the slots never push out the fields. Fields that need the person come first, with the first one open.

The site has two widths: 1180px for content and 1360px for the open spread. The spread is two equal pages with a soft fold between them. Sections are 56 to 104px apart, and coloured bands run edge to edge.

At 800px and below, the links in the top bar fold into a menu. At 860px and below, the spread, states and closing sections become one column and the fold goes away. At 640px and below, the film shows the panel alone and each picture sits under its words. Tables scroll inside their own box, never the page.

## Elevation & Depth

Surfaces are flat. Depth comes from blocks of colour, thin lines and stickers. Only things that are stuck on have a shadow: stickers, and framed pictures and film on the site.

### Shadow Vocabulary

- **Sticker shade** (`box-shadow: 0 2px 5px rgb(4 40 27 / 28%)`): the only shadow, the same in both themes.

### Named Rules

**The Stuck-On Rule.** If it has the shadow, it is a sticker or is framed like one. Panels, rows, buttons and fields are flat.

**The Slap Rule.** The one large movement is a sticker landing in its slot. In the panel, a sticker waits lifted, tilted 11 degrees and slightly larger, and drops into place when the field is filled. It is one element that changes state, not two. Everything else moves a few pixels at most. On the site, pictures and field names land the same way as the page scrolls to them, and the open slots land when someone clicks them.

**The Durations Rule.** Durations live only in `theme.css`: `--dur-fast` (120ms) for hover and press, `--dur-base` (260ms) for tabs and switches, `--dur-slap` (420ms) for the landing, `--dur-lift` (900ms) for a sticker held over its slot while it is written, and `--dur-spin` (800ms) for one turn of the spinner. They all drop to almost zero when the person asks for less motion. A duration written anywhere else misses that setting.

## Shapes

Shapes are rounded rectangles, taller than wide for slots and stickers. Corners grow with the object: 7px on a slot, 10px on controls, 12 to 14px on large slots and site buttons, 18px under the sky page and 20px on the spread.

Dashed lines mean a place waiting for something. Stickers have a solid white border, 2px at working size and up to 7px on the site. They tilt between 1 and 4 degrees, and neighbours tilt differently so a row looks hand-stuck. The mark is the same idea: three stickers and one dashed orange slot on green.

### Named Rules

**The State Rule.** Shape says the state of a slot, so it still reads without colour.

- **Empty:** a dashed box.
- **Waiting or being written:** a sticker lifted off its slot. While it is being written, it hovers.
- **In:** a sticker sitting in its slot.
- **Needs you:** a dashed box with its number, on the orange ground.
- **Left blank:** a thin solid box with a short dash.
- **Taken off:** an empty dashed box that keeps its number, on the plain page.

## Components

### Slots and stickers

The signature part of the product.

- **Slot:** 26 by 32px in the panel, 58 by 74px in empty states, 78 by 100px on the site's guide.
- **Number:** the field's place on the form. The row for that field shows the same slot with the same number.
- **In the strip:** each slot is a button that takes you to its field. Arrow keys, Home and End move along the strip. Hover lifts a slot by 2px. Its accessible name is the field and its state.
- **Elsewhere:** profile sections and setup steps use the same slots. The current setup step is a needs-you slot. Finished steps are yellow stickers.
- **On the site:** large stickers have a flat colour above a white strip with the field's name. They land one after another when the page opens. The four open slots are buttons: a click sticks an answer in, and another peels it off. The star section has one more open slot, numbered with the next star. Its yellow sticker waits beside it and lands when someone goes for the button.

### Buttons

Flat and solid, with bold Figtree.

- **Shape:** gently rounded (10px), 2px border, at least 38px tall. On the site: 14px corners and 56px tall.
- **Primary:** deep green with white text in light, yellow with deep green text in dark. On the green cover it is white, and turns yellow on hover.
- **Plain:** ground colour with a control-line border. Hover darkens the border and tints the ground.
- **Quiet:** underlined text with no box, for the lesser choice.
- **Danger:** orange border and text, filled on hover. It appears only as the second click of a deletion or a replacement, in place, with a quiet way out beside it.
- **Press and focus:** press shrinks it to 97%. Focus is a 2px ring with a 2px gap.
- **Disabled:** hairline border, pale ground, soft ink.

### Inputs / Fields

- **Style:** ground colour, 2px control-line border, 10px corners, at least 40px tall. The label is above in bold, with the hint under it.
- **Focus:** the border takes the focus colour, with a ring touching it.
- **Error:** orange border, with a plain sentence under the field.
- **Text areas:** grow with their text, up to 60% of the window height.
- **Checks and switches:** use the accent colour when on.

### Navigation

- **Tabs:** four dividers on the green cover, each an icon and a word. The current one is sky blue and runs into the head of its page. On Apply, the number of fields that need the person takes the icon's place. Arrow keys move between tabs.
- **Screens inside a tab:** a list line with an arrow opens one. It slides in 12px, takes the focus, and has a back button. Escape also goes back. The list keeps its place underneath.
- **Site:** a green bar that stays at the top, with the name, four links and one yellow button. The underline appears on hover and marks the current page. At 800px and below the links fold into a menu.

### Feedback

Nothing the person starts is ever silent.

- **Busy button:** a spinner takes the icon's place, the words stay, and a second press does nothing.
- **Working line:** for anything that waits on the AI. It says what is happening in plain words, counts the seconds, and has a way to cancel.
- **Filling a form:** the foot becomes a status bar with the current step, a progress bar, the time and Stop.
- **Reading a page or stored data:** empty slots or grey lines the size of what is coming, so nothing jumps.
- **Done:** a tick line beside what was done, or a short dark toast at the bottom, above the foot, when the thing itself is gone from the screen. Choosing another tab clears it.
- **Saving by itself:** "Saving", then "Saved", next to the title.
- **Icons:** one set, drawn as 2px strokes in `icon.tsx`. An icon never stands alone without a name for screen readers.

### Rows

- **Style:** a slot, a bold label and the answer, divided by hairlines. Short answers share one line. Long answers stop at three lines until opened.
- **Groups:** "Need you", "Written for you", "Already had these", "Taken off" and "Left blank", in that order. Only "Need you" has a coloured ground.

### Notices and problems

- **Notice:** pale mint ground, no border.
- **Problem:** soft orange ground, plain words, and a way forward when there is one. It is announced when it appears.

### Framed media

- **Style:** film and screenshots on the site get a white border (5 to 10px), 18px corners and the sticker shade. A picture may tilt 1.5 degrees. The film stays straight, never starts by itself, and has one button that covers it: "Play the film", then "Pause" on hover or focus.

## Do's and Don'ts

### Do:

- **Do** give every state its own shape before you give it a colour.
- **Do** show what needs the person first, and keep what is done quiet.
- **Do** keep a field's number the same in the strip and in its row.
- **Do** name the action on every button: "Fill it in", "Add fact", "Agree and continue".
- **Do** take colours, sizes and durations from `theme.css`, and change light and dark together.
- **Do** keep typing and long reading on the plain ground.
- **Do** check every screen in light, dark, at 360px wide and with less motion.

### Don't:

- **Don't** use orange for anything that does not need the person.
- **Don't** use a sticker colour for a meaning other than its source.
- **Don't** set sentences, labels or buttons in Lilita One.
- **Don't** add a second large movement, or use the slap for anything but a sticker landing.
- **Don't** write a duration outside `theme.css`.
- **Don't** put jokes in buttons, consent, errors, privacy or legal text.
- **Don't** make the site's album colours follow the dark theme.
- **Don't** load fonts, scripts, styles or images from another company's server.
- **Don't** use clubs, crests, flags or emojis.
