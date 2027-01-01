# Spec 0049: a linter that cannot be silenced or stalled by its input

Status: accepted 2 January 2027. Each requirement has an ID; the test that
proves it carries the same ID in its name
(`skills/measured-typography/scripts/test/lint-alarms.test.js`).

## Why

`--diff` reads the output of git. With `color.ui` set to `always`, or an outside
diff tool configured, that output has no line the linter knows, so it dropped
every finding and approved the change. A ref was also handed to git unchecked.

Files of 100 to 200 KB, written to be awkward, took up to 52 seconds. Nobody
writes such a file by hand, but a linter that runs on other people’s pull
requests will meet one.

## Requirements

- **SD1** `--diff` finds the changed lines whatever the git settings for colour,
  outside diff tools and text conversion are.
- **SD2** A ref that starts with a hyphen is refused with exit code 2, on the
  command line and from `lint()`.
- **SL1** The time to read a file grows with its length. Unclosed tags, comments
  and elements, long runs of digits and long runs of spaces are each searched
  once.
- **SL2** Brackets that never close are looked for until 20 million characters
  have been searched in one file. Past that the file is named under Not
  verified.
