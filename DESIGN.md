---
name: Slayply
description: A yellow post counter that hands you a receipt for every field on a job application.
colors:
  shell: "#ffcc00"
  shell-ink: "#191713"
  shell-line: "#c79f00"
  accent: "#191713"
  accent-ink: "#ffffff"
  accent-hover: "#403c33"
  held: "#b80f2a"
  held-ink: "#ffffff"
  held-soft: "#fdeef0"
  mark: "#ffe680"
  bg: "#ffffff"
  surface: "#f4f4f2"
  surface-2: "#e8e8e4"
  ink: "#191713"
  ink-muted: "#5d5a53"
  line: "#dbdad5"
  control: "#7d796f"
  focus: "#191713"
  shell-dark: "#2b240a"
  shell-ink-dark: "#ffd633"
  shell-line-dark: "#5c4d12"
  accent-dark: "#ffcc00"
  accent-ink-dark: "#191713"
  accent-hover-dark: "#ffdc52"
  held-dark: "#ff8d8d"
  held-ink-dark: "#191713"
  held-soft-dark: "#3b1a1d"
  mark-dark: "#5c4d12"
  bg-dark: "#141310"
  surface-dark: "#1e1d19"
  surface-2-dark: "#2b2923"
  ink-dark: "#f1efe9"
  ink-muted-dark: "#aca89d"
  line-dark: "#38362e"
  control-dark: "#8b8679"
  focus-dark: "#ffcc00"
typography:
  display:
    fontFamily: "Libre Franklin, Franklin Gothic Medium, Arial Narrow, Arial, sans-serif"
    fontSize: "clamp(2.6rem, 7.4vw, 5.75rem)"
    fontWeight: 800
    lineHeight: 0.98
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Libre Franklin, Franklin Gothic Medium, Arial Narrow, Arial, sans-serif"
    fontSize: "clamp(1.75rem, 3.6vw, 2.625rem)"
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: "-0.03em"
  body-site:
    fontFamily: "Libre Franklin, Franklin Gothic Medium, Arial Narrow, Arial, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.55
  title-xl:
    fontFamily: "Libre Franklin, Franklin Gothic Medium, Arial Narrow, Arial, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Libre Franklin, Franklin Gothic Medium, Arial Narrow, Arial, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Libre Franklin, Franklin Gothic Medium, Arial Narrow, Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Libre Franklin, Franklin Gothic Medium, Arial Narrow, Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.45
  small:
    fontFamily: "Libre Franklin, Franklin Gothic Medium, Arial Narrow, Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  base: "3px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
  "6": "40px"
components:
  button-plain:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.ink}"
    rounded: "{rounded.base}"
    padding: "6px 16px"
    height: "36px"
  button-plain-hover:
    backgroundColor: "{colors.surface}"
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.base}"
    padding: "6px 16px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-primary-dark:
    backgroundColor: "{colors.accent-dark}"
    textColor: "{colors.accent-ink-dark}"
  button-quiet:
    textColor: "{colors.ink}"
    padding: "6px 8px"
    height: "36px"
  button-danger:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.held}"
    rounded: "{rounded.base}"
    padding: "6px 16px"
    height: "36px"
  button-danger-hover:
    backgroundColor: "{colors.held}"
    textColor: "{colors.held-ink}"
  button-shell:
    backgroundColor: "{colors.shell-ink}"
    textColor: "{colors.shell}"
    rounded: "{rounded.base}"
    padding: "6px 24px"
    height: "48px"
  field:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.ink}"
    rounded: "{rounded.base}"
    padding: "7px 10px"
    height: "38px"
  notice:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    padding: "12px 16px"
  problem:
    backgroundColor: "{colors.held-soft}"
    textColor: "{colors.ink}"
    padding: "12px 16px"
---

# Design System: Slayply

## Overview

**Creative North Star: "The Registered Post Counter"**

A job application is a batch of items to deliver. Slayply is the counter that takes them and gives you a receipt for each one. The look comes from registered post: a yellow shell, ink-black type, a plain working area, thin ruled lines, and a barcode. The barcode is the one thing people should remember.

One system covers two surfaces. The side panel is a work tool, 360 to 500px wide, open beside the form. It is compact and quiet. The website uses the same colours, type, lines and barcode at the size of a page.

The shared parts are in `packages/ui`. Colours, sizes and durations are in [`theme.css`](packages/ui/src/theme.css), and controls are in [`components.css`](packages/ui/src/components.css). The website copies both files when it is built, so a change there changes both surfaces. If this document and the code disagree, the code is right. Fix the document in the same change.

**Key Characteristics:**

- A yellow shell around a plain working area.
- Ink does the work: text, filled bars and, in light, the main button.
- Red marks what is held for the person.
- Four bar heights show the state of every field.
- One typeface, thin lines, and no shadows.

## Colors

Yellow, ink and one red, with warm greys for the rest. The names in the list at the top of this file match the names in `theme.css`. A name ending in `-dark` is the dark value of the same token.

### Primary

