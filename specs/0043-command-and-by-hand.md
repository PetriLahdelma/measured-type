# Spec 0043: one command, a readable report and a guide by hand

Status: accepted 1 January 2027. Each requirement has an ID; the test that
proves it carries the same ID in its name (`tools/test/cli.test.js`).

## Why

Everything in this repository was addressed to a coding agent or to someone
who clones it. A person with a web page and no agent had to find the script,
install its packages and read a table of rule codes. The owner asked on
1 January 2027 for more use "for both users with AI and without it".

## Requirements

- **CL1** `measured-type <address or file>` audits the page with
  `page-audit.js`, writes `measured-type-report.html` (or `--out`) and prints
  the same findings as a short list. The report says for each finding what a
  reader notices, why it matters, where it is, what was measured and what to
  try. It has pictures of the page at 1280 and 375px and lists what was not
  checked. It gives no verdict and no severity codes: the groups are "Start
  here", "Worth tuning" and "Finishing touches". It passes the project's own
  audit with nothing above LOW. Exit code 0 when it is written, whatever was
  found; gating stays with `page-audit.js`.
- **CL2** Everything taken from the page is escaped in the report.
- **CL3** Every rule in the catalogue has a title and a reason in plain words,
  in `tools/plain.js`, without standards' names or codes.
- **CL4** An address works without `https://`. A file that exists is read as a
  file. A mistake is named in one line with exit code 2. A file that is not an
  earlier report is never replaced.
- **CL5** The command opens Playwright's Chromium, or else the Chrome or Edge
  on the computer, so most people download no browser.
- **CL6** The root `package.json` carries the command, so
  `npx github:PetriLahdelma/measured-type` runs it with nothing published. The
  package holds the MIT code only, besides the README and the licence files npm
  always packs. It stays `private` until the owner decides to publish it.
- **BH1** `docs/by-hand.md` gives the seven passes of `fine-tune.md`, in the
  same order, to a person: what to look for and what to change, with CSS or
  characters to copy. The README has a section for people without an agent.

Not in this spec: publishing to npm, a hosted page that checks an address, a
ready-made GitHub Action and pages behind a sign-in.
