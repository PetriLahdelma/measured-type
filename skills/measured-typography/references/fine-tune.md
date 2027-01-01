# Fine-tuning a page that already works

Use this file when the page is decent and the request is to make it better:
“fine-tune”, “polish”, “make this nicer to read”. Nothing here is a fault
list. An audit can approve a page that still looks unfinished; this pass
covers the choices an audit does not judge.

## Contents

- What stays: typeface, words, colours, layout
- The passes: seven, in the order that saves rework
- When to leave it alone: a change needs a reason the reader would feel
- When the request is to nitpick: a list of small things, nothing edited
- The report: what changed and why, with the picture

## What stays

Keep these unless the request says otherwise:

- **The typeface.** Use more of it (its weights, italics, figures, small caps
  and optical sizes) before suggesting another.
- **The words.** Punctuation, spaces and fractions are typesetting. Spelling,
  wording and order belong to the author. Mention a typo; do not fix it in
  silence.
- **The colours and the layout.** Contrast that fails WCAG is worth one line
  in the report with the fix, so the owner can decide.
- **The project’s own system.** Change the token or the shared rule where the
  size, leading or space comes from, not one page’s copy of it. If other pages
  use it, say so before changing it and follow `design-system.md`.

Record the page before the first edit:

```bash
node scripts/before-after.js before page.html --selector article
```

Give it the file or the dev server’s address. `--selector` crops the pictures
to the part being tuned; the words are compared over the whole page. If edits
have already been made, record the earlier version from git instead.

Then look at the two pictures it wrote. Name the role of each piece of text
(title, label, body, caption, data) and what already works, because that is
what the pass must not disturb.

## The passes

Work in this order: each pass sets something the next one depends on. For
each, look first, then change only what gains from it.

### 1. Line length and leading

Measure the characters per line with `measure-line.js` and set the leading for
that length, at or above the floor it prints: a longer line needs more, a
shorter one less (`rules.md` §2.1.2 and §2.2.1). The
body line this gives is the unit for all the space that follows.

### 2. Scale and weight

Look at the title against the body. Large type needs less weight and tighter
leading than small type, so a bold title often gains from one weight less and
one step more size. Give each role one size and make neighbouring steps clear
(`rules.md` §3.1.1, `taste.md` “Hierarchy” and “Display text”). A changed
display size must still grow under zoom: `type-scale.js` checks it.

### 3. Space

Put more space above a heading than below it, so that it belongs to its text,
and take every gap from the body line (`rules.md` §2.2.2). Mark paragraphs one
way, by an indent or by space (`rules.md` §2.3).

### 4. Figures

Text figures in sentences, lining figures beside capitals and tabular lining
figures aligned at the end in columns, with units in a column of their own
where they vary (`rules.md` §3.2.1, `product-ui.md`).

### 5. Punctuation and hard spaces

Quotes for the language, en dashes in ranges, ×, −, real fractions and a hard
space between a number and its unit (`rules.md` §2.4.6,
`logical-and-language.md`). Leave code, form values and data that a script
reads alone.

### 6. The font’s own forms

Run `font-features.py` on the files the page serves. Small caps for a label or
an acronym, the true italic for a second voice, optical sizes: use what the
file has and only where it separates one role from another. Turn synthesis off
so nothing is faked (`rules.md` §2.1.9 and §3.2.2).

### 7. Line breaks

Do this last, since every pass before it moves the lines. Balance headings,
set `text-wrap: pretty` on paragraphs and read the breaks at 1280 and 375px. A
hard space fixes a break between words that belong together; a forced break
that suits one width spoils another (`rules.md` §2.4.8).

## When to leave it alone

- You cannot say what the reader gains in a few words.
- The choice is deliberate and consistent, even if you would choose otherwise.
- The gain needs a new typeface, new wording or a new layout. Suggest it after
  the report, once.

A few changes that the reader feels are a finished pass. A page where everything
moved has been redesigned, not tuned.

## When the request is to nitpick

“Nitpick this page”, “be picky” or “what would a typographer notice?” asks for
a list, not an edit. Change nothing until the owner picks.

1. Run `page-audit.js` and keep its LOW findings: here they are the point.
   Anything more serious comes first, in a line each.
2. Read the page once per pass, in the order above, at 1280 and 375px. Look for
   what no tool reports: a heading that breaks badly, two sizes that do one
   job, a dash set one way here and another way there, a small cap that is only
   a smaller capital.
3. Answer with one table: where it is (quote the words), what is there, what it
   would be and why a reader gains. One row per habit, with a count, not one
   per occurrence.
4. Mark each row as standard, measured, convention or preference (`taste.md`)
   and leave out what you cannot give a reason for.
5. Close with the three that would show most and offer to make them.

Be exact about the page and light about it. A page with a long list can still be
a good page; say so when it is. Spelling and wording get at most one line, since
they belong to the author.

## The report

Once the edits are done:

```bash
node scripts/before-after.js after page.html
node scripts/page-audit.js page.html
```

The first compares the words and draws the pair. If it lists a word that is
gone or new, restore it. If it had to change, say why. Look at the pictures
yourself: if a change does not show as an improvement, take it back. The second
confirms that the pass did not cost contrast, reflow or zoom.

Then report, briefly:

1. One sentence on what the page feels like now.
2. A table of the changes: what, before, after and why, with the measured
   value where there is one.
3. The line about the words, as the script printed it. Say where the picture
   is.
4. What you left alone on purpose and anything for the owner to decide.

Lead with the page, not with rule numbers or findings. Without a browser, say
that the words and the pictures were not checked.
