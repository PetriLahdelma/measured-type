# Spec 0042: form fields, text over pictures and note markers

Status: accepted 1 January 2027. Each requirement has an ID; the test that
proves it carries the same ID in its name
(`skills/measured-typography/scripts/test/fields-pictures-notes.test.js`).

## Why

A review of what the audit misses put a small form through version 1.11.0. A
placeholder in `#ddd` and a typed value in `#ccc`, both on white, got no
contrast finding and were not listed under Not verified: the verdict was
Approve. The audit found text by looking for text nodes, and what an `input`
or a `select` shows is not one. That is a silent pass, which the project's own
rule forbids.

Two more gaps came out of the same review. Text over a background image was
always listed as not verified, and the study of 100 pages (spec 0028) met it on
45 of them. An `img` placed behind text was worse: the audit read the colour
under the picture and judged the text against that. And nothing looked at note
markers, though one default `sup` opened its line from 24px to 27.4px on the
test page.

## Requirements

### Form fields

- **FF1** The text a field shows is checked for contrast like any other text:
  a typed value, the chosen option of a `select`, the label of an
  `input type=submit` (the browser's own where it has no value) and a
  placeholder in its own colour and opacity (WCAG
  1.4.3 covers placeholder text).
- **FF2** A field that shows no text is left alone: no value and a blank or
  transparent placeholder, a checkbox, a hidden field. Disabled fields stay
  exempt from every check here. The browser's default field and placeholder colours on white are not
  reported.
- **FF3** MT-FIELD-SIZE (LOW): a text field or `select` under 16px at 375px,
  because Safari on iPhone zooms the page in when such a field takes focus. A
  field that only a phone rule raises to 16px passes. Buttons and checkboxes
  are not fields to type in.
- **FF4** MT-FIELD-FONT (LOW): a control still in the browser's own typeface
  while the text around it is in another. A face the author chose, such as
  monospace for a code, is not reported, even where it matches the browser's.
- **FF5** What a field holds is never printed, since it can be a password or a
  name. A finding says "the typed value" or "the chosen option".

### Text over pictures

- **PC1** Text over a picture is measured from the page as drawn. Four
  pictures are taken of the window: the text in black, in white and twice
  without it. The first two give the pixels the letters cover, the others the
  ground. A word is judged by the median contrast of the ground within 2px of
  its letters, so one bright pixel in a photograph does not fail it. Any word
  under the WCAG ratio is MT-CONTRAST HIGH, with the worst word, its ratio and
  how many words fail. The median and the 2px are house choices.
- **PC2** Text that passes over its picture is a pass, not an entry under Not
  verified. A text shadow counts as ground, as the reader sees it.
- **PC3** Words are judged one by one: a word over the dark half of a picture
  does not hide or excuse one over the pale half.
- **PC4** The fix names the weakest black or white layer, in steps of 5%, with
  which every measured word passes, those that passed before included.
- **PC5** An `img`, `video`, `canvas` or `svg` painted behind the text is a
  picture, like a `background-image`. It is looked for behind every word of
  the element, not only the first.
- **PC6** A picture that moves, letters filled with a picture
  (`background-clip: text`), words the audit cannot bring whole into the window
  and text past the twelfth window of pictures are listed under Not verified.
- **PC7** The pictures are measured at 1280 and 375px, because a crop changes
  with the width, and in the dark scheme, which can change a picture and leave
  the text colour alone.
- **PC8** A field over a picture is measured as one word.
- **PC9** Opacity on the text alone is counted. Opacity that fades the text
  and its picture together is listed under Not verified.

### Note markers

- **NM1** MT-NOTE-LEADING (LOW): a block of running text that gets at least
  1px shorter when its `sup` and `sub` are given no line height of their own.
  The finding says how many pixels they add.

Spec 0029 U7 changes with PC1: text over a gradient layer used to be not
verified and is now measured.

Not in this spec: whether iPhone still zooms at exactly which size (the 16px
comes from published reports, not from a test on a phone), pictures in Safari
and Firefox, and the size and measure of the notes themselves, which
`rules.md` covers as advice.
