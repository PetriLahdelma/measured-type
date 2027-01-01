# Spec 0044: the house keeps its own rules, and the skill can nitpick

Status: accepted 1 January 2027. Each requirement has an ID; the test that
proves it carries the same ID in its name (`tools/test/nitpick.test.js` and
`skills/measured-typography/scripts/test/nitpick.test.js`).

## Why

The owner asked on 1 January 2027 for a pass over everything, “like a little
nerdy typographer agent that nitpicks”. The pass found a project about careful
type that was careless with its own: straight quotes in the documents, American
and British spelling side by side, a report that told readers to use curly
quotes in sentences with straight ones, lists of the scripts that had lost a
script. Style that only a reviewer enforces drifts, so the parts a machine can
hold are checks from now on.

Two slips that the sources name were also missing from the audit. Butterick
([apostrophes](https://practicaltypography.com/apostrophes.html)) and Donny
Truong ([typographic
details](https://prowebtype.com/discerning-typographic-details/)) both warn
that smart quotes turn the wrong way before a shortened decade or word. The
ordinal sign º (U+00BA) typed for the degree sign ° (U+00B0) came up in the
same pass and has no source beyond the Unicode names of the two characters.

## Requirements

House style, in `tools/prose-check.js`:

- **HS1** A straight quote or apostrophe in the prose of a live document is an
  error. Code, URLs, blockquotes and YAML front matter are skipped.
- **HS2** An American spelling (`color`, `gray`, `center`, `catalog` and the
  others in the script’s list) in the prose of a live document is an error that
  names the British form. “License” stays, because it is the name of the files
  and of the terms, and so do verbs in `-ize`, which are Oxford spelling.
- **HS3** Live documents are all the Markdown except `evals/` (its README is
  live) and specs before this one. Those are records of their day and keep the
  older three checks only.
- **HS4** The text lists of the scripts keep up with the folder:
  `CONTRIBUTING.md`, `docs/tools.md` and the issue form for wrong results name
  every script, and the Node version in `CONTRIBUTING.md` is the one in
  `package.json`.
- **HS5** The plain-words report sets its own sentences with typographic
  apostrophes.

The audit, in source and rendered text, LOW:

- **NP1** `MT-QUOTES` reports an opening quote used as an apostrophe before a
  shortened year or decade (`‘90s`, `‘09`) and before `tis`, `twas`, `til` and
  `em`, and the first mark in `rock ‘n’ roll`. When a closing quote follows in
  the same block the mark may open a real quotation, and nothing is reported.
- **NP2** `MT-PUNCT` reports the ordinal sign º or the ring ˚ where a degree
  sign belongs: after a number and before C or F. An º set close to the number
  counts only after a decimal or three or more figures, because `3ºC` is also a
  Spanish floor and door; an º after a space, and the ring, always count. The
  ordinal `1.º` and the Spanish `90º aniversario` are not reported.

The scripts and the guidance:

- **NP3** Every script answers `--help` and `-h` with its usage on standard
  output and exit code 0.
- **NP4** `fine-tune.md` says how to answer “nitpick this page”: a list of
  small things with the place, what is there and what it would be, in the order
  of the passes, with nothing edited until the owner picks.

Not in this spec: the wording of `evals/` and older specs, a check for mixed
dash styles on one page and the order of full stops and closing quotes, which
differs between American and British editors and belongs to the author.
