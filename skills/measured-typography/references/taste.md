# Typographic taste, 2026

Bringhurst tells you what is correct. This file is about what reads as
considered: the choices a careful typographer makes once the rules are met. It
is opinionated on purpose. When a project has a house style or design tokens,
work inside them and use this to judge and refine, not to override.

Each rule here is one of four kinds, marked where the difference matters:

- **Standard**: WCAG or a specification. Departing breaks something for
  somebody.
- **Measured**: a number to check in the browser or the font file. Depart
  only with a measurement of your own.
- **Convention**: what careful typographers usually do, for a stated reason.
  Depart when the project has a better reason and applies it consistently.
- **Preference**: this file’s taste. A house style wins.

In a review, say which kind a finding is. “Below AA contrast” and “I would
use one weight fewer” are not the same severity.

## Contents

- The stance
- Hierarchy: few sizes, clear steps
- Families: how many, and how to pair them
- Reading text
- Display text
- Capitals and labels
- Dark mode and light-on-dark
- Numbers
- Details that signal care
- Template tells to avoid
- Reviewing with a point of view

## The stance

Typography is in service of the text. Hierarchy comes from size, weight and
space, used sparingly and consistently. Decoration that stands in for
hierarchy (gradients, glows, outlines, mixed effects) is a sign that the
system underneath is weak. Details nobody notices individually (real quotes,
hard spaces, figure styles, measured spacing) are what make a page feel
expensive as a whole.

## Hierarchy

- **Few sizes, clear steps** (convention). When size is what tells two roles
  apart, make the step about 1.2–1.25× (never below about 1.15×, the floor
  `rules.md` §3.1.1 sets for phones); sizes 1–2px apart then read as
  mistakes. A small size difference is fine when weight, case, colour or
  position already carries the distinction.
- **Two or three weights** (preference). Regular for text, one heavier weight
  for emphasis and headings, perhaps one display weight. Medium, semibold and
  bold side by side blur together; a further weight earns its place when it
  has a role no other weight covers, such as dense data.
- **Space is hierarchy too** (convention). More space above a heading than below
  it binds the heading to its section. Equal space everywhere flattens
  structure.
- **One loud thing per view** (preference). A single display size or accent
  treatment per screen; a page of shouting headlines has no headline.

## Families

- **One family can carry a whole site** when it has the weights, italics,
  figures and optical sizes for every role. That restraint is often the most
  refined option.
- **Pair only when each family has a job** (preference): a text face for reading
  and a sans for interface, or a mono for code and data. Pair by contrast (serif
  with sans, different construction) or by shared structure (similar x-height
  and proportions). Two similar sans serifs on one page look like an accident.
- **Judge a pairing at four distances** (preference, after Tim Brown’s
  *Combining Typefaces*). Make the text face the anchor: it sets most of the
  words and survives the most settings. Check each companion’s technical fit
  first (weights, italics, figures, the languages you set), then set real
  content and look at it from far to near: texture (squint: each element’s grey
  should differ as much as its role does), rhythm (the regularity of black and
  white in a word), proportion (x-height, extenders, width, apertures and stroke
  contrast; `font-features.py text.woff2 heading.woff2 --metrics` gives the
  first three against the anchor) and shape (geometric, written or angular
  construction). Compatible is not the same as similar: a circle and a square
  share more with each other than with a brush stroke.
- **Choose text faces for reading,** at the sizes they will be read: open
  counters, moderate contrast, a large enough x-height, real italics, text
  figures and small caps. Choose display faces for their size; many look poor
  below 24px.
- **Use the font’s full kit:** optical sizes (`opsz`), true italics, figure
  sets, small caps, case-sensitive forms. A family used at default settings
  shows only part of what you paid for.

## Reading text

- **Size** (convention, floor measured): editorial reading text on desktop is
  commonly 17–21px (about 1.0625–1.3rem) in 2026; 16px is the floor for any
  reading text and a reasonable default for interface copy. Let the reader’s
  settings scale it.
- **Measure, leading, ragged:** see `rules.md`. Ragged right with good
  hyphenation beats justified text on screens almost every time.
- **Colour:** dark grey to near-black on an off-white or white ground
  (preference), with AA contrast (4.5:1, WCAG 1.4.3; standard) at minimum for
  all text including secondary copy. Light grey body text at 60% opacity is the
  commonest readability failure in contemporary UI.
- **Italic for emphasis and titles; bold sparingly** (convention); never
  underline for emphasis where underline means link.

## Display text

