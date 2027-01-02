# Spec 0051: what a fresh reader found

Status: accepted 2 January 2027. Each requirement has an ID; the test that
proves it carries the same ID in its name
(`skills/measured-typography/scripts/test/fresh-review.test.js` and, for FR16,
`tools/test/cli.test.js`).

## Why

The changes of specs 0045 to 0049 were merged without a review. A reader who
had written none of them went through the combined change, and each of these
points was reproduced before it was fixed.

## Requirements

- **FR1** `--diff` sees the added lines of a file that git takes for binary or is
  told not to diff, and of a diff of any length. It approved them unread.
- **FR2** On a page with `scroll-behavior: smooth` the audit scrolls at once, so
  that text is measured where it is.
- **FR3** The linter reads the tags a browser sees: not those in comments or
  scripts. A `lang` that a template fills in goes under Not verified.
- **FR4** In a stylesheet `"\\"` is a whole string, and a string left open
  ends with its line, which a backslash before the line end prevents. What followed either was not read.
- **FR5** Variables that multiply, long lists of declarations, selectors, nested
  class calls and attributes are read in under three seconds each.
- **FR6** A viewport length beside a size token that is reported already is
  judged by itself.
- **FR7** An element that fails at 375px or in the dark scheme is reported when
  another with the same path fails at 1280px. The same colours on the same path
  stay one finding. An element is known by its name, its first words, what it is
  in and its turn.
- **FR8** A `--click` that leads to an error page ends the audit.
- **FR9** A disabled fieldset frees its legend and its controls from the contrast
  check, as WCAG 1.4.3 does for inactive components, and not the running text in
  it.
- **FR10** Lines and strokes in a drawing are grounds for its text.
- **FR11** A fixed box inside an element with a transform, a filter or containment
  scrolls with the page and is looked up where it is.
- **FR12** A mark inside reading text (`.content .icon`), a token for a place or a
  measure (`--title-top`) and a telephone number (`Call 555-1234`) are no
  findings. What `:has()` and `:not()` hold does not say what is styled, and the
  words of a quoted attribute stay together. An attribute names a mark only when it
  is `class`, `id`, `role`, `data-slot`, `data-part` or `data-component`. Each
  alternative of `:is()` and `:where()` is judged with the selector around it.
- **FR13** A table column, a `::before` or `::after` behind the words and an inset
  shadow that fills its box are grounds. A layer with a `z-index` below 0 is not
  one when an element in the same stacking context paints over it. Where that ground is translucent, the mixture is judged by its
  pixels.
- **FR14** A page whose script never stops, from the start, after a `--click` or
  at any later time, ends the audit or the command with one line and exit code 2
  once it has not answered for two minutes, and every page is closed.
- **FR15** `--lite` reads a stylesheet whose address has no quotes, skips one in a
  comment and passes on what the linter could not check.
- **FR16** The command refuses a report in a folder that is not there before it
  reads the page.
- **FR17** The linter reads a class call inside a `${...}` part of another
  or of a class attribute and judges it with the classes around it. In
  `card--${clsx("text-left")}` the call gives the end of a longer name, so a
  class that may join the text beside the part, or what is added to the call
  inside it, is left out. Comments are not read.
  A finding is on the line of its class, found by its place and not by its text.
  One that also depends on the other classes, such as `mr-4` without `ml-4`, is
  kept by `--diff` when any line of the list changed.

VP2 of spec 0045 also covers the fixes and measurements in the report: no
script is named, and an address has no query, sign-in details or folders.

## Left out

- An inset shadow with an offset or several layers is not a ground.
- Text over a stroke that is dashed or open is judged as if the whole box of the
  shape could be painted, and then by its pixels (spec 0042).
