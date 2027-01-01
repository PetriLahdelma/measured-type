# Spec 0041: inches on their own

Status: accepted 1 January 2027. Each requirement has an ID; the test that
proves it carries the same ID in its name
(`skills/measured-typography/scripts/test/inch-marks.test.js`).

## Why

Spec 0022 P2 reports straight quotes used as primes when the feet are there
(`5'11"`, `6'`) and misses inches alone: `A 27" screen` passed in silence. Two
of them in one line were worse, because the text between the marks was
reported as a quotation. A double quote after a number is also how a quotation
ends (`"born in 1990"`), so the number alone cannot decide it.

## Requirements

- **I1** `MT-PUNCT` LOW reports a straight double quote closed up after a
  number as a double prime, in the source lint and the rendered pass: `27"`,
  `13.3"`, `13,3"`, `1/2"`, `5 1/2"`, `5½"`. The finding shows the
  measurement and its fix names ″ (U+2033). The mark is not also part of an
  MT-QUOTES finding.
- **I2** A quote that closes a quotation is not an inch mark: `"born in
  1990"`, also when the quotation crosses lines or inline elements. Inside an
  open quotation the mark is an inch mark only when another mark closes the
  quotation later (`"a 27" screen"`). When it can be read either way, as in
  `"the new 27"`, it is taken as the closing quote. A straight quotation inside
  a curly one is read on its own (`“He called it "1990", then.”`).
  The curly marks and guillemets of other languages open a quotation too
  (`„Geboren 1990"`).
- **I3** Each block of text is read on its own, so a quote left open in one
  paragraph or cell does not hide an inch mark in the next.
