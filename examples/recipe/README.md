# A decent page, fine-tuned

`before.html` is a page most people would ship: a good typeface, a readable
size, enough contrast and a comfortable line length. `after.html` is
the same page after a pass with Measured Type. The words, the typeface and the
colours are the same. Open both in a narrow window.

![The same recipe before and after: a lighter, larger headline in two even lines, a small caps label, curly quotes, real fractions and amounts that line up.](../../docs/images/recipe-before-after.png)

Claude wrote both pages for this example, the second by following the skill,
so this shows what the skill asks for. It is not a test against a model
without it; those are in [`docs/evidence.md`](../../docs/evidence.md).

## What changed and why

| | Before | After | Why |
|---|---|---|---|
| Headline | 40px bold, line-height 1.3 | 52px semibold on two body lines, tracked -0.02em | large type earns its size with less weight and tighter lines (2.2.2, 3.1.1) |
| Headline on a phone | 40px, three lines at 375px | 34px, two lines | the size steps down so the break holds (3.1.1) |
| Headline break | “for a / slow morning” | “Cardamom buns / for a slow morning” | `text-wrap: balance` and a hard space |
| Label | bold lowercase | real small caps, spaced 0.08em | set apart by form, not only colour (2.1.6, 3.2.2) |
| Yield line | roman | the typeface’s true italic | a second voice without a second typeface |
| Leading | 1.6 | 1.5 | 53 characters per line need less lead (2.2.1) |
| Paragraphs | spaced | first flush, then indented | one paragraph convention (2.3.1, 2.3.2) |
| Section headings | 24px above, 16px below | 40.5px above, 13.5px below | the heading belongs to what follows (2.2.2) |
| Figures in text | lining | oldstyle | they sit with the lowercase (3.2.1) |
| Amounts | start-aligned, unit attached | aligned at the end, units in their own column | place values line up (3.2.1) |
| Punctuation | `"pulla"`, `12-16`, `30 x 40`, `2 1/2` | “pulla”, 12–16, 30 × 40, 2½ | typeset, not typed |
| Numbers and units | breakable space | hard space | “225 °C” stays on one line (2.4.6) |

## What the tools say

`page-audit.js` approves both pages. On the first it suggests the quotes, the
dashes, the ×, the hard space, the heading space and the number alignment. On
the second it has two notes left, both about the typeface both pages share: no
metric-matched fallback, and a capital I close to a lowercase l. The scale,
weight, tracking, small caps, italic and oldstyle figures came from the
skill’s references, not from the audit.

Line length is 55 characters before and 53 after, counted by
`measure-line.js`.

The rules follow Robert Bringhurst’s *The Elements of Typographic Style* and
the rule order of Richard Rutter’s webtypography.net. Measured Type is not
affiliated with or endorsed by either.
