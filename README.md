<h1><picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/brand/readme-header-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset=".github/brand/readme-header-light.svg">
  <img alt="Measured Type. Type, with proof. An agent skill for considered web typography." src=".github/brand/readme-header-light.svg" width="100%">
</picture></h1>

[![Agent skill: skills CLI, Claude Code and gh skill](https://img.shields.io/badge/agent_skill-skills_CLI%2C_Claude_Code_and_gh_skill-20211F)](skills/measured-typography/SKILL.md)
[![skills.sh installs](https://www.skills.sh/b/PetriLahdelma/measured-type)](https://www.skills.sh/petrilahdelma/measured-type/measured-typography)
[![Evals: 5 development, 5 held-out and 6 head-to-head cases](https://img.shields.io/badge/evals-5_dev_%2B_5_held--out_%2B_6_head--to--head-B33A32)](#evidence)
[![License: CC BY-NC 4.0 text, MIT code](https://img.shields.io/badge/license-CC_BY--NC_4.0_text%2C_MIT_code-61645E)](LICENSE)
[![Last commit](https://img.shields.io/github/last-commit/PetriLahdelma/measured-type?color=61645E)](https://github.com/PetriLahdelma/measured-type/commits/main)
[![GitHub stars](https://img.shields.io/github/stars/PetriLahdelma/measured-type?style=flat&color=61645E)](https://github.com/PetriLahdelma/measured-type/stargazers)
[![Git clones since launch](https://img.shields.io/endpoint?url=https%3A%2F%2Fgist.githubusercontent.com%2FPetriLahdelma%2F8f94b2f1820082384e15ae2d97710060%2Fraw%2Fclones.json)](https://gist.github.com/PetriLahdelma/8f94b2f1820082384e15ae2d97710060)

**Fine-tuning for the type on your pages.** Your agent builds the page. This
skill gives it a typographer’s finish: line length, leading, scale, spacing,
figures and punctuation. For Claude Code, Codex and Cursor.

```bash
npx skills add PetriLahdelma/measured-type --skill measured-typography --agent claude-code -g
```

<p><picture>
  <source media="(max-width: 600px)" srcset="docs/images/recipe-before-after-narrow.png">
  <img alt="A recipe page set twice in the same typeface, words and colours. Before, a decent page: a bold headline that breaks after “for a”, straight quotes, typed fractions and amounts in a ragged column. After: a larger, lighter headline in two even lines, a small caps label, curly quotes, real fractions, figures that sit in the sentence and amounts that line up." src="docs/images/recipe-before-after.png" width="100%">
</picture></p>

<sub>Same words, same typeface, same colours. The first was already a decent
page: the skill’s own audit approves both.
[Every change and the rule behind it](examples/recipe/).</sub>

**[Closer](#a-closer-look)**&emsp;[Try it](#try-it)&emsp;[Install](#install)&emsp;[How it works](#how-it-works)&emsp;[Docs](docs/)&emsp;[Credits](#credits)

## A closer look

<p><picture>
  <source media="(max-width: 600px)" srcset="docs/images/recipe-details-narrow.png">
  <img alt="Four details enlarged, before and after. Straight quotes become curly. 12-16 with a hyphen and 2 1/2 become an en dash and a real fraction. 1958 and 30 x 40 become oldstyle figures with a multiplication sign. Amounts in a column align at the end, with units in a column of their own." src="docs/images/recipe-details.png" width="100%">
</picture></p>

Nobody notices these one by one. Together they are why a page feels finished.

| It tunes | So that |
|---|---|
| Line length and leading | the eye finds the next line |
| Scale, weight and tracking | headlines hold together at any size and any zoom |
| Space above and below | a heading belongs to the text under it |
| Figures | numbers sit in a sentence and line up in a table |
| Quotes, dashes, fractions, hard spaces | the text looks typeset, not typed |
| Hyphenation, quotes and direction by language | the Finnish and the Arabic edition get the same care |

## Try it

> *Use measured-typography to fine-tune the typography on this page. Keep the typeface and the words.*

- *Make this article nicer to read.*
- *Set the body in Verdana, about 66 characters per line.*
- *The numbers in our pricing table look off.*
- *Build a type scale that still works at 200% zoom.*

Name the skill the first time. After that it loads on its own when you ask
about how words and numbers sit on a page.

Did it get your page wrong?
[Report it](https://github.com/PetriLahdelma/measured-type/issues/new?template=1-wrong-result.yml).

## Without an agent

One command opens a page, measures its type and writes a report in plain
words: what to refine first, why it matters and what to change. It needs
[Node](https://nodejs.org) 20 or later and uses the Chrome you already have.

```bash
npx github:PetriLahdelma/measured-type https://example.com
```

Prefer to do it yourself? [Tune a page by hand in seven steps](docs/by-hand.md),
with the CSS to copy.

## Tuned by measuring

<p>
<img alt="The same article at a 1280px window. With template defaults it runs 160 characters per line. Set with Measured Type it runs 65." src="docs/images/article-before-after.png" width="100%">
</p>

<sub>An article on template defaults, then [set with the skill](examples/editorial/).</sub>

Good type is judged by eye, but the eye likes a number. Ask for 66 characters
per line with `66ch` and Verdana gives you 81, because `1ch` is the width of a
zero and a zero is wider than most letters. The skill counts the lines your
browser draws, then solves for the width that gives 66.

## How it works

1. **Decide with the rules.** Robert Bringhurst’s
   [*The Elements of Typographic Style*](https://www.amazon.com/dp/0881792128),
   in CSS that ships today and numbered so a review can cite `§2.1.2`.
2. **Measure in a real browser.** [Scripts](docs/tools.md) count characters,
   check what the font file really contains and test zoom to 500%.
3. **Judge the result.** A [taste reference](skills/measured-typography/references/taste.md)
   covers what no rule settles: pairing, hierarchy and restraint.

Fine-tuning ends with [a before and after of your own page](docs/tools.md#what-each-script-does)
and a check that every word was kept.

There is an audit too, for when you want one: every finding with a measured
value and the CSS for it. The linter can check a pull request with nothing to
install:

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
browser download is about 150&nbsp;MB.

<details>
<summary><b>Claude Code plugin, Codex, Cursor, GitHub CLI and the font scripts</b></summary>

Or as a Claude Code plugin from this repository’s marketplace (it installs the
pinned Playwright package; add the browser as above):

```
/plugin marketplace add PetriLahdelma/measured-type
/plugin install measured-typography@measured-type
```

Installed it as `measured-type` before 10 November 2026? Run the install line once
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

We tested the skill against the same model without it and
[published every run](docs/evidence.md), ties included. Asked to build a fluid
headline between two set sizes that still grows under zoom, all 10 held-out
runs with the skill met the brief and none of the 10 without it did. On other
tasks a current model with a browser gets there on its own. The recipe above
is a worked example, not one of the tests.
[When to use it, what it costs and when to skip it](docs/when-to-use.md).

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
