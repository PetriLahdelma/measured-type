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
it is what "done" is checked against.

Set `MT_PYTHON` to a Python that has fontTools (a virtual environment; see
CONTRIBUTING.md, "Set up"), or the eleven fontTools-backed tests skip with a
reason.

## Rules

- **Test first.** Add the requirement to a spec in `specs/`, write the test
  named with its ID, watch it fail, then change the code. Run the whole suite
  before you say a change works.
- **Never approve what was not computed.** A check that cannot run reports
  under Not verified; it never passes in silence.
- **Do not edit anything under `evals/results/`** except to add a new
  experiment. Do not change a grader after the runs it grades.
- **Do not touch `.github/brand/`** or the license files.
- **Claims need evidence.** Every rule, number and statement in SKILL.md and
  `references/` is either measured by a script or cited (Bringhurst section,
  WCAG criterion, specification URL). Paraphrase sources; do not paste them.
- **Style for prose:** no em dashes, no middle dots, no comma before the "and"
  or "or" that ends a list, British spelling outside code.

## Done means

`npm run gate` passes from the repository root with nothing skipped that was
not skipped before, and the change, its spec and its tests are in one commit.

<!-- LLM-WIKI:START -->
## Cross-project LLM-wiki

This repo participates in the shared LLM-wiki at `~/SAPDevelop/llm-wiki`.

Read before non-trivial work:
- Start with a compact project memory packet: `~/SAPDevelop/llm-wiki/wiki/tools/llm-wiki-context.mjs --project "measured-type" --query "<task or topic>"`.
- For broader retrieval, search adjacent concepts with `~/SAPDevelop/llm-wiki/wiki/tools/qmd-query.sh "measured-type <task or topic>"`.
- Open relevant pages under `~/SAPDevelop/llm-wiki/wiki` before deciding.

Capture at the end of a task when one of these happened (one capture per trigger):
- a PR merged with a decision or its reason (`--kind decision`);
- a problem or gotcha cost more than about 15 minutes (`--kind gotcha`);
- you saw a pattern that also shows up in another repo (`--kind pattern`);
- a release, migration or infrastructure change landed (`--kind decision`).

Command: `~/SAPDevelop/llm-wiki/wiki/tools/llm-wiki-capture.mjs --project "measured-type" --kind <kind> --title "<title>" --summary "<what changed and why>"`.
Never capture secrets, personal data, raw logs or transient TODOs. Do not edit compiled wiki pages from this repo; the wiki's ingest pass files captures into pages.
<!-- LLM-WIKI:END -->
