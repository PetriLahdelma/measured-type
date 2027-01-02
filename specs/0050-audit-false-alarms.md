# Spec 0050: false alarms of the page audit

Status: accepted 2 January 2027. Each requirement has an ID; the test that
proves it carries the same ID in its name
(`skills/measured-typography/scripts/test/audit-alarms.test.js`).

## Why

The audit was run on 49 pages of documentation and a set of live sites, and the
findings of each rule were read beside the page. These were wrong, or named
something the reader could not act on.

## Requirements

- **PA1** Words that `text-indent` pushes out of a box that hides them are
  hidden on purpose: an icon with its name inside it. They were HIGH under
  `MT-TEXT-SPACING`.
- **PA2** `MT-HEADING-RUNT` counts words whose boxes overlap by half their
  height as one line, and a ¶ link is not a word.
- **PA3** `MT-HEADING-SPACE` passes over empty elements and elements beside the
  heading, and leaves out a heading right under another.
- **PA4** `MT-ICON-ALIGN` needs the icon and its label on one line.
- **PA5** An icon font may use `font-display: block` in the rendered audit too
  (LA4 in spec 0048).
- **PA6** A typeface that comes with an operating system, is not declared by the
  page and is missing on this machine goes under Not verified, with the face it
  was measured in. `MT-CONFUSABLE` and `MT-BOLD-SYNTH` do not judge the stand-in.
  Any other missing typeface is still `MT-FONT-FALLBACK`, and so is a web font
  whose file failed where the machine has a typeface of the same name. When the
  sample that settles whether a typeface is there cannot be drawn, Not verified
  says that instead.
- **PA7** Running text is what a block says itself, 100 characters or more
  without the lists, tables and code inside it. Navigation and entries that are
  only a link are not running text.
- **PA9** Justified text in Arabic script needs no hyphens.
- **PA10** A word with an underscore between capitals is an identifier.
- **PA11** When every box fits and the page still scrolls sideways, `MT-REFLOW`
  names the element whose text runs out.
- **PA12** `MT-BOLD-SYNTH` and `MT-ITALIC-SYNTH` name the face that drew the text,
  a web font by the name the stylesheet gives it.
- **PA13** The report writes its own ranges with an en dash, and one value as
  one value.
- **PA14** The browser starts in Chromium’s sandbox, which Playwright leaves
  off. Where the system refuses, as for the root account, it starts as before.

Found while the reviews of pull requests 24 to 29 were checked again:

- **RV1** `page-audit.js --baseline --help` takes `--help` as the name of a
  custom property and checks the page. Anywhere else it prints the usage.
- **RV2** The linter reads a page with a Turkish dotted capital (İ) at the right
  places.
- **RV3** In a `font` shorthand the slant of `oblique 10deg` is not the size.
- **RV4** The prose check names “catalogued” and “cataloguing” correctly.