- **Postal Yellow** (`shell`): the panel's header, and the website's header and footer. In the dark panel the header is a deep olive with yellow type.
- **Ink** (`shell-ink`, `accent`): type on yellow, and the main button in light. In dark, the main button is yellow with ink words, because an ink button would not show.

### Secondary

- **Held Red** (`held`): a bar, note or message that waits for the person. In dark it is a light coral, so that it stays readable. `held-soft` is the pale background behind a problem message.

### Neutral

- **Counter** (`bg`): the working area. White in light, warm near-black in dark.
- **Tints** (`surface`, `surface-2`): notices, hovered and pressed buttons, the switch track, and code.
- **Text** (`ink`, `ink-muted`): main text, then hints and other secondary text. The muted ink also colours the bars for "being written" and "left blank".
- **Rule** (`line`): the thin lines between rows and sections. `shell-line` does this job on yellow.
- **Control Edge** (`control`): the border of fields, buttons and switches. It is darker than a rule so that a control is easy to find.
- **Highlight** (`mark`): selected text, and the space behind a bar under the pointer.
- **Focus** (`focus`): the keyboard focus ring. Inside the shell it takes the colour of the shell's type.

### Light and dark

The panel follows the system theme. The person can also choose light or dark in Settings. The website follows the system and has no setting.

The website's shell stays yellow in both themes. Only the working area below it changes. It uses four fixed tokens for this: `--poster`, `--poster-ink`, `--poster-line` and `--poster-held`. They have the same values as the light `shell`, `shell-ink`, `shell-line` and `held`.

### Adding or changing a colour

Put every new colour in `packages/ui/src/theme.css`, and use it by name everywhere else. Give it a light value and a dark value. The dark values are written twice, once for the system setting and once for a forced choice, and both must match.

Then add the new pair to the list in [`theme.test.ts`](packages/ui/src/theme.test.ts). The test checks only the pairs in that list. Text needs a contrast of at least 4.5 to 1. Focus rings and control borders need at least 3 to 1.

### Named Rules

**The Shell Rule.** Yellow is the shell and ink does the work. Yellow does not fill the working area. In dark, it also marks the main button, ticked controls and the focus ring.

**The Held Rule.** Red means one thing: this is held for you. It covers a field that needs an answer, an error to fix, a problem to deal with, and the last step before saved data is deleted or replaced. Red is never decoration or emphasis.

## Typography

**Typeface:** Libre Franklin (then Franklin Gothic Medium, Arial Narrow, Arial, sans-serif)

**Character:** A plain, sturdy grotesque, like the type on a printed form. One variable font file per alphabet range covers every weight. The fonts ship with the project, so nothing is loaded from another site.

### Hierarchy

- **Display** (800, fluid, up to 5.75rem): the website's opening headline. The Privacy page uses a smaller version, up to 4.25rem.
- **Headline** (800, fluid, up to 2.625rem): section headings on the website.
- **Title, large** (800, 1.375rem): the panel's page headings and the name in its header. The name is set tighter, at -0.03em.
- **Title** (800, 1.125rem): section headings in the panel, and the job's title.
- **Body** (400, 0.9375rem in the panel, 1.0625rem on the website): all running text. Lines stop at 68 characters.
- **Label** (600, 0.9375rem): field names, row names, buttons and tabs in the panel. Website buttons use 1.0625rem.
- **Small** (400, 0.8125rem): hints and secondary text in the panel. Errors use this size at weight 600.

The four panel sizes are tokens: `--fs-sm`, `--fs-md`, `--fs-lg` and `--fs-xl`. The website sets its larger sizes in its own stylesheet.

### Named Rules

**The One Typeface Rule.** Libre Franklin sets everything. Weight and size make the order clear. The only exception is code in the install steps, which uses the browser's own code font.

**The Steady Numbers Rule.** Digits all have the same width, so a count such as "9 of 15 filled" does not jump as it changes.

## Layout

Both surfaces use six spacing steps, from 4px to 40px. The website also uses fluid gaps between its large sections.

**The panel** is one column. The header stays at the top, and the area under it scrolls. Each tab keeps its own scroll position. Sections have 24px above and below and 16px at the sides. Rows have 12px above and below. In Apply, the barcode stays in view at the top and the main actions stay in view at the bottom. What needs the person comes first, and its first field is already open.

**The website** has a centred column of up to 1120px with fluid side margins. The yellow and the barcode run the full width of the window. Below 760px, two-column parts become one column, and the film shows the panel alone because the whole window would be too small to read. A wide table scrolls inside itself, so the page never scrolls sideways.

### Named Rules

**The Receipt Rule.** Group things with space and a 1px line. Lists are ruled rows, like entries on a receipt. Do not put each item in its own box.

## Elevation & Depth

There are no shadows. Everything is flat. The yellow shell, a 1px line or a light tint separates one area from the next. Parts that stay in view while the page scrolls have a solid background and a line at their edge.

## Shapes

Corners are nearly square (3px) on buttons, fields and code, and on messages inside a section. The film and the screenshot on the website have a 1px border and 6px corners. The switch is the one rounded control, with a pill-shaped track and a round thumb.

