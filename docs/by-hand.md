# Tune a page by hand

Seven steps for a page that already works and should read better. You need a
browser, your stylesheet and about an hour. No agent and no install.

Work in this order, because each step moves what comes after it. Keep the
typeface, the words and the colours. Change only what you can see improve, and
stop when it reads well.

Before you start, take a screenshot at full width and one at phone width. In
most browsers the developer tools have a phone view. Compare at the end.

The examples assume your text sits in an element with the class `prose`.
Use the name your page has.

## 1. Line length and line spacing

**Look for** lines where your eye loses its place on the way back. Count the
characters, spaces included, in three full lines: 45 to 75 is comfortable, and
about 66 is a good aim.

**Change** the width of the text, not of the page. Then set the line spacing:
longer lines need more, short ones on a phone need less.

```css
.prose { max-inline-size: 34em; margin-inline: auto; line-height: 1.5; }
```

Count again. If lines run long, lower 34. If they run short, raise it.

## 2. Size and weight

**Look for** headings that shout, and for two sizes so close that they look
like a mistake. Squint: you should still see what is a title, what is a
heading and what is text.

**Change** to a few sizes with clear steps between them. Large type needs less
weight and tighter lines than small type. Use `rem`, so text grows for
readers who ask for it.

```css
.prose    { font-size: 1.125rem; }
.prose h1 { font-size: 2.25rem; line-height: 1.15; font-weight: 600; }
.prose h2 { font-size: 1.5rem;  line-height: 1.25; }
.prose h3 { font-size: 1.25rem; line-height: 1.3; }
```

Zoom to 200%. Everything should be clearly larger, and nothing cut off.

## 3. Space

**Look for** headings that float halfway between two sections, and gaps that
are all different.

**Change** so that a heading has at least twice as much space above as below.
Mark paragraphs with a gap or with an indent, never both.

```css
.prose > *     { margin-block: 0; }
.prose > * + * { margin-block-start: 1.5em; }
.prose > * + h2 { margin-block-start: 1.75em; }
.prose > h2 + * { margin-block-start: 0.5em; }
```

## 4. Figures

**Look for** columns of numbers that do not line up.

**Change** figures in tables to equal widths and align them at the end. In
running text, oldstyle figures sit more quietly if your typeface has them.

```css
td.number, th.number { font-variant-numeric: lining-nums tabular-nums; text-align: end; }
.prose p             { font-variant-numeric: oldstyle-nums; }
```

If nothing changes, the typeface does not have those figures. Take the line
out again.

## 5. Punctuation

**Look for** signs typed with the nearest key.

**Change** them in the text itself. These are for English; other languages
have their own quotation marks.

| Typed | Set | Where |
|---|---|---|
| `"word"` | “word” | quotations |
| `it's` | it’s | apostrophes, also at the start: ’90s, ’til |
| `1990-2004` | 1990–2004 | ranges |
| `-5` | −5 | minus |
| `30 x 40` | 30 × 40 | sizes |
| `...` | … | ellipsis |
| `1/2` | ½ | fractions |

Write `&nbsp;` between a number and its unit, as in `25&nbsp;kg`, so the two
stay on one line. Leave code as it is.

## 6. What your typeface already has

**Look for** bold or italic that looks smeared or merely slanted, and for
words in capitals that look cramped.

**Change** by loading the real bold and italic. Then stop the browser from
faking them. Give capitals a little air.

```css
.prose { font-synthesis: none; }
.label { text-transform: uppercase; letter-spacing: 0.06em; }
input, select, textarea, button { font: inherit; }
```

If bold turns regular, its file is not loaded: load it, or take the first line
out again.

## 7. Line breaks

**Look for** a heading with one word alone on its last line. Do this last,
since every step before it moves the lines.

**Change** with two lines of CSS. Avoid a forced break: it suits one screen
width and spoils another.

```css
h1, h2, h3 { text-wrap: balance; }
.prose p   { text-wrap: pretty; }
```

## Then look

Put the new screenshots beside the old ones. If you cannot say what a change
gives the reader, take it back.

To have it measured, run one command. It opens the page, checks what can be
counted and writes a report in plain words
([what it needs](tools.md#one-command-without-an-agent)):

```bash
npx github:PetriLahdelma/measured-type https://example.com
```

The reasons behind each step are in the
[rules](../skills/measured-typography/references/rules.md), which follow
Robert Bringhurst’s *The Elements of Typographic Style*.
