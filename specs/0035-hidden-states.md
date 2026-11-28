# Spec 0035: text the page hides at load

Status: accepted 28 November 2026. Each requirement has an ID; the test that
proves it carries the same ID in its name
(`skills/measured-typography/scripts/test/hidden-states.test.js`).

## Why

`page-audit.js` audits the page as it loads. A review on 15 November put a
probe page through it with 9px text at 1.9:1 in four places the reader opens
later: a tab panel with `hidden`, a closed `<dialog>`, a closed `<details>`
and a popover. The verdict named none of them and Not verified said nothing
about them. Product pages keep much of their text in such states, and the
audit had no way to open them or to load a signed-in page.

The same probe showed a second fault. Chromium gives the content of a closed
`<details>` and of `hidden="until-found"` a layout box, so the audit's
visibility test (client rects, `display`, `visibility`) counted that text as
shown: contrast was checked on text the reader could not see, while its size
and spacing were not.

## Requirements

- **HS1** Text is on screen only when `checkVisibility()` says it is
  rendered, so the content of a closed `<details>` and of `hidden="until-found"`
  is hidden, as the reader finds it.
- **HS2** Text the loaded page does not render (in a closed `<details>`, a
  closed `<dialog>`, a popover that is not showing, under a `hidden` attribute
  or under `display: none` from the stylesheet) is counted at 1280px and listed
  under Not verified by kind, with how to open it. Text hidden only from sight
  (a screen-reader-only class), form options and the document head are not
  counted.
- **HS3** `--open` opens the native states before every check, in every page
  the audit loads: every `<details>`, every `<dialog>` (non-modal, so they do
  not block each other), every popover (as a manual popover, so opening one
  does not close another) and `hidden="until-found"`. A plain `hidden`
  attribute is left alone: the page decides when that is shown, and `--click`
  asks it to.
- **HS4** `--click <selector>`, given once or more, clicks every element that
  matches each selector, in the order given, before every check in every page
  the audit loads, and waits for the requests the clicks start. A selector that
  matches nothing at 1280px is an error (exit 2) that names it, because a gate
  must not pass on a state it never reached; at other widths the miss is listed
  under Not verified. A string that is not a selector is an error.
- **HS5** `--storage-state <file>` loads a Playwright storage state (cookies
  and local storage, as `npx playwright codegen --save-storage` writes it) into
  every page, so a signed-in page can be audited. A file that is missing or not
  JSON is an error that names it.

Not in this spec: hover and focus states, measure at windows wider than
1280px, and states a page reaches only through typing or scrolling.
