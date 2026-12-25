# Spec 0038: a README that shows the finish first

Status: proposed 25 December 2026. Each requirement has an ID; the test that
proves it carries the same ID in its name (`tools/test/readme.test.js`).

## Why

Spec 0027 put the install commands and a zoom growth table first. A visitor
met seven badges and a ratio and had to read to learn what the skill does.
The first draft of this spec led with a dashboard whose blocking findings went
from nine to none. The maintainer turned that down: Measured Type is about
fine-tuning and polish, not blocking failures. So the README opens with a page
that was already decent and the same page fine-tuned; the audit is support,
further down. Costs, caveats and the open licence question move to a page of
their own and stay linked.

## Requirements

- **V1** Before the first `##` section the README has the one-line install
  command and the recipe pair, and says nothing about blocking or failing.
  This replaces W2 of spec 0027 on what comes first; Install keeps its two
  commands in the first code block of its section.
- **V2** Nothing is lost: where the skill helps, what it costs, when to skip
  it, how reliably it loads and the question of paid work are in
  `docs/when-to-use.md`, and the zoom image and its table are in
  `docs/evidence.md`. The README says that a model without the skill gets
  there on its own on some tasks, and that the recipe is an example, not a
  test.
- **V3** `tools/readme-images.js` draws the images from committed pages, and
  every page it reads is in the repository.
- **V4** The README credits Robert Bringhurst before any other source.
- **V5** The recipe pair keeps its promise: both pages have the same words
  once punctuation, spacing and fractions are set aside, and both stylesheets
  use the same typeface and the same colours.
- **V6** The seven badges (agent skill, skills.sh installs, evals, licence,
  last commit, stars and clones) sit in one row between the banner and the
  opening line, each once. The first version of this README dropped six of
  them without saying so, and the maintainer asked where they went.
