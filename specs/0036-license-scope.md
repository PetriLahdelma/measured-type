# Spec 0036: every file under a named license

Status: accepted 28 November 2026. Each requirement has an ID; the test that
proves it carries the same ID in its name (`tools/test/license.test.js`).

## Why

A review of the repository on 28 November found that `LICENSE` did not name
`tools/`, `docs/`, `specs/`, `examples/`, the plugin manifests or most of the
prose files at the root, so a reader could not tell which license covered
them. The review also read the opening, "This repository uses three
licenses", as wrong beside five numbered sections; it was right, since the
fourth section reserves the name and artwork and the fifth disclaims
affiliation, but the opening now says so. `CONTRIBUTING.md` already
splits the repository into code (MIT) and text (CC BY-NC 4.0); this spec
applies that split to every file and keeps it applied.

This spec does not change which license any file was under where `LICENSE`
already named it, and it does not settle whether the NonCommercial term
covers an agent consulting the text during paid work.

## Requirements

- **LC1** `LICENSE` names every top-level folder and file the repository
  tracks, apart from the license files themselves and `.gitignore`.
- **LC2** The opening of `LICENSE` gives the number of licenses that its
  numbered sections grant, in words. (This held before the spec; the test
  keeps it true when a section is added.)
- **LC3** `skills/measured-typography/LICENSE` names every top-level entry of
  the folder an install copies, apart from itself.
- **LC4** `CONTRIBUTING.md` names the same folders under text and code as
  `LICENSE` does.
