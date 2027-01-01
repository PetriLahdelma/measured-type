# Tuning a design system

Use this file when the request is about type in a design system, a component
library or shared tokens, or when several pages share one problem. The aim is
that the next page gets good type without anyone asking for it. The choices
themselves are those of `fine-tune.md`; this file covers where to make them
and how to check what inherits them.

## Contents

- 1 to 4: find the source, choose the pages, tune, compare
- The report: what changed, who gets it and what still bypasses the system

## 1. Find where type is decided

Before editing, write down for each role (body, headings, captions, labels,
tables) which file sets its size, leading, width and space.

- **Find the canonical file.** Token JSON, CSS variables and a utility theme
  often hold the same values, and some of them are generated. Read the build
  script or the project's own notes, edit the file the others come from and
  rebuild them the project's way.
- **Check that pages use it.** Search for the imports. A prose component that
  no page uses fixes nothing, however well it is set.
- **Look for a second ladder.** Search pages and components for sizes that do
  not come from the tokens, such as `text-3xl` or a `font-size` in a page
  stylesheet. They will not follow a token edit.
- **Read the recorded decisions.** A comment, an ADR or a changelog may say why
  a value is what it is. Keep what was decided on purpose and work inside it.

## 2. Choose the pages that will judge it

Take the component's own demo page, if there is one, and three or more real
pages: one that shows the problem, one that is fine today and one that uses the
component in another way (centred, in a card, in a table cell). Record each in
a folder of its own, so that one does not replace another:

```bash
node scripts/before-after.js before <page> --out .measured-type/<name>
```

The script draws 1280 and 375px only. Take a screenshot of each page at 768px
as well, before the first edit, or step 4 has nothing to compare there.

## 3. Tune from tokens to components

Work down the table. Each layer sets only what belongs to it, and a change goes
in the highest layer where it is right for everything below.

| Layer | What it decides | What to keep out of it |
|---|---|---|
| Tokens | the sizes, the line height of each size, spacing in body lines, one reading width in `em` | exceptions for one page |
| Prose container | the measure, paragraph marking, space between blocks, hyphenation, `text-wrap: pretty` | anything that reaches tables, media or controls inside it |
| General text component | size, leading and colour | the measure, indents and text figures: it also sets labels, captions and cells |
| Headings | size and weight by role, more space above than below, `text-wrap: balance` | a size chosen by heading level alone, where the system keeps them apart |
| Tables | lining tabular figures in number columns, their alignment, header style, units (`product-ui.md`) | rules for prose |

- **A width cap does not belong on a general text component.** Under
  `text-align: center`, a capped block stays at the start of its parent and
  the text moves off centre. Put the cap on the prose container. If pages set
  long text without one, that is the finding: give them the container.
- **Change a size and its line height together.** Where both are fluid
  tokens, refit both over the widths the system already uses:
  `node scripts/type-scale.js --fit 2rem:3.5rem --viewports 375:1280`. Run
  it again with the two ends of the line height and use that result as the
  `line-height` token, in the same form. The ends stay the same, so judge the
  new form at 768px before keeping it.
- **Change one layer at a time** and compare before the next, so that a page
  that got worse points to its cause.

## 4. Compare every page

Run `before-after.js after` with the same `--out` and `page-audit.js` on every
page from step 2, not only the one with the problem.

- Look at 768px too. A fluid size can match at 375 and 1280px and still be
  larger between them, where a heading gains a line.
- Look for what moved without being meant to: centred text, cards of equal
  height, table columns, buttons.
- If a page is worse, move the change to a narrower layer or take it back. Do
  not patch the page to fit the new default.

## The report

1. What new pages now get without asking, in one or two sentences.
2. A table of the changes: the source file, the token or component, before,
   after and why.
3. The pages compared and what changed on each, including what got worse.
4. What still bypasses the system, with `file:line`. List these overrides and
   do not rewrite them unless asked: some are deliberate.
5. What the owner has to do: rebuild generated tokens, refresh visual
   snapshots, note the change for the people who install the package.

Say how many pages use what you changed and how many you looked at.
