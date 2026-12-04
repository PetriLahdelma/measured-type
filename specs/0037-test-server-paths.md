# Spec 0037: test servers stay inside their folder

Status: accepted 4 December 2026. Each requirement has an ID; the test that
proves it carries the same ID in its name
(`skills/measured-typography/scripts/test/test-server.test.js`).

## Why

A scanner reported a path traversal in an archived eval script on 4 December
2026: it joined a decoded request path to its folder, so `/..%2F` read files
outside it. That script is a record of an eval run and stays as it was. The
same review found one server in the skill's own tests that serves files by
request path: the X8 test in `leftovers.test.js` joined `req.url` to its
folder, so a raw `/../` from a local client could leave it. It listens on
127.0.0.1 for a few seconds, so the risk is small, but a test the skill
ships should not hold the pattern a scanner flags.

## Requirements

- **TS1** `serveFolder(dir)` in `scripts/test/helpers.js` serves the files in
  one folder over HTTP on 127.0.0.1 and answers 404, without reading the
  file, for any request whose path resolves outside that folder, written
  plainly (`/../x`) or encoded (`/..%2Fx`), and for a path that is not valid
  percent-encoding.
- **TS2** No test in `scripts/test/` builds a file path from a request URL
  itself; tests that serve a folder use `serveFolder`.
