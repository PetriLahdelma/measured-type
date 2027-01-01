# Reference, by decision

The skill’s references are written to be read one at a time, when a decision
comes up. This table goes from the decision to the page and the script that
settles it.

| You are deciding | Read |
|---|---|
| What to change on a page that already works | [Fine-tuning a page that already works](../skills/measured-typography/references/fine-tune.md), then [`before-after.js`](../skills/measured-typography/scripts/before-after.js) for the picture and the words |
| The same, by yourself and without an agent | [Tune a page by hand](by-hand.md) |
| Where type belongs in a design system | [Tuning a design system](../skills/measured-typography/references/design-system.md) |
| How wide a column of text should be | [Choose a comfortable measure](../skills/measured-typography/references/rules.md#212-choose-a-comfortable-measure), then [`measure-line.js`](../skills/measured-typography/scripts/measure-line.js) |
| Leading for a line length | [Choose a basic leading](../skills/measured-typography/references/rules.md#221-choose-a-basic-leading-that-suits-the-typeface-text-and-measure) (the house band), then [`measure-line.js`](../skills/measured-typography/scripts/measure-line.js), which prints it |
| Leading and the space between blocks | [Vertical space in measured intervals](../skills/measured-typography/references/rules.md#222-add-and-delete-vertical-space-in-measured-intervals) |
| Setting text on a strict baseline grid | Strict baseline grid, at the end of [Vertical space in measured intervals](../skills/measured-typography/references/rules.md#222-add-and-delete-vertical-space-in-measured-intervals), then `page-audit.js --baseline` |
| A type scale that survives zoom | [Building or reviewing a type scale](../skills/measured-typography/SKILL.md#building-or-reviewing-a-type-scale) and [Don’t compose without a scale](../skills/measured-typography/references/rules.md#311-dont-compose-without-a-scale) |
| Whether a font has real small caps or text figures | [Checking what a font contains](../skills/measured-typography/references/rules.md#checking-what-a-font-contains), then [`font-features.py`](../skills/measured-typography/scripts/font-features.py) |
| Spacing for capitals, labels and acronyms | [Letterspace capitals and small caps](../skills/measured-typography/references/rules.md#216-letterspace-capitals-small-caps-and-long-digit-strings) |
| Data tables, labels, badges and status text | [Dense product UI](../skills/measured-typography/references/product-ui.md) |
| Which two typefaces to pair | [Families](../skills/measured-typography/references/taste.md#families), then `font-features.py text.woff2 heading.woff2 --metrics` for their proportions |
| Inline code, icons beside labels, heading order, kerning, thin weights | [Screen and interface type](../skills/measured-typography/references/screen-and-ui.md) |
| Form fields: placeholders, size and typeface | [Form fields](../skills/measured-typography/references/screen-and-ui.md#form-fields) |
| Words on top of a picture | [Text over pictures](../skills/measured-typography/references/screen-and-ui.md#text-over-pictures), then `page-audit.js`, which measures each word |
| Footnote markers and raised figures | Notes, at the end of [Beyond the site](../skills/measured-typography/references/rules.md#beyond-the-site) |
| Where hard spaces go | [Link short numerical expressions](../skills/measured-typography/references/rules.md#246-link-short-numerical-expressions-with-hard-spaces) |
| Making a layout work right to left | [Physical to logical map](../skills/measured-typography/references/logical-and-language.md#physical-to-logical-map) and [Mirroring](../skills/measured-typography/references/logical-and-language.md#mirroring) |
| Quotes, decimals, units and dates for a locale | [Locale conventions](../skills/measured-typography/references/logical-and-language.md#locale-conventions-the-pattern), worked for English, Finnish and Swedish |
| Replacing CSS that was renamed or never shipped | [Renamed, dead or wrong](../skills/measured-typography/references/css-modern.md#renamed-dead-or-wrong) |
| Whether the result looks considered | [Reviewing with a point of view](../skills/measured-typography/references/taste.md#reviewing-with-a-point-of-view) |
| A list of small things, with nothing edited | [When the request is to nitpick](../skills/measured-typography/references/fine-tune.md#when-the-request-is-to-nitpick) |
| Reviewing, and the meaning of every rule ID | [Auditing: report format and rule catalogue](../skills/measured-typography/references/audit.md) |
