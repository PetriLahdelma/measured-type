# Spec 0047: a faster audit that finishes on slow and restless pages

Status: accepted 2 January 2027. Each requirement has an ID; the test that
proves it carries the same ID in its name
(`skills/measured-typography/scripts/test/speed.test.js` and
`tools/test/cli.test.js`).

## Why

The owner asked for every performance improvement. On 1 January 2027 an audit
of the tuned recipe took 4.7 seconds, of which 2.8 were spent waiting for
twelve page loads to settle, one after another. The Node.js `fs` reference, a
page with 26,000 elements, took 82 seconds, and 22 of them went on asking the
browser what lies under each of 15,000 pieces of text.

Of 18 live sites, two never fired their load event within 30 seconds, because a
file they ask for never arrives, and two sent the reader on by script. The
audit ended in a Playwright error on all four.

## Requirements

- **SP1** The page loads an audit needs are prepared ahead, up to four at a time
  and one fewer than the processor has cores. The checks run in the same order
  and the findings are the same as with no preparation.
- **SP2** No load is made twice for the same window: the text sizes at 1280px
  and 640px come from the pages already open there. A page without web fonts
  skips the two loads that compare fallbacks.
- **SP3** The ground under a piece of text is read from its ancestors when no
  other element paints at that point. The answer is the same as the browser’s
  hit test. Wherever it could differ, the hit test is used: overlapping layers,
  sticky and fixed boxes, a negative `z-index`, text outside an ancestor’s box
  and drawings.
- **SP4** A ground set on a table row or row group counts as the ground of its
  cells. The hit test never returns a row, so white headings on a dark `<tr>`
  were HIGH at 1.00:1. Found by comparing the two ways of SP3.
- **RB1** A page whose load event or web fonts have not arrived after 15 seconds
  is checked as it stands, and Not verified says what was missing. Later loads
  of the same page wait 3 seconds. `--patience <seconds>` changes the 15.
- **RB2** A page that sends the reader on by script is followed, up to three
  times. An error response at the end of it is refused like any other. A page
  that keeps reloading ends the audit with one line that says so.
- **RB3** The `measured-type` command takes its pictures while the audit runs
  and waits no longer than the audit does.

## Measured

| Page | Before | After |
|---|---|---|
| `examples/recipe/after.html` | 4.7 s | 2.1 s |
| Node.js `fs` reference | 82 s | 40 s |
| rubygems.org | 15.6 s | 5.7 s |
| hex.pm | 17.5 s | 7.5 s |
| 49 documentation pages, three at a time | 144 s | 75 s |

Four cores, Chromium 1243 from Playwright, 1 January 2027. SP3 gave the same
grounds as the hit test for all 19,754 samples on those 49 pages at 1280 and
375px.
