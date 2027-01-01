# AGENTS.md

Instructions for coding agents working in this repository. People should read
[CONTRIBUTING.md](CONTRIBUTING.md); this file is the short version of it.

## Layout

- `skills/measured-typography/`: the skill (SKILL.md, `references/`) and its tools
  (`scripts/`, tests in `scripts/test/`). Run commands from here.
- `specs/`: one numbered spec per change, with requirement IDs.
- `evals/`: eval cases, graders, analysis scripts and committed results.

## Commands

```bash
cd skills/measured-typography
npm install && npx playwright install chromium   # once
npm test                                         # the whole suite
node --test scripts/test/<name>.test.js          # one file
```

From the repository root, `npm run gate` runs the prose check and every test;
it is what “done” is checked against.

Set `MT_PYTHON` to a Python that has fontTools (a virtual environment; see
CONTRIBUTING.md, “Set up”), or the eleven fontTools-backed tests skip with a
reason.

## Rules

- **Test first.** Add the requirement to a spec in `specs/`, write the test
  named with its ID, watch it fail, then change the code. Run the whole suite
  before you say a change works.
- **Pin thresholds.** A number that decides a finding gets a test on each side
  of it.
- **Never approve what was not computed.** A check that cannot run reports
  under Not verified; it never passes in silence.
- **No false blocks.** A check that fires on a correct page is a bug. Add that
  page as a fixture that must stay clean.
- **Keep the rule catalogue complete.** Every rule ID a script emits is listed
  with its severity, and every listed rule is emitted (`catalog.test.js`).
- **SKILL.md has a limit of 2,300 words** (`budget.test.js`). Put detail in
  `references/` and say in the changelog what you cut to make room.
- **Do not edit anything under `evals/results/`** except to add a new
  experiment. Do not change a grader after the runs it grades.
- **Do not touch `.github/brand/`** or the license files. `LICENSE` must name
  every top-level file and folder (`license.test.js`), so if you add one, ask
  the maintainer to list it.
- **Claims need evidence.** Every rule, number and statement in SKILL.md and
  `references/` is either measured by a script or cited (Bringhurst section,
  WCAG criterion, specification URL). Paraphrase sources; do not paste them.
- **Style for prose:** no em dashes, no middle dots, no comma before the “and”
  or “or” that ends a list, curly quotes and British spelling outside code.
  `npm run prose` checks them.

## Commits and pull requests

- Record a change users will notice under Unreleased in `CHANGELOG.md`, as
  Added, Changed or Fixed, with its spec number.
- Sign off each commit (`git commit -s`).
- One change per pull request. Fill in the template and paste the last lines
  of the test output. There is no CI on pull requests.
- Name everything the change removes.

## Done means

`npm run gate` passes from the repository root with nothing skipped that was
not skipped before, and the change, its spec and its tests are in one commit.
