# Spec 0034: styles written in script, values behind tokens

Status: accepted 15 November 2026. Each requirement has an ID; the test that
proves it carries the same ID in its name
(`skills/measured-typography/scripts/test/css-in-js.test.js`).

## Why

A review of the linter on 15 November found four inputs it approved without
reading, each reproduced before this spec was written:

- `lint-css.js styles.css.ts`, a vanilla-extract file with `fontSize: '6vw'`,
  printed "No typography findings in 0 file(s). Verdict: Approve" and exited 0.
- A styled-components template with `font-size: 5vw`, `line-height: 20px` and
  `text-align: justify` produced no finding and no Not verified line. The same
  declarations in a `.css` file give one HIGH and two MEDIUM findings.
- `line-height: var(--lh)` with `--lh: 20px`, and `font-size: var(--body)` with
  `--body: 14px`, passed, while the direct values raise MT-LH-LENGTH and
  MT-FONT-PX. Design systems put nearly every value behind a token.
- Tailwind `leading-[14px]` passed.

The skill's promise ("never approve what was not computed") forbids the first
outright, and the other three are the same fault at a smaller scale.

## Requirements

- **CJ1** A run that read no source ends with the verdict `Nothing checked`,
  never `Approve`, and the command exits 2. A file named on the command line
  whose type the linter does not read is listed under Not verified by name.
- **CJ2** Directories are also searched for `.js`, `.ts`, `.mjs`, `.cjs`,
  `.mts` and `.cts` files (declaration files and minified bundles left out),
  and CSS inside tagged templates is linted with the file's own line numbers:
  `styled.h1`, `styled(Component)`, a chained `.attrs()` or `.withConfig()`,
  `css` and `createGlobalStyle`. The element or component of a styled template
  stands in for the selector, so the heading and reading-text heuristics
  apply.
- **CJ3** An interpolation in a template (`${...}`) is not evaluated. The
  declarations around it are still linted, and the file is listed once under
  Not verified as holding interpolated values.
- **CJ4** Style objects are read in every script file: `fontSize`,
  `lineHeight`, `textAlign`, `letterSpacing`, `textTransform`, `hyphens`,
  `fontKerning`, `fontFeatureSettings`, `fontVariant`, `fontVariantCaps`,
  `fontSynthesis` and the physical margin, padding and border sides, when the
  value is a string or number literal. Keys of one object literal form one
  rule, named after the constant or property that holds it, so `textAlign:
  'justify'` beside `hyphens: 'auto'` passes as it does in CSS. A bare number
  is read as React reads it: pixels for `fontSize` and `letterSpacing`, a
  multiplier for `lineHeight`. A value that is not a literal is not reported.
- **CJ5** A declaration whose value is `var(--name)` is checked with the value
  of `--name`, when the linted files give it exactly one value. The finding
  sits at the declaration that uses the token and names the token and its
  value. A fluid size token is still reported once, at its definition. A token
  with several values in the linted files (themes, breakpoints) is not
  resolved, and the report says how many declarations were left that way.
- **CJ6** Tailwind arbitrary values are read where the named utilities
  already are: `leading-[14px]` (or `em`, `rem`, `%`) outside headings raises
  MT-LH-LENGTH, and `text-[14px]` on a reading element raises MT-FONT-PX.

Not in this spec: object styles whose values are computed, theme objects read
through a function (`${({ theme }) => theme.size}`), Tailwind theme files
(`fontSize: { hero: '5vw' }` in `tailwind.config.js`), and Sass variables and
maps.
