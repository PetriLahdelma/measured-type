# Spec 0045: everything the project shows looks tuned

Status: accepted 2 January 2027. Each requirement has an ID; the test that
proves it carries the same ID in its name (`tools/test/visual.test.js`).

## Why

The owner asked on 2 January 2027 for every visual improvement the project can
get. A look at everything it shows people, at desktop and phone widths and in
both colour schemes, found these:

- The fine-tuned recipe had a worse headline on a phone than the page it
  improves: three lines at 375px and four at 320px, because its 52px size never
  steps down. The article broke into three uneven lines.
- The report had one scheme, so it glared in a dark browser. It ran each
  measurement and its fix together in one grey block, pointed people who have
  no scripts to a script and did not say which address it read or when.
- On a phone the before and after sheet drew two desktop pages 150px wide.
- The README images sliced through lines of text, did not say which column was
  the tuned one and shrank to unreadable on a phone.

## Requirements

- **VP1** The report follows the reader’s colour scheme, and its text keeps at
  least 4.5:1 in both.
- **VP2** The report says what was read and on which day. A file is named
  without its folders and an address without its query, because people send
  reports to each other. Its opening links to each group with the number of
  things in it, and its fixes name no script.
- **VP3** Each place in the report sets the measurement and the fix apart, with
  a label for each, and shows a swatch beside a colour. A colour is written one
  way, `#999999`. Nothing scrolls sideways at 320px, and the two pictures are
  equally tall.
- **VP4** The before and after sheet follows the colour scheme, and on a phone
  it stacks the desktop pair.
- **VP5** The headline of both tuned example pages takes two lines at 320, 375
  and 1280px, and no page scrolls sideways.
- **VP6** No picture of a page in `docs/images/` ends in the middle of a line:
  `tools/readme-images.js` moves each cut to a gap that is clear in both pages.
  Both recipe images name Before and After, and each has a drawing for narrow
  screens, which the README serves below 600px.
- **VP7** From the accessibility review: the report’s title carries the
  language of the page it names, the report says that it covers type alone, its
  controls show a focus ring, the changed words on the sheet are a list and the
  four example pages have a `main`, with row headers in the recipe’s table.

Not in this spec: the artwork in `.github/brand/` and the order and wording of
the README.