- Tighten leading as size grows (about 1.0–1.15 at 48px and above) and test
  descenders and diacritics for collisions.
- Tracking at display sizes (measured per face): slightly negative for most
  lowercase sans faces, about −0.01em to −0.03em, never so tight that letters
  touch. Capitals start from positive tracking (`rules.md` §2.1.6); at large
  display sizes some faces’ capitals space too loosely and want a little less,
  judged on the actual word rather than set as a token.
- `text-wrap: balance`, deliberate breaks with `&nbsp;`, no single-word last
  lines (convention).
- Large type earns its size by saying less. A five-line hero heading is a
  paragraph set too large.

## Capitals and labels

- All caps only for short labels, nav items, eyebrows, buttons when the system
  calls for it: smaller size, +0.06–0.12em tracking, often a heavier weight to
  compensate for the reduced size.
- No whole sentences or paragraphs in caps (convention); a display line of
  a few words set as a deliberate graphic is the usual exception.
- Prefer real small caps for acronyms in prose; in UI, full caps acronyms
  (with normal tracking at text sizes) are fine.
- Use `text-transform` so the content keeps its true case.

## Dark mode and light-on-dark

Light text on dark grounds looks bolder and tighter than the same CSS on light
grounds (irradiation). Compensate on three axes: a slightly lighter weight or
lower grade (`font-variation-settings: "GRAD" -50` where the font has a grade
axis, since grade changes weight without changing width), a touch more tracking
(+0.005–0.01em at text sizes) and a little more leading. The lighter weight is
for sturdy faces: never go under 400 for reading text, and below 18px keep a
face with fine hairlines at its full weight, because those break up on dark
(`screen-and-ui.md`). Avoid pure white on pure black for long text; off-white on
a dark grey is calmer. Keep the contrast at AA or better. Hook these adjustments
into the project’s own theme switch (its class or attribute); use
`prefers-color-scheme` only as the fallback when no explicit theme is set, or a
dark OS will restyle a page the reader set to light.

## Numbers

- Text figures in prose, lining with caps (Bringhurst) and, by web convention,
  in display headings; tabular lining in tables and prices (see `rules.md`
  §3.2.1).
- Big statistics: lining figures, the display weight, units smaller and kept
  on the same line with a hard space.
- Monospace is for code and fixed-width data, not a costume that signals
  “technical”.

## Details that signal care

- Real punctuation: typographic quotes and apostrophes per language, en dashes
  in ranges, `×`, `−`, `…`.
- Hard spaces before units and between numbers and currency.
- Link underlines with offset and skip-ink; visited states where useful.
- Bullets and numbers hang outside the text block so the text edge stays
  clean (`list-style-position: outside` with the list aligned to the text
  edge rather than indented). If you take the markers away with
  `list-style: none`, add `role="list"`: Safari [stops announcing the
  list](https://bugs.webkit.org/show_bug.cgi?id=170179), on purpose.
- Focus and hover states that never change the text’s size or weight (no
  layout jump); use colour, underline or outline.
- Fonts that load without jumping: metric-matched fallbacks with `size-adjust`
  and `ascent-override`, `font-display: swap` or `optional`, preload only the
  critical text face, subset by `unicode-range` per script without stripping
  OpenType features.
- Selection colour and `::marker` styled to match the system.

## Template tells to avoid

These are preferences. Each can be right once, chosen on purpose; they mark
a page as assembled from defaults when they repeat without a reason:

- A tracked-caps eyebrow above every section heading, a gradient-filled
  heading and a grey 18px subhead, repeated down the page.
- One geometric sans at default settings for everything, with every heading
  tracked tight regardless of size.
- Centred paragraphs longer than two or three lines.
- Every text style a different grey; secondary text below AA contrast.
- A size ladder of one-off values (13, 15, 17, 19, 22, 28) with no system.
- Title Case Everywhere, especially in languages that do not use it.
- Emoji or icons substituting for headings and list structure.
- Dash-heavy prose; follow the house style on dashes.
- Letter-by-letter or word-by-word reveal animations on reading text; motion
  belongs to display moments and must respect `prefers-reduced-motion`.

## Reviewing with a point of view

When asked for a typographic review, go beyond correctness: name the single
biggest improvement first (often measure, contrast or too many sizes), then the
system issues (scale, roles, families), then details. Label each finding as
standard, measured, convention or preference, so the team knows which ones they
can decline. Show the fix in CSS, and say what the page will feel like after it,
so the reviewer understands the reason, not just the rule.
