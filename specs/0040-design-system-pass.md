# Spec 0040: a fine-tune pass for a design system

Status: proposed 1 January 2027. Each requirement has an ID; the test that
proves it carries the same ID in its name
(`skills/measured-typography/scripts/test/design-system.test.js`).

## Why

A reader asked whether the skill fixes type page by page or in the tokens and
components. The skill had one bullet on it: `fine-tune.md` says to change the
token or the shared rule and to say so first if other pages use it. It did not
say how to find that source, which decision belongs in which layer or how to
check the pages that inherit the change.

## Trial

Run on 1 January 2027 on static copies of eight pages of digitaltableteur.com,
its compiled stylesheets edited in the copy. Nothing in that project changed.
Counts are from `page-audit.js` and from the boxes of the elements in Chromium.
It was one system, tried by the agent that wrote the workflow, so it shows
where the steps come from and not that agents do better with them.

- **The source was not where it looked.** The token JSON is an export; the
  project's ADR names `variables.css` as canonical. The `Prose` component has
  the right measure, but no page was found using it. Long paragraphs on a page
  came from a general `Text` component with no measure.
- **A cap on the general text component broke another page.** It cut the long
  line findings on one page from 6 to 3 and moved six centred captions on a
  second page off centre. The cap belongs on a prose container.
- **A token edit reached only its users.** Two title sizes and their line
  heights, refitted with `type-scale.js --fit`, took the zoom growth findings
  from 12 to 9. The other nine headings set their size with utility classes, a
  second ladder beside the tokens.
- **The usual widths hid the cost.** Sizes at 375 and 1280px were the same. At
  768px the first form tried (early max) took one heading from three lines to
  four. Two slopes kept three there, and four at 600px.

## Requirements

- **DS1** SKILL.md has a workflow "Tuning a design system" straight after
  fine-tuning a page. It names the order (find the source, tune, check the
  pages that inherit it) and points to `references/design-system.md`.
  SKILL.md stays inside its word budget (B1) and its description does not
  change.
- **DS2** `references/design-system.md` gives four steps in order: find where
  type is decided, choose the pages that will judge it, tune from tokens to
  components, compare every page. It says which layer each decision belongs in.
- **DS3** It carries the four lessons of the trial: generated files and unused
  components are not the source, no measure on a general text component, a size
  and its line height change together, and a middle width is checked.
- **DS4** It says what the report holds, including what still bypasses the
  system, and that overrides found in pages are listed, not rewritten.
- **DS5** `fine-tune.md` points to it from the bullet on the project's own
  system.

Not in this spec: tracing audit findings to a component automatically and a
lint for overrides of the system's settings.