The main shape is the upright bar. The tab marker is a bar on its side, 4px thick. The app icon is four bars on yellow, one of them red and hanging.

## Components

### Barcode

This is the signature of the product. There is one bar for each field, in the order of the form. The same bar appears beside the field's row, so the two are easy to match.

| State | Shape | Colour | Words |
| --- | --- | --- | --- |
| Filled | Full height | Ink | "filled" |
| Being written | Raised: reaches the top, stops short of the bottom | Muted ink | "being written" |
| Needs you | Hanging: reaches the bottom, starts below the top | Held red | "needs you" |
| Left blank | Short: only the middle | Muted ink | "left blank" |

- **Size:** 5px wide in a 40px strip in the panel. Larger and fluid on the website.
- **How it is drawn:** every bar is full height and clipped with `clip-path`. A change of state is then one smooth movement and nothing around it shifts.
- **Use:** in the panel each bar is a button that goes to its field. The arrow keys, Home and End move between bars. Each bar has the field's name and state for screen readers, and a line of text gives the count.
- **On the website:** the wide barcode is a picture of the form, so it is hidden from screen readers. The four states are explained in words below it.

**The Shape First Rule.** State is a shape first and a colour second. The four states must still be clear in black and white. Never add a state that differs only by colour.

### Buttons

- **Shape:** nearly square corners (3px), a 1px border, words at weight 600. At least 36px high in the panel and 48px on the website.
- **Primary:** solid ink in light, solid yellow in dark. Use it for the one main action.
- **Plain:** the counter's colour with a control-edge border. This is the default.
- **Quiet:** underlined words with no border. Use it for small actions such as "Show on page" and "Copy".
- **Danger:** red border and words, and solid red under the pointer. It confirms something that deletes or replaces saved data. It appears only after the person has asked for that. The question is asked in place, not in a dialog.
- **On the yellow shell:** ink with yellow words, in both themes.
- **Disabled:** a tint with muted words.
- **Focus:** a 2px ring, 2px outside the button. Links and other controls use the same ring.

### Inputs / Fields

- **Order:** label, hint, control, error. The label is always visible.
- **Style:** a 1px control-edge border, 3px corners, at least 38px high. Text areas grow with their text.
- **Hover and focus:** the border turns to ink under the pointer. The focus ring sits against the border.
- **Error:** the border turns red and a red sentence says what is wrong.
- **Checkbox, radio and switch:** checkboxes and radios are the browser's own, in the accent colour. The switch is for a setting that takes effect at once.

### Navigation

- **Panel tabs:** four words in the shell's ink. The chosen tab has a 4px bar under it. Half of that bar shows under the pointer. The arrow keys, Home and End move between tabs.
- **Website links:** words at weight 600. The underline appears under the pointer in the header and is always there in the footer.

### Rows

- **Style:** a 1px line between rows, the name at weight 600, and the value in muted ink.
- **In Apply:** a short answer sits on the same line as its name. A longer one goes below it and stops after three lines. A click opens the row in place, with the answer, where it came from, and what the person can do.

### Notices and problems

- **Notice:** plain text on a light tint, for something to know.
- **Problem:** the same shape on pale red, for something to deal with. Screen readers announce it when it appears.

### Job match

The match is one line of words and a number: "Strong match 81 of 100". The words come first. The line opens to show the reasons. Written answers have no score.

### Motion

Each surface has one moment of motion, and both belong to the barcode. In the panel, bars that are being written change gently in colour, and each bar moves to its new shape when its state changes. On the website, the barcode fills in once when the page opens.

Shared controls use only two durations: `--dur-fast` (120ms) for buttons and arrows, and `--dur-base` (220ms) for bars, tabs and switches. Both use `--ease-out`. Do not write a time in `components.css`. A test checks this.

**The Calm Rule.** When the person asks for less motion, both duration tokens drop to almost nothing. The two barcode animations have their own times, so each is switched off by its own rule. Smooth scrolling is switched off too. Any new animation needs the same care, and must still make sense when it does not move.

## Do's and Don'ts

### Do:

- **Do** put new colours in `packages/ui/src/theme.css` with light and dark values, and add their pairs to the contrast test.
- **Do** check every change in light and dark, and the panel at 360px and 500px wide.
- **Do** show state with the four bar shapes, and say it in words too.
- **Do** put what needs the person first, and keep what is done quiet.
- **Do** separate things with space and 1px lines.
- **Do** use the shared controls from `packages/ui` before making a new one.
- **Do** use the duration tokens, and respect reduced motion.

### Don't:

- **Don't** use red for decoration, emphasis or marketing.
- **Don't** let colour alone carry a meaning.
- **Don't** add a second typeface.
- **Don't** add cards or shadows.
- **Don't** add stamps, envelopes, postmarks or other emblems. The colours, lines and barcode already say "post".
- **Don't** use score rings, sparkles or chat bubbles. This is a counter with receipts, not a chat or a game.
- **Don't** add a second moment of motion to a surface.
