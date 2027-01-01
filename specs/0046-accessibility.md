# Spec 0046: the audit checks the accessibility it claims

Status: accepted 2 January 2027. Each requirement has an ID; the test that
proves it carries the same ID in its name
(`skills/measured-typography/scripts/test/accessibility.test.js`).

## Why

The owner asked for every accessibility check and improvement. Eleven small
pages, each with one known fault or one known exemption, were put through the
audit on 1 January 2027. It approved a page that blocks zoom, text that is pale
only on a phone, pale labels in a chart and links that vanish in the dark
scheme. It blocked a white label on a dark drawing, because it read `color`
where a drawing uses `fill`, and the label of a disabled field, which WCAG
exempts. A tool that says “never approve what was not computed” cannot do that.

## Requirements

- **AX1** `user-scalable=no` or `0`, or a `maximum-scale` under 2, in the
  viewport meta in force is `MT-VIEWPORT-ZOOM` HIGH in the rendered page too.
  Attributes may come in any order and without quotes. 2 passes, as in the
  [ACT rule](https://www.w3.org/WAI/standards-guidelines/act/rules/b4f0c3).
- **AX2** Text contrast is measured at 375px as well as at 1280px. What fails
  at both is reported once.
- **AX3** `MT-LINK-COLOUR` is judged in the dark scheme when that scheme
  changes a colour.
- **AX4** Text in an SVG is judged by its `fill`, against the shape it sits on
  and at the size it is drawn. HTML text is judged by `-webkit-text-fill-color`,
  which is its `color` unless set. Gradients, patterns and outlines are listed
  under Not verified.
- **AX5** The label of a disabled control is exempt from `MT-CONTRAST` (WCAG
  1.4.3, “inactive user interface component”).
- **AX6** Text a stylesheet draws, and text in its hovered, focused and pressed
  states, is listed under Not verified.
- **AX7** `<html>` with no `lang`, or with one that is not a language tag, is
  HIGH: it fails WCAG 3.1.1 ([ACT
  rule](https://www.w3.org/WAI/standards-guidelines/act/rules/html-page-lang-valid-bf051a/)),
  and HIGH is what `audit.md` calls a failed standard. This replaces MEDIUM in
  spec 0022, L1 and L2. Passages stay MEDIUM.
- **AX8** `audit.md` has a table of the WCAG criteria covered and names what is
  not. The references give a scrolling table that works from the keyboard, the
  24px target, quiet ornaments, real underlines and lists that stay lists.
- **AX9** A bar, slash, dot or small chevron that stands alone between links is
  decoration and exempt from `MT-CONTRAST` (WCAG 1.4.3, “pure decoration”).
  Found on Django’s documentation, where a pale `|` was HIGH. In a link, a
  button or a table cell the same sign is still judged.

## Left out

- An exemption for Arabic in the 1.4.12 check. Chromium already leaves joined
  letters unspaced: a word measured 43.05px with and without 0.12em.
- A check for scrolling boxes the keyboard cannot reach. Chromium makes them
  focusable itself, so a Chromium audit cannot see the fault in Safari.
- The dark scheme at 375px and text spacing at phone widths. Each costs another
  page load; `audit.md` says which widths are measured.
