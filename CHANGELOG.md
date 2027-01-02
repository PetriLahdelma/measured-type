# Changelog

Notable changes to Measured Type. Each release has full notes on the
[releases page](https://github.com/PetriLahdelma/measured-type/releases), and
each change has a spec in [`specs/`](specs/).

## Unreleased

### Fixed

- The `measured-type` command refuses an empty `--out=` before it reads the page
  (spec 0052). It used to check the whole page first and then fail.

## 1.12.0 (2 January 2027)

A report in plain words for people without an agent, a nitpick mode, finer
checks of contrast and punctuation, and audits that take half the time. A page
with no `lang` now gets the verdict Block, and a page that passed in 1.11.0 can
have new findings.

### Added

- `SKILL.md` has a workflow for tuning a design system (spec 0040).
  `references/design-system.md` covers finding the file that decides the type,
  which layer each decision belongs in and comparing the pages that inherit a
  change.
- The audit measures text over pictures word by word, at 1280 and 375px and in
  the dark scheme, and checks the contrast of what a form field shows (spec
  0042). A page that passed in 1.11.0 can have new `MT-CONTRAST` findings.
- `MT-FIELD-SIZE`, `MT-FIELD-FONT` and `MT-NOTE-LEADING`, all LOW (spec 0042):
  small fields on a phone, controls left in the browser’s own typeface and
  note markers that push lines apart.
- A command for people without an agent (spec 0043):
  `npx github:PetriLahdelma/measured-type <address or file>` writes a report in
  plain words. `docs/by-hand.md` gives the seven fine-tune passes to a person.
- “Nitpick this page” gets a list of small things and no edits:
  `references/fine-tune.md` says how (spec 0044).
- `MT-QUOTES` reports an opening quote where an apostrophe belongs, as in
  `‘90s` and `‘til`. `MT-PUNCT` reports `º` or `˚` typed for the degree sign
  (spec 0044).
- `MT-PUNCT` reports a hyphen with a space on each side used as a dash, as in
  “It was late - very late - when he came” (spec 0048).
- The linter reads the size and line height in the `font` shorthand (spec
  0048). A stylesheet that passed before can have new findings.
- `npm run prose` finds straight quotes and American spellings in the live
  documents of this repository (spec 0044).
- The rendered audit reports a page that blocks zoom (`MT-VIEWPORT-ZOOM`). Only
  the linter did, so `page-audit.js` and the command approved such a page (spec
  0046).
- Contrast is also measured at 375px, in drawings (SVG) and by
  `-webkit-text-fill-color`; links told apart by colour are also judged in the
  dark scheme (spec 0046). A page that passed before can have new findings.
- `audit.md` lists the WCAG criteria the audit covers and those it does not.
  The references say how to make a scrolling table work from the keyboard, how
  to keep ornaments quiet in a screen reader and why an underline should be a
  real one (spec 0046).

### Changed

- An audit takes half the time or less, with the same findings (spec 0047). On
  four cores the tuned recipe went from 4.7 to 2.1 seconds, rubygems.org from
  15.6 to 5.7 and a page of 26,000 elements from 82 to 40.
- **A page with no `lang`, or one that is no language tag, is HIGH instead of
  MEDIUM** (`MT-LANG`), because it fails WCAG 3.1.1. The verdict for such a page
  is now Block and the exit code 1 (spec 0046).
- The label of a disabled control no longer needs contrast, as WCAG 1.4.3 says,
  and neither does a bar or slash that only keeps links apart (spec 0046).
- Hovered, focused and pressed states, and words drawn by `::before` and
  `::after`, are listed under Not verified (spec 0046).
- The report of the `measured-type` command follows the reader’s light or dark
  scheme. It names the page and the day, counts each group at the top, sets
  each measurement and its fix apart and shows a swatch beside every colour.
  It no longer points to scripts or shows the folders a file is in (spec 0045).
- The before and after sheet has a dark scheme, lists the changed words and
  stacks the desktop pair on a phone (spec 0045).
- The README images are redrawn: Before and After are named on both recipe
  images, no page is cut through a line of text, and phones get drawings of
  their own (spec 0045).
- The headlines of both tuned example pages step down on a phone, so they keep
  their two lines (spec 0045).
- The live documents use curly quotes and British spelling. The heading
  `Rule catalog` in `audit.md` is now “Rule catalogue” (spec 0044).
- `taste.md` says when lighter type on dark goes too far, so it no longer
  disagrees with `screen-and-ui.md` (spec 0044).
- To stay inside its word limit, `SKILL.md` no longer describes the two fluid
  forms that `type-scale.js --fit` prints. `rules.md` §3.1.1 still does.

### Fixed

- White text on a dark table row is no longer reported as white on white, which
  blocked the page (spec 0047).
- A page that waits for a file that never arrives is checked after 15 seconds
  instead of ending the audit, and `--patience` changes the wait. A page that
  sends the reader on by script is followed (spec 0047).
- `MT-PUNCT` reports inches on their own, such as `27"`, in the source lint and
  the rendered audit (spec 0041). Two of them in one line are no longer taken
  for a quotation. A quote that closes after a number, as in `"born in 1990"`,
  is not reported.
- Every script answers `--help` and `-h` with its usage and exit code 0 (spec
  0044). `type-scale.js --help` printed a scale and `measure-line.js --help`
  looked for a file of that name.
- The plain-words report has curly apostrophes in its own sentences (spec 0044).
- The linter no longer blocks a file for a box length in `vw` whose name holds
  a typographic word, such as `--hero-height` (spec 0048). It no longer takes
  `.copyright` for reading text, `ISO-8859-1` for a range, `680x0` for a
  product or the line height of a note marker for a fault, and lets an icon
  font hide its text while it loads.
- The page audit no longer reports an icon whose words are moved out of sight
  by `text-indent` (this blocked the page), a ¶ link as a line of a heading, the
  empty anchor above a heading, a picture stacked over its label, an icon font
  that hides its text while it loads, a table of contents as running text,
  justified Arabic or `GIT_TRACE` (spec 0050).
- A system typeface that the auditing machine lacks, such as Times New Roman on
  Linux, is listed under Not verified instead of `MT-FONT-FALLBACK` (spec 0050).
- `MT-REFLOW` names the element whose word runs out of the page instead of
  “page”, `MT-BOLD-SYNTH` names the typeface that was drawn and ranges in the
  report have an en dash (spec 0050).
- The browser that opens a page runs in its sandbox where the system allows one
  (spec 0050).
- Three old result files in `evals/` no longer hold a path from the machine that
  ran them. Their numbers are as they were.
- `lint-css.js --diff` works when git is set to colour its output always or to
  use an outside diff tool. Both dropped every finding, so the verdict was
  Approve (spec 0049). A ref that starts with a hyphen is refused.
- A file made to slow the linter down is read in well under two seconds instead
  of up to a minute (spec 0049).
- `MT-FONT-FALLBACK` finds a web font whose file failed on a machine that has a
  typeface of the same name, where the page looked right (spec 0050).
- The linter reads pages with a Turkish dotted capital (İ) at the right places
  and no longer takes `oblique 10deg` in a `font` shorthand for the size (spec
  0050).
- `page-audit.js --baseline --help` checks the page again (spec 0050).
- Text that hid from the checks is judged (spec 0051): added lines of a file
  that git does not diff, CSS after `"\\"` or an open string, a viewport length
  beside a size token, text on a page that scrolls smoothly, running text in a
  disabled fieldset and an element that fails only on a phone or in the dark
  beside one of the same name.
- `lint-css.js --diff` reports a class on any changed line of a list that runs
  over several lines, where it looked at the first line only (spec 0051).
- A paragraph selector with `:is(.icon, .body)` is judged for each name in the
  brackets, whatever their order (spec 0051).
- A quoted class name in a comment inside `cn()` or `className={...}` is not
  read as a class (spec 0051).
- These no longer block a correct page (spec 0051): tags in HTML comments, a
  `lang` that a template fills in, text on a stroke, a table column, a layer
  behind it or an inset shadow, a fixed box inside a transformed one, an icon
  inside reading text and a telephone number.
- `MT-BOLD-SYNTH` and `MT-ITALIC-SYNTH` name the right one of several web fonts
  in a stack (spec 0050).
- A page whose script never stops, whenever it starts, and a click that leads to
  an error page end the audit with one line (spec 0051).
- The `measured-type` command refuses a missing `--out` folder before it reads
  the page, and its report shortens every address in it (spec 0051).

## 1.11.0 (26 December 2026)

A fine-tune pass for a page that already works, and a before and after of
your own page with a check that every word was kept.

### Added

- `SKILL.md` opens its workflows with “Fine-tuning a page that already works”
  (spec 0039). `references/fine-tune.md` gives seven passes in order, says
  when to leave something alone and what to report. The pass keeps the
  typeface, the words and the colours.
- `before-after.js` (spec 0039) records a page before the first edit and
  compares it afterwards. New quotes, dashes, spaces and fractions count as
  kept words; a dropped word, a changed digit or a lost minus sign is listed
  and exits 1. It draws both versions side by side at 1280 and 375px, says if
  the typefaces changed and names the text it could not read.

### Changed

- `SKILL.md` stays inside its word limit: the opening list of what goes wrong,
  the short summary of taste, one of two pointers to `rules.md`, the `66ch`
  example and the line on when to run a workflow are gone. The rules and
  `references/taste.md` still cover the advice.
- The README opens with a page before and after fine-tuning (spec 0038), and
  the evidence and the advice on when to use the skill have pages of their own
  in `docs/`.
- `rules.md` says more exactly what WCAG 1.4.8 asks for on line length.

## 1.10.0 (28 November 2026)

The linter reads styles written in script and values behind tokens, the
rendered audit can open the text a page hides at load, and every file in the
repository is under a named license.

### Added

- `lint-css.js` reads styles written in script (spec 0034): CSS in
  `styled`, `css` and `createGlobalStyle` templates and style objects such
  as `fontSize: '6vw'`, in `.js`, `.ts`, `.mjs`, `.cjs`, `.mts` and `.cts`
  files as well as `.jsx` and `.tsx`. A value written as `var(--token)` is
  checked with the token’s value when the linted files give it exactly one,
  and Tailwind `leading-[14px]` and `text-[14px]` are read.
- `page-audit.js --open`, `--click <selector>` and `--storage-state <file>`
  (spec 0035) open details, dialogs and popovers, click what opens tabs and
  menus, and load a signed-in session before every check.

### Changed

- A lint that found no source to read ends with the verdict Nothing checked
  and exits 2 (spec 0034 CJ1). Before, it approved and exited 0, so a CI job
  pointed at the wrong folder now fails.
- `page-audit.js` counts the text a page hides at load under Not verified,
  by kind, and no longer treats the content of a closed `<details>` as shown
  (spec 0035).
- `LICENSE` names every file: code is MIT and writing is CC BY-NC 4.0, as
  `CONTRIBUTING.md` already split them (spec 0036). No file it named before
  changes license.

## 1.9.0 (10 November 2026)

The skill and the plugin are renamed `measured-typography`; the repository,
the brand and the marketplace keep their names. If you installed the plugin
as `measured-type`, run `/plugin install measured-typography@measured-type`
once.

### Changed

- The skill and the plugin are now named `measured-typography` (spec 0033), so a
  search for “typography” matches the name; the repository, the brand and the
  marketplace keep “measured-type”. Install with
  `npx skills add PetriLahdelma/measured-type --skill measured-typography` or
  `/plugin install measured-typography@measured-type`. The marketplace maps the
  old plugin name to the new one: Claude Code renames the plugin in your
  settings, and running that install line once fetches it under the new name
  (checked with a real install). A copy installed with the skills CLI is
  reinstalled under the new name. The skill folder is
  `skills/measured-typography/`, and the old folder keeps a README that points
  to it.

## 1.8.1 (9 November 2026)

Documentation brought up to 1.8.0.

### Changed

- `SKILL.md` names `font-features.py --metrics` for pairing faces, and the
  plugin README lists the new measurements. The repository README, `docs/`,
  the eval guide and the contributor docs now describe the checks from specs
  0031 and 0032; the `measure-line.js` sample in the README is regenerated
  from a real run and shows the leading line; the contributor docs give the
  right number of fontTools-backed tests (eleven).

## 1.8.0 (9 November 2026)

The rest of the 9 November gap review: face metrics for pairing; symbol
stand-ins in the punctuation check; body text checked under zoom; and
reference notes on line-length research, body steps, pairing and tables.

### Added

- The rest of the 9 November gap review (spec 0032):
  `font-features.py --metrics` prints each face’s x-height, cap height,
  extenders and average width per em with the matching `font-size-adjust`, and
  compares further faces to the first for pairing; `MT-PUNCT` catches `(c)`,
  `(TM)` and `(R)` for ©, ™ and ®, and a breaking space after ¶ or §;
  `MT-ZOOM-GROWTH` also reports reading text that a media-query step leaves
  under 1.6× at 200% zoom. The references gain what reading research says about
  line length (Dyson’s review), body steps for viewing distance, Tim Brown’s
  pairing method and rules for table chrome.

## 1.7.0 (9 November 2026)

Three checks from a review of six web-typography sources: leading against
the measured line length; links told apart by colour alone; an x-height
floor beside the pixel one.

### Added

- Three checks from a review of six web-typography sources (spec 0031):
  leading is now checked against the measured line length, with a house floor
  of 1.3 up to 45 characters and 1.4 from 60, which `measure-line.js` prints
  beside its count and `page-audit.js` reports as `MT-LH-TIGHT`; a link in
  running text told apart only by a colour under 3:1 against the text is
  `MT-LINK-COLOUR` (WCAG 1.4.1); and `MT-SIZE-FLOOR` also reports 16px text
  whose x-height is under 7px, with the size that gives 8px. On the 100-page
  corpus, links told apart by colour alone fail on 14 pages and leading is
  under the floor on 6, each confirmed 5 of 5 by an independent re-measure
  (`evals/results/0031/`).

## 1.6.0 (9 November 2026)

A measurement of 100 public pages with the tools; the five tool faults it
found, and two more from its re-run, fixed test-first; and the faults the
5 November code review left open.

### Fixed

- The five tool faults the 100-page study found (spec 0029): MT-ZOOM-VW no
  longer reports text that reaches 2× at 200% zoom; `page-audit.js --json` and
  `lint-css.js --json` exit only once a large report has drained through a pipe;
  MT-TEXT-SPACING reports an overlap only when spilled text meets the next
  block’s text; MT-CONTRAST prints the colour the reader sees, so the pair gives
  the ratio, and takes the ground from what is painted under the text, layers
  that are not its ancestors and covering `::before` and `::after` layers
  included, in one probe per pass so long pages stay as fast as before.
- What the 5 November code review left open (spec 0030): plain CSS is read
  string-aware, so `content: "/*"` no longer hides the rules after it; `vmin`
  and `vmax` are evaluated as the viewport’s sides; straight quotes written as
  character references and Tailwind values with a colon in their brackets are
  read; a looping symbolic link is skipped instead of ending the run; report rows
  stay on one line; `@font-face` rules behind `@import` are read; `type-scale.js`
  refuses ratios at or below 1. Fluid sizes the linter cannot evaluate, and text
  in shadow roots and iframes, are now listed under Not verified.

### Evidence

- The tools on 100 public pages (spec 0028, pre-registered): lines run long
  (median 78.7 characters, 6 in 10 over 75); contrast fails on 63 pages and
  reflow on 30, both confirmed 5 of 5 by an independent re-measure; no page
  fails WCAG 1.4.4. The run found five tool faults (F1 to F5 in
  `evals/results/0028/`), and MT-TEXT-SPACING’s overlap branch is not reliable
  until fixed.
- The same corpus after the fixes (spec 0029): overlap findings fell from 15
  pages to 4 and MT-ZOOM-VW from 1 to 0, contrast changed on 4 pages and
  nothing else moved; the drawn findings are now 5 of 5 for contrast, text
  spacing and line counts.

## 1.5.0 (5 November 2026)

Trust fixes from the 5 November review; a plugin manifest and a plugin
README; a README that leads with the install and the number; and a same-day
triggering study of a rewritten description, which stays withdrawn.

### Added

- A plugin manifest, `skills/measured-type/.claude-plugin/plugin.json`, and a
  README in the plugin folder that says what the scripts open, download and
  read; `claude plugin validate --strict` passes for the marketplace and for
  the folder (spec 0026). The marketplace entry leaves components and the
  version to the manifest. A copy of the folder under `~/.claude/skills/` now
  loads as a skills-directory plugin named `measured-type`.
- Skills CLI install lines for Codex and Cursor in the README.
- A Cursor manifest at the repository root (`.cursor-plugin/plugin.json`),
  mirroring the Claude one, so cursor.directory reads a name, description and
  logo and detects the skill at `skills/measured-type/SKILL.md`; the Claude
  manifest gains `documentationUrl` and `supportUrl` for the directory listing
  (spec 0026 Q7, Q8).
- The README leads with the two-command install, the page at 200% zoom and
  what the tools print, in about 1,500 words; the evidence table, the proofs,
  the reference by decision, the scripts table and the identity moved to
  `docs/` (spec 0027), with a test that nothing was lost in the move.

### Fixed

- `page-audit.js` audits a page whose `lang` is not a language tag (`en_US`)
  instead of stopping with `RangeError: Invalid language tag`; reads the
  response status and refuses an error page (a 404 was audited and approved);
  measures contrast against the canvas the browser paints for the page’s colour
  scheme where nothing is painted above the text (a `color-scheme: dark` page
  was blocked against an assumed white); and measures MT-TEXT-SPACING clipping
  per axis, so a pane that scrolls is not reported.
- `measureLines` keeps an inline-block, inline-flex or button child on its
  parent’s line (identical text measured 75 and 57 characters per line), and
  with mixed sizes takes its figures from the size that set the most lines and
  lists every size it matched.
- `measure-line.js --css` with a missing stylesheet exits 2 instead of
  measuring the browser default at 198 characters per line.
- `lint-css.js --help` prints usage, an unknown flag is named and a linked
  stylesheet the linter did not open is listed under Not verified.
- The fontTools probe imports what the scripts import, so a broken Python
  skips seven tests with a reason instead of failing them; the scripts print
  the import error they hit and the virtual-environment recipe.
- `examples/editorial/after.css` lints clean.

### Changed

- Without a browser and without `--lite`, `page-audit.js` still prints the
  lite report but exits 3 (superseding spec 0003 K1’s exit 0), so a gate
  cannot pass on skipped rendered checks.
- `type-scale.js` keeps the body and lower steps fixed unless `--fluid-from`
  says otherwise; only the top two steps are fluid by default.
- `playwright` is a runtime dependency and both packages declare
  `engines.node`. The Python checks for `font-features.py` run in `npm test`
  under `MT_PYTHON`. The README gives the virtual-environment recipe and
  `MT_PYTHON`.

### Evidence

- A plain-words description, written for search, was run through spec
  0016’s protocol (240 runs, Opus and Sonnet) and against the shipped
  description on the same afternoon (132 runs): a tie on typography tasks
  with Opus, one Sonnet holdout prompt lost and 3 of 114 near-miss runs
  loaded against 0 of 66 for the shipped wording. The shipped wording stays;
  the searched words live in the plugin manifest, the marketplace entry and
  the READMEs (spec 0026 Q4, `evals/triggering/README.md`).

## 1.4.0 (3 November 2026)

A plugin marketplace, an opt-in baseline grid, checks for faults the guidance
already named, a skill shaped to Anthropic’s authoring guidance and three
false positives fixed in the rendered audit.

### Added

- **Claude Code plugin.** `.claude-plugin/marketplace.json` makes this
  repository a plugin marketplace:
  `/plugin marketplace add PetriLahdelma/measured-type`, then
  `/plugin install measured-type@measured-type`. A test keeps the plugin version
  equal to the release version (spec 0015).
- **Strict baseline grid, opt-in.** `rules.md` 2.2.2 gains a recipe that
  sets text on a baseline grid with the CSS `cap` unit, and
  `page-audit.js --baseline 8px` measures where each block’s first and last
  baselines land, reports MT-BASELINE-DRIFT past 1px and names a
  line-height that is not a whole number of grid units (spec 0020). The
  grid is not fixed: the unit can be a custom property the page sets per
  breakpoint, region or fluidly, checked at 1280, 768 and 375px, with
  `--baseline-scope` and `--baseline-tolerance`.

- **Checks for what the guidance already says** (spec 0022). The third
  council found the guidance named 93% of its planted faults and the tools
  printed 46%. New rules: MT-LANG (no `lang`, a `lang` that is not a tag,
  text in another script than its `lang`), MT-PUNCT (`--`, `...`,
  `1920x1080`, straight primes), MT-NUM-BREAK (a price or unit broken across
  lines at 1280, 768, 375 or 320px), MT-BOLD-SYNTH and MT-ITALIC-SYNTH (faux
  styles found by comparing rendered ink with synthesis on and off),
  MT-OPSZ-OFF and MT-FONT-SWAP (an unmatched fallback that moves the first
  screen when the web fonts arrive). The rendered audit now checks
  punctuation in the text the reader gets, including text a script inserts,
  and quotation marks against the text’s language; MT-FONT-DISPLAY also
  reports `block` and `auto` and runs in the rendered audit.

### Changed

- The verdict says what is left: `Approve, N to fix` while N MEDIUM rows
  remain, `Approve` only with LOW findings or none (spec 0022). Exit codes
  are unchanged.
- **The skill’s shape follows Anthropic’s authoring guidance** (spec 0023).
  `audit.md`, `screen-and-ui.md` and `taste.md` open with a contents list,
  as every reference over 100 lines now must, so a partial read still shows
  every section. The audit workflow ends with a rerun of the tools after
  fixes, the type-scale workflow reruns `type-scale.js` until it exits 0 and
  `SKILL.md` no longer ties its rules to a year. A test keeps each reference
  one read away from `SKILL.md`.

### Fixed

- False positives in `page-audit.js` found on public design system sites
  (spec 0024): MT-TEXT-SPACING no longer reports screen-reader-only text
  (a `clip-path: inset(50%)` or zero-area `clip: rect()` box) as clipped,
  even when the hidden box measures more than 1px. MT-REFLOW counts only
  text past the inline-end edge (the left edge in right-to-left text), so a
  skip link waiting off-screen or an off-canvas menu is no longer reported,
  and the amount it reports is never negative. The audit also runs on pages
  served with a strict Content-Security-Policy instead of stopping when the
  policy blocks its injected script.
- Trust fixes from the third council (spec 0021), where the tools disagreed
  with the skill’s own advice or applied Latin and prose assumptions where
  they do not hold. MT-QUOTES finds straight apostrophes in any word, not
  only “I’m”. MT-ZOOM-RANGE accepts a size that already passes the 1.6×
  zoom bar, so the clamp `type-scale.js --fit` recommends lints clean.
  MT-CAPS-TRACKING counts cased letters only (Arabic with a Latin code is
  not capitals) and leaves acronyms and code alone; running text in
  capitals is the new MT-CAPS-TEXT (MEDIUM), fixed with lower case instead
  of tracking. MT-HEADING-ORDER compares each heading with the nearest
  higher heading before it. `apca.js` runs from the command line.
  `font-features.py` and `fallback-metrics.py` read `.ttc` collections
  (`--font-number`). MT-FONT-DISPLAY skips `local()` faces, such as the
  ones `fallback-metrics.py` prints. MT-FONT-FALLBACK accepts a web font
  loaded under another name and a script face later in the stack. The size
  floors allow 0.01px of rounding. MT-JUSTIFY reports `hyphens: auto` with
  no `lang` and leaves justified CJK alone. MT-HEADING-RUNT skips ruby.
- `page-audit.js` on live sites (spec 0019), found by auditing 14 pages of
  digitaltableteur.com: the zoom check pairs elements by path, so a page
  that renders different elements at different widths no longer crashes it;
  the audit scrolls the page once and finishes animations before measuring,
  so text that fades in on scroll is no longer reported at 1:1 contrast and
  the audit waits for fades a script runs; text still at opacity 0 is
  listed as not verified; visually hidden text and icon-only controls are
  never reported as truncated text; and fallback text inside a video is no
  longer read as text on the page.

### Evidence

- Triggering in a real session (spec 0016): installed as a project skill,
  it loaded before the first edit on 26 of 26 typography prompts with Opus
  5.5 and 15 of 16 with Sonnet 5.5, and on no near miss in 114 runs. The
  earlier one-in-ten figure came from the stub-command setup.
- A held-out line length in Charter (spec 0017): the skill came closer to
  the requested 62 characters than one sentence of advice (0.18 against
  0.82 off, p = 0.004), and no closer than a model that measures without
  it (0.43, p = 0.077).
- Committed runs re-graded with tighter bands, after the fact (spec 0018).

## 1.3.0 (30 October 2026)

Three solvers that compute the answer instead of leaving it to the agent, a
shorter SKILL.md, a one-command gate and a contributor kit.

### Added

- `type-scale.js --fit MIN:MAX` (spec 0009): when a brief fixes both ends of a
  fluid size, it prints the plain ramp and two forms that keep both sizes and
  pass the 1.6× zoom bar on a 1280px window (an early max and two slopes,
  `clamp(min, min(steep, gentle), max)`), with the growth on 1024, 1280, 1440
  and 1920px windows. The MT-ZOOM-RANGE fix names it.
- `measure-line.js --solve N` and `estimate-measure.js <family> --target N`
  (spec 0012): the `em` width for a target line length, searched in Chromium
  or estimated without a browser. `--solve` reports a container too narrow for
  the width, and the MT-MEASURE-LONG fix names both.
- `contrast-fix.js` (spec 0013): the nearest text or ground colour that
  reaches a WCAG ratio, changing only OKLCH lightness so the hue stays (`#888`
  on white gives `#767676`), with the APCA Lc. Each MT-CONTRAST finding now
  names that colour in its fix.
- `npm run gate` (spec 0011): the prose check (`tools/prose-check.js`) and
  every test in one command, and a pre-push hook in `.githooks/`.
- Contributor documents: CONTRIBUTING.md, AGENTS.md, a code of conduct, a
  security policy, issue forms and a pull request template.

### Changed

- SKILL.md is 2,297 words, down from 2,899, under a 2,300-word budget that a
  test holds (spec 0014). The type-scale rules moved to
  `references/rules.md` §3.1.1 and the tool details to “Running the tools” in
  `references/audit.md`; every script and reference is still named.
- The guidance on fluid type tells the agent to keep sizes the request fixes
  and to use `--fit`.

### Evidence

- The 2×2 of skill and browser (spec 0007), the one-sentence hint arm and ten
  runs per cell (spec 0008), the hero rerun (spec 0009) and a held-out twin of
  the hero case (spec 0010), each pre-registered with its results in
  `evals/results/`.

## 1.2.0 (30 October 2026)

Dense product UI checks (`MT-TABULAR`, `MT-NUM-ALIGN`, `MT-CAPS-TRACKING`,
`MT-TRUNCATE`, `MT-UI-SIZE`), a lite mode without a browser
(`page-audit.js --lite`, `estimate-measure.js`) and linting for SCSS, Less, Vue,
Svelte, Astro and Tailwind classes. Fixes from a second review make sure no
check passes what it did not compute. Specs 0003 to 0006.
[Release notes](https://github.com/PetriLahdelma/measured-type/releases/tag/v1.2.0).

## 1.1.0 (29 October 2026)

Eleven rendered checks from Matej Latin’s *Better Web Typography for a Better
Web* and Ina Saltz’s *Typography Essentials*, in a new
`references/screen-and-ui.md`, plus APCA contrast in `scripts/apca.js`. Spec 0002.
[Release notes](https://github.com/PetriLahdelma/measured-type/releases/tag/v1.1.0).

## 1.0.0 (29 October 2026)

The first versioned release: Bringhurst’s rules applied to current CSS, with
`measure-line.js`, `lint-css.js`, `page-audit.js`, `font-features.py`,
`fallback-metrics.py` and `type-scale.js`. Spec 0001.
[Release notes](https://github.com/PetriLahdelma/measured-type/releases/tag/v1.0.0).
