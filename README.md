<h1><picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/brand/readme-header-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset=".github/brand/readme-header-light.svg">
  <img alt="Measured Type. Type, with proof. An agent skill for considered web typography." src=".github/brand/readme-header-light.svg" width="100%">
</picture></h1>

**An agent skill that fixes the typography on your pages, then measures the
result in a real browser.** Line length, contrast, zoom, tables of numbers,
right-to-left. For Claude Code, Codex and Cursor.

```bash
npx skills add PetriLahdelma/measured-type --skill measured-typography --agent claude-code -g
```

<p>
<img alt="One prompt, Our ops dashboard is hard to scan and people misread it, fix it. Before, 9 blocking findings: a service name is cut off, status is a coloured dot with no word, digits do not line up and labels have a contrast of 3.45 to 1. After, no findings: names in full, status in words, numbers aligned at the end and darker labels." src="docs/images/dashboard-before-after.png" width="100%">
</p>

<sub>Screenshots of a [test page](evals/h2h-dashboard/files/dashboard.html) and
of what [one committed run](evals/results/h2h-2/runs/h2h-dashboard/epuilv/outputs/)
with the skill made of it. The counts are HIGH findings from the skill's own
[audit](docs/tools.md) of the whole page.</sub>

**[Try it](#try-it)**&emsp;[What it fixes](#what-it-fixes)&emsp;[Install](#install)&emsp;[Evidence](#evidence)&emsp;[Docs](docs/)&emsp;[Credits](#credits)

## Try it

Name the skill for a first task. After that it loads on its own when you ask
about how words and numbers sit on a page.

> *Use measured-typography to audit the typography in styles.css and fix the HIGH findings. Measure the line length in the browser.*

- *The numbers in our admin table don't line up.*
- *Set the article body in Verdana, about 66 characters per line.*
- *Build a type scale that still works at 200% zoom.*
- *Audit this stylesheet before the Arabic edition.*

## What it fixes

### Lines too long to read

<p>
<img alt="The same article at a 1280px window. With template defaults it runs 160 characters per line. Set with Measured Type it runs 65." src="docs/images/article-before-after.png" width="100%">
</p>

<sub>Template defaults, then the same words [set with the skill](examples/editorial/).</sub>

### `66ch` that isn't 66 characters

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/brand/measure-66ch-dark.png">
  <source media="(prefers-color-scheme: light)" srcset=".github/brand/measure-66ch-light.png">
  <img alt="Two paragraphs set at max-inline-size: 66ch and 16px. In Verdana the box is 671px wide and the full lines average 81 characters. In Source Serif 4 the box is 548px wide and the lines average 70 characters. 1ch is the width of the zero: 0.64em in Verdana, 0.52em in Source Serif 4." src=".github/brand/measure-66ch-light.png" width="100%">
</picture>
</p>

`1ch` is the width of a zero, and a zero is wider than most letters. The skill
counts the rendered lines, then solves for the width that gives the number you
asked for.

### And the rest

| You see | It does |
|---|---|
| Digits that don't line up in a table | Sets tabular figures, aligned at the end |
| Pale grey text | Finds the nearest shade of the same hue that passes WCAG |
| Headings that ignore browser zoom | Rebuilds the fluid size so it keeps growing |
| A page that scrolls sideways on a phone | Names the element that is too wide |
| Links marked by colour alone | Flags them |
| An Arabic or Hebrew edition | Turns text flow to logical CSS and leaves decoration alone |

Every finding has a rule id, a measured value and the CSS to fix it. What
could not be checked is listed, never passed in silence.

## How it works

1. **Decide with the rules.** Robert Bringhurst's
   [*The Elements of Typographic Style*](https://www.amazon.com/dp/0881792128),
   in CSS that ships today and numbered so a review can cite `§2.1.2`.
2. **Measure in a real browser.** [Scripts](docs/tools.md) count characters,
   test zoom to 500% and read contrast in light and dark.
3. **Report a verdict.** Approve or Block, with exit codes. The linter can gate
   a pull request with nothing to install:

```bash
node path/to/measured-typography/scripts/lint-css.js src --diff origin/main
```

Looking for one rule? Start from [the decision you are making](docs/reference.md).

## Install

Two commands: the skill into Claude Code, then the measuring scripts.

```bash
npx skills add PetriLahdelma/measured-type --skill measured-typography --agent claude-code -g
cd ~/.claude/skills/measured-typography && npm install && npx playwright install chromium
```

The second line is optional: without it the skill advises and lints. The
browser download is about 150 MB.

<details>
<summary><b>Claude Code plugin, Codex, Cursor, GitHub CLI and the font scripts</b></summary>

Or as a Claude Code plugin from this repository's marketplace (it installs the
pinned Playwright package; add the browser as above):

```
/plugin marketplace add PetriLahdelma/measured-type
/plugin install measured-typography@measured-type
```

Installed it as `measured-type` before 10 November? Run the install line once
to move it.

The same line installs it for Codex and Cursor; the GitHub CLI route is
`gh skill install PetriLahdelma/measured-type measured-typography` (preview):

```bash
npx skills add PetriLahdelma/measured-type --skill measured-typography --agent codex -g
npx skills add PetriLahdelma/measured-type --skill measured-typography --agent cursor -g
```

The font scripts need fontTools in a Python of their own, because current
Pythons refuse a bare `pip install`; the tests read `MT_PYTHON`:

```bash
python3 -m venv ~/.venvs/measured-type
~/.venvs/measured-type/bin/pip install fonttools brotli
export MT_PYTHON=~/.venvs/measured-type/bin/python
```

Check the install with `npm test` in the skill folder (about a minute, in
headless Chromium; an installed copy skips the tests whose fonts live only in
this repository and says so). Leave out `-g` to install into one project, or
copy `skills/measured-typography` from a clone into `~/.claude/skills/`.

</details>

## Evidence

We ran the audit on [100 public pages](evals/results/0029/). Contrast failed on
59 of them, 31 scrolled sideways at 320px, and three in five of the pages whose
lines could be measured ran past 75 characters.

We also tested the skill against the same model without it, and
[published every run](docs/evidence.md), ties included. Asked to build a fluid
headline between two set sizes that still grows under zoom, all 10 held-out
runs with the skill met the brief and none of the 10 without it did. On other
tasks, the dashboard above among them, a current model with a browser gets
there on its own. [When to use it, what it costs and when to skip it](docs/when-to-use.md).

## Pairs with Rhythmguard

[**Rhythmguard**](https://github.com/PetriLahdelma/stylelint-plugin-rhythmguard),
a Stylelint plugin by the same author, keeps spacing and type sizes on your
scale. Measured Type decides whether the scale reads well.
[How they fit together](docs/tools.md#pairs-with-rhythmguard).

## Contributing

A page it got wrong is the best contribution:
[report it](https://github.com/PetriLahdelma/measured-type/issues/new?template=1-wrong-result.yml).
See [CONTRIBUTING.md](CONTRIBUTING.md), the [Code of Conduct](CODE_OF_CONDUCT.md),
[SECURITY.md](SECURITY.md) and the [changelog](CHANGELOG.md). Questions go to
[Discussions](https://github.com/PetriLahdelma/measured-type/discussions).

[![Git clones since launch](https://img.shields.io/endpoint?url=https%3A%2F%2Fgist.githubusercontent.com%2FPetriLahdelma%2F8f94b2f1820082384e15ae2d97710060%2Fraw%2Fclones.json)](https://gist.github.com/PetriLahdelma/8f94b2f1820082384e15ae2d97710060)

## Support Measured Type

<img align="right" alt="Measured Type app icon: a paper-coloured lowercase m above a measure rule on a rounded red tile." src=".github/brand/app-icon.svg" width="96">

Measured Type is free to use; if it saves you time, optional sponsorship helps
keep it measured and maintained. The identity and its artwork:
[docs/identity.md](docs/identity.md).

[![Sponsor on GitHub](https://img.shields.io/badge/Sponsor_on_GitHub-BF3989?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/PetriLahdelma)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy_Me_a_Coffee-FFDD00?logo=buymeacoffee&logoColor=000000)](https://buymeacoffee.com/petrilahdey)

## Credits

The rules follow [*The Elements of Typographic Style*](https://www.amazon.com/dp/0881792128)
by **Robert Bringhurst**, and their order follows
[webtypography.net](https://webtypography.net) by **Richard Rutter**. They are
paraphrased, with the CSS rewritten for current browsers. If this skill is
useful to you, buy the book.

Measured Type is an independent project. It is not affiliated with, endorsed
by or sponsored by Robert Bringhurst, Richard Rutter, webtypography.net, Matej
Latin, Ina Saltz or the publishers of their books; their names appear only to
credit the sources.

## License

Scripts are MIT. Text (SKILL.md, references and eval prose) is
[CC BY-NC 4.0](LICENSE), because it adapts webtypography.net, which is
published under that license. Whether paid client work may use the text is
[not settled](docs/when-to-use.md#can-i-use-it-in-paid-work). The test fonts
are under the SIL Open Font License. The Measured Type name and the artwork in
`.github/brand/` are not licensed for other use.
