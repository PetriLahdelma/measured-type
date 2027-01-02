// Spec 0044: the house keeps its own rules. Test names carry the spec IDs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { checkText, isLive } = require('../prose-check.js');
const live = (text) => checkText(text, { live: true }).map((f) => f.rule);

test('HS1 a straight quote in live prose is an error; code, front matter and curly quotes are not', () => {
  assert.deepEqual(live('The skill\'s own "rules".\n'), ['straight-quote', 'straight-quote', 'straight-quote']);
  assert.deepEqual(live('The skill’s own “rules”.\n'), []);
  assert.deepEqual(live('Write `"word"` and `it\'s`.\n\n```js\nconst a = \'b\';\n```\n'), []);
  assert.deepEqual(live('Code that wraps, `content:\n"\\2022"`, is still code.\n'), []);
  assert.deepEqual(live('---\ndescription: say "typography"\n---\n\nText.\n'), []);
  assert.deepEqual(live('<img alt="The page\'s title" src="a.png">\n'), ['straight-quote'], 'alt text is prose, attribute quotes are not');
  assert.deepEqual(live('<source media="(prefers-color-scheme: dark)" srcset="a.svg">\n'), []);
  assert.deepEqual(live('Use ``"color"`` and ``a `b` "c"`` here.\n'), [], 'a code span may open with more than one backtick');
  assert.deepEqual(live('<img alt="Good" title="It\'s here" src="a.png">\n'), ['straight-quote'], 'every attribute that is read');
  assert.deepEqual(live('<img alt=\'It is gray\' src="a.png">\n'), ['spelling'], 'an attribute in single quotes');
  assert.deepEqual(live('<img\n  alt="A page"\n  src="https://example.com/gray.png">\n'), [], 'a tag over several lines');
  assert.deepEqual(checkText('<img\n  alt="It\'s a page"\n  src="a.png">\n', { live: true }).map((f) => [f.line, f.column]), [[2, 10]]);
  assert.deepEqual(live('If a < b, it\'s small\nand b > a.\n'), ['straight-quote'], 'a less-than sign opens no tag');
  assert.deepEqual(live('<a data-title="It\'s">x</a>\n'), [], 'another attribute whose name ends the same way');
  assert.deepEqual(live('---\r\ndescription: say "typography"\r\n---\r\n\r\nText.\r\n'), [], 'Windows line ends');
  assert.ok(checkText('It\'s.\n', { live: true }).every((f) => f.level === 'error'));
});

test('HS2 an American spelling is an error that names the British one; license and -ize stay', () => {
  const f = checkText('Gray text, centered, in one color.\n', { live: true });
  assert.deepEqual(f.map((x) => x.rule), ['spelling', 'spelling', 'spelling']);
  assert.ok(/grey/.test(f[0].message) && /centred/.test(f[1].message) && /colour/.test(f[2].message), JSON.stringify(f));
  const c = checkText('It was cataloged, she is cataloging, two catalogs.\n', { live: true }); // spec 0050 RV4
  assert.deepEqual(c.map((x) => x.message.split('here ')[1]), ['catalogued', 'cataloguing', 'catalogues']);
  assert.deepEqual(live('The license covers synthesized bold, grey text and a centred colour.\n'), []);
  assert.deepEqual(live('Use `color: gray` and `text-align: center`.\n'), []);
});

test('HS3 live documents are held to both, records to neither', () => {
  for (const f of ['README.md', 'CHANGELOG.md', 'docs/tools.md', 'evals/README.md', 'specs/0044-nitpick.md', 'specs/0101-later.md', 'skills/measured-typography/references/rules.md']) assert.ok(isLive(f), f);
  for (const f of ['specs/0001-measured-tools.md', 'specs/0043-command-and-by-hand.md', 'evals/results/h2h-1/README.md', 'evals/h2h-rtl/prompt.md']) assert.ok(!isLive(f), f);
  assert.deepEqual(checkText('It\'s gray.\n'), []);
});

test('HS4 the lists name every script, and the Node version matches the package', () => {
  const scripts = fs.readdirSync(path.join(ROOT, 'skills/measured-typography/scripts')).filter((f) => /\.(js|py)$/.test(f));
  for (const file of ['CONTRIBUTING.md', 'docs/tools.md', '.github/ISSUE_TEMPLATE/1-wrong-result.yml']) {
    for (const s of scripts) assert.ok(read(file).includes(s), `${file} does not name ${s}`);
  }
  const node = /(\d+)/.exec(JSON.parse(read('package.json')).engines.node)[1];
  assert.match(read('CONTRIBUTING.md'), new RegExp(`Node ${node} or later`));
});

test('HS5 the plain-words report uses typographic apostrophes', () => {
  for (const [id, words] of Object.entries(require('../plain.js'))) assert.doesNotMatch(words.join(' '), /['"]/, id);
});
