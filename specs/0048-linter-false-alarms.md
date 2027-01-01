# Spec 0048: false alarms and misses of the linter

Status: accepted 2 January 2027. Each requirement has an ID; the test that
proves it carries the same ID in its name
(`skills/measured-typography/scripts/test/lint-alarms.test.js`).

## Why

The linter was run on the stylesheets of 34 npm packages and on 49 pages of
documentation, and every kind of finding was read by hand. One finding blocked
a correct file. Several others were wrong in the same way each time. Two faults
were never found at all. A reader of the project also pointed at the most
common stand-in for a dash, a single hyphen with a space on each side.

## Requirements

- **LA1** A custom property is a text size by the words of its name, read whole.
  `--hero-height` and `--viewport-context` are not. A name that fits both text
  and boxes, such as `--step-4`, counts unless the linted files use it for boxes
  only. Anything a font size is set from is checked where it is used. Names keep
  their capitals.
- **LA2** A selector is reading text by whole words, so `.copyright`,
  `.postcode` and `.docked` are not, and neither is a control such as
  `.copy-button`. The line height of a `sup` or `sub` is not reading leading.
- **LA3** The size and line height of the `font` shorthand are checked like the
  longhands, through tokens too.
- **LA4** An icon font without `font-display`, or with `block`, is right: its
  fallback is a stray letter.
- **LA5** `MT-RANGE` reads a decimal as one number, and leaves out standards,
  telephone numbers and months (`ISO-8859-1`, `1003.1-1990`, `2019-05`).
  `MT-PUNCT` leaves out `680x0` and `80x86`.
- **LA6** `MT-PUNCT` reports a hyphen with a space on each side between words
  of a sentence. List bullets, titles (`Name - Site`), subtraction, code and
  command flags stay clean. Dashes themselves are never reported.

## Measured

On the same files, 68 wrong findings of the kinds above are gone, one of them
HIGH. New are 13 spaced hyphens, all dashes, and two fixed line heights in the
`font` shorthand.
