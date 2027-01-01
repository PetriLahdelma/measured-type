// Spec 0027 (W) and spec 0038 (V): a README that shows the result first. Test names carry the spec IDs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const readme = () => read('README.md');
// Prose is what a reader reads: no fenced code, no HTML tags and no link or image targets.
const prose = (markdown) => markdown.replace(/```[\s\S]*?```/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\]\([^)]*\)/g, ']');
const words = (text) => text.split(/\s+/).filter((w) => /\w/.test(w)).length;
const docs = () => (fs.existsSync(path.join(ROOT, 'docs')) ? fs.readdirSync(path.join(ROOT, 'docs')).filter((f) => f.endsWith('.md')) : []);

// Relative links and image sources, Markdown and HTML, without anchors or URLs.
const relativeLinks = (markdown) => {
  const out = [];
  for (const m of markdown.matchAll(/\]\(([^)\s]+)\)/g)) out.push(m[1]);
  for (const m of markdown.matchAll(/\b(?:src|srcset|href)="([^"]+)"/g)) out.push(m[1]);
  return out.map((l) => l.split('#')[0]).filter((l) => l && !/^(https?:|mailto:|#)/.test(l));
};

test('W1 the README stays within 1,650 words outside code and HTML', () => {
  const n = words(prose(readme()));
  assert.ok(n <= 1650, `${n} words`);
});

test('V1 the install line and the before-and-after image come before the first section, and Install opens with the two commands', () => {
  const text = readme();
  const top = text.slice(0, text.indexOf('\n## '));
  assert.match(top, /npx skills add PetriLahdelma\/measured-type --skill measured-typography --agent claude-code -g/);
  assert.match(top, /src="docs\/images\/recipe-before-after\.png"/);
  assert.doesNotMatch(top, /\b(block|fail|fault|error)/i);
  const install = text.split('\n## Install\n')[1]?.split('\n## ')[0];
  assert.ok(install, 'no Install section');
  const firstBlock = /```bash\n([\s\S]*?)```/.exec(install);
  assert.ok(firstBlock, 'no bash block in Install');
  assert.match(firstBlock[1], /npx skills add PetriLahdelma\/measured-type --skill measured-typography --agent claude-code -g/);
  assert.match(firstBlock[1], /npm install && npx playwright install chromium/);
});

test('V2 the costs, the caveats, the paid work question and the zoom table are in docs/, and the README keeps the tie', () => {
  const when = read('docs/when-to-use.md');
  for (const re of [/\*\*Where it helps\.\*\*/, /\*\*What it costs\.\*\* 7% to 25% more tokens/, /\*\*When to skip it\.\*\*/, /26 of 26/, /## Can I use it in paid work\?/]) assert.match(when, re);
  const evidence = read('docs/evidence.md');
  assert.match(evidence, /zoom-200-light\.png/);
  assert.match(evidence, /\| Hero written with the skill \|/);
  assert.match(readme(), /a current model with a browser gets there on its own\. The recipe above\s+is a worked example, not one of the tests/);
});

test('V3 the README images are drawn from pages in the repository', () => {
  const { PAGES } = require('../readme-images.js');
  for (const page of Object.values(PAGES)) assert.ok(fs.existsSync(path.join(ROOT, page)), page);
  for (const name of ['recipe-before-after', 'recipe-details', 'article-before-after']) assert.ok(readme().includes(`docs/images/${name}.png`), name);
});

test('V4 Robert Bringhurst is credited before any other source', () => {
  const text = readme();
  const at = text.indexOf('Robert Bringhurst');
  assert.ok(at > 0 && at < text.indexOf('Richard Rutter') && at < text.indexOf('webtypography.net'));
});

test('V5 the recipe pair has the same words, typeface and colours', () => {
  const text = (name) => read(`examples/recipe/${name}.html`).replace(/^[\s\S]*<body>/, '').replace(/<\/t[dhr]>/g, ' ').replace(/<[^>]+>/g, '')
    .replace(/1\/2/g, '½').replace(/(\d)\s+½/g, '$1½').replace(/×/g, 'x').replace(/[“”"’'–-]/g, '').replace(/\s+/g, ' ').trim();
  assert.equal(text('after'), text('before'));
  const css = (name) => read(`examples/recipe/${name}.css`);
  const all = (name, re) => [...new Set(css(name).match(re))].sort();
  assert.deepEqual(all('after', /#[0-9a-f]{6}\b/g), all('before', /#[0-9a-f]{6}\b/g));
  assert.deepEqual(all('after', /font-family: [^;]+;/g), all('before', /font-family: [^;]+;/g));
});

test('V6 the seven badges sit in one row between the banner and the opening line, each once', () => {
  const text = readme();
  const row = text.slice(text.indexOf('</h1>'), text.indexOf('**Fine-tuning'));
  const badges = [
    'img.shields.io/badge/agent_skill', 'www.skills.sh/b/PetriLahdelma/measured-type', 'img.shields.io/badge/evals',
    'img.shields.io/badge/license', 'img.shields.io/github/last-commit/', 'img.shields.io/github/stars/', 'clones.json',
  ];
  for (const badge of badges) {
    assert.ok(row.includes(badge), `${badge} is not in the row`);
    assert.equal(text.split(badge).length, 2, `${badge} is not there exactly once`);
  }
  assert.match(row, /skills\.sh\/petrilahdelma\/measured-type\/measured-typography\)/);
});

test('W3 every docs page is linked from the README and every relative link resolves', () => {
  const text = readme();
  assert.ok(docs().length >= 3, `only ${docs().length} docs pages`);
  for (const f of docs()) assert.ok(text.includes(`docs/${f}`), `README does not link docs/${f}`);
  const check = (file, base) => {
    for (const link of relativeLinks(read(file))) {
      const target = path.resolve(path.join(ROOT, base), link);
      assert.ok(fs.existsSync(target), `${file}: ${link} does not resolve`);
    }
  };
  check('README.md', '.');
  for (const f of docs()) check(path.join('docs', f), 'docs');
});

test('W4 nothing moved out of the README is lost: the evidence, proofs, reference, scripts, Rhythmguard and identity are in docs/', () => {
  const all = docs().map((f) => read(path.join('docs', f))).join('\n');
  for (const needle of [
    'Spec 0017', 'Spec 0018', 'Triggering, real session', 'Plain-words description', 'How to read it',
    'measure-66ch-light.png', 'SourceSerif4-Italic', 'before-after.png',
    'You are deciding', 'Choose a comfortable measure',
    '`page-audit.js`', '`fallback-metrics.py`', 'Reported by', 'reading-page-desktop.jpg',
  ]) {
    assert.ok(all.includes(needle), `docs/ does not contain ${needle}`);
  }
  const text = readme();
  for (const re of [/\/plugin install measured-typography@measured-type/, /python3 -m venv/, /MT_PYTHON/, /--agent codex/, /--agent cursor/]) assert.match(text, re);
});
