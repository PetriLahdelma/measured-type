# Spec 0039: a fine-tune pass and a before and after of the reader's own page

Status: accepted 26 December 2026. Each requirement has an ID; the test that
proves it carries the same ID in its name
(`skills/measured-typography/scripts/test/fine-tune.test.js`).

## Why

The README opens with fine-tuning and its first prompt asks for it, but
SKILL.md has workflows for setting text, building a scale and auditing, and
none for a page that is already decent. An audit is the wrong route for that
page: `page-audit.js` approves `examples/recipe/before.html` and its report
says nothing about the headline's size and weight, the label, the italic or
the figures in the text, which are most of what separates it from
`after.html`.

The README's promise, "keep the typeface and the words", is also unchecked,
and the picture that explains the skill best, one page before and after, can
only be drawn for this repository's own examples.

Two other design skills informed the shape, as ideas and not as code:
Impeccable (Apache 2.0) keeps a typesetting pass and a polish pass apart from
its audit, and Hallmark (MIT) records a page before a redesign and compares it
afterwards.

## Requirements

- **FT1** SKILL.md has a workflow "Fine-tuning a page that already works",
  before the other workflows. It keeps the typeface, the words and the
  colours, runs `before-after.js` at both ends and points to
  `references/fine-tune.md`. SKILL.md stays inside its word budget (B1) and
  its description does not change.
- **FT2** `references/fine-tune.md` gives the passes in order (line length
  and leading, scale and weight, space, figures, punctuation and hard spaces,
  the font's own forms, line breaks), says when to leave something alone and
  what the closing report holds. It gives no verdict and no severities.
- **BA1** `before-after.js before <page>` writes the page's words, its
  typefaces and full-page pictures at 1280 and 375px to a folder,
  `.measured-type` unless `--out` names another, with a `.gitignore` that
  keeps the folder out of commits. The folder is the script's own: one that
  holds other files is refused and left as it was.
- **BA2** A second `before` refuses to replace a record, because the page may
  have changed since; `--replace` allows it. A record is moved into
  place whole, so an interrupted run leaves the earlier one. `after` without a
  record exits 2.
- **BA3** `after <page>` compares the words at both widths. Changes of typography alone are
  kept words: quotes, dashes, spaces, soft hyphens, an ellipsis, `x` for `×`,
  `1/2` for `½`, `(c)` for `©`, raised digits and a number set apart from its
  unit.
- **BA4** A word added, dropped or replaced is reported with the words before
  it, and the exit code is 1. So are a changed digit, a lost minus sign, a lost
  decimal point and a lost apostrophe. Words that only changed case are listed
  and do not fail.
- **BA5** Text the page hides is compared too. Text in frames, in shadow
  roots (open or closed) or drawn by the stylesheet is named under Not verified when the page
  has any. A page with no text is an error, not a match.
- **BA6** `after` names the typefaces if the first families in use changed.
- **BA7** `after` writes `before-after.html`, both pictures side by side at
  each width, and `before-after.png`, the desktop pair. `--selector` crops the
  pictures to one element; `after` reuses the selector of the record. A
  picture cut at 4000px says so. The sheet passes the skill's own audit with
  nothing above LOW.
- **BA8** Usage errors, a missing file, an error response, a selector that
  matches nothing and a missing browser exit 2 with one line that says what to
  do.
