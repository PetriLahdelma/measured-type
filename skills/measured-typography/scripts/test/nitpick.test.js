// Spec 0044: the slips a typographer would nitpick. Test names carry the spec IDs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { chromium } = require('playwright');
const { PY, fontToolsReady, NO_FONTTOOLS } = require('./helpers.js');

const SCRIPTS = path.join(__dirname, '..');
const { textFindings, lint: lintSource } = require(path.join(SCRIPTS, 'lint-css.js'));
const { audit } = require(path.join(SCRIPTS, 'page-audit.js'));
const found = (text, rule) => textFindings(text).filter((f) => f.rule === rule).map((f) => f.measured);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-nitpick-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test('NP1 an opening quote used as an apostrophe is MT-QUOTES; a quotation that closes is not', () => {
  for (const text of ['Music of the ‘90s.', 'The class of ‘09 met.', 'Open ‘til late.', '‘Twas the night.', 'Let ‘em in.', 'It is only rock ‘n’ roll.', 'It is only rock  ‘n’\n  roll.', '(‘80s revival)']) {
    const hits = found(text, 'MT-QUOTES');
    assert.equal(hits.length, 1, `${text} ${JSON.stringify(hits)}`);
    assert.match(hits[0], /opening quote for an apostrophe/);
  }
  for (const text of [
    'Music of the ’90s.', 'Open ’til late.', 'They saw ‘12 Angry Men’ twice.', 'She said ‘til death do us part’ and left.',
    'A song called ‘90s’.', 'The ‘tilted’ letter.', 'The letter ‘n’ is narrow.', 'Watch the letter ‘n’ roll across the screen.', 'She likes ‘90s hits’ and little else.', 'The ‘90s revival’ is over.', 'Rule ‘1984 is a number’ holds.', 'The ‘empty’ set.',
  ]) assert.deepEqual(found(text, 'MT-QUOTES'), [], text);
  // Each block is read on its own: the closing quote of the next paragraph closes nothing here.
  assert.equal(found('The ‘90s.\u2029A ‘word’ here.', 'MT-QUOTES').length, 1);
});

test('NP2 º and ˚ for a degree sign are MT-PUNCT; an ordinal is not', () => {
  for (const text of ['Bake at 225 ºC.', 'It was 100ºF.', 'At 36,6ºC.', 'Keep at 4 ˚C.', 'Keep at 4\u00a0º C.', 'Bake at 225\n    ºC.', 'Bake at 225  ºC.']) {
    const hits = textFindings(text).filter((f) => f.rule === 'MT-PUNCT');
    assert.equal(hits.length, 1, text);
    assert.match(hits[0].fix, /U\+00B0/);
  }
  for (const text of ['Bake at 225 °C.', 'El 90º aniversario.', 'Vive en el 1.º C.', 'El 3º Curso.', 'Calle Mayor 5, 3ºC.', 'Calle Mayor 5, 3º C.', 'A 90° turn.', 'Serves 4\u2029º C']) assert.deepEqual(found(text, 'MT-PUNCT'), [], text);
});

test('NP1 NP2 the source lint reads the signs written as character references', () => {
  const lint = (html) => {
    const file = path.join(tmp, 'references.html');
    fs.writeFileSync(file, `<!doctype html><html lang="en"><body>${html}</body></html>`);
    return lintSource([file]).findings.map((f) => f.measured.split(':')[0]).sort();
  };
  const both = ['an ordinal sign for the degree sign', 'opening quote for an apostrophe'];
  assert.deepEqual(lint('<p>Music of the &lsquo;90s, at 225 &ordm;C.</p>'), both);
  assert.deepEqual(lint('<p>Music of the &#8216;90s, at 4&nbsp;&#xBA;C.</p>'), both);
  assert.deepEqual(lint('<p>Keep at 4&#160;&#730;C.</p>'), [both[0]]);
  assert.deepEqual(lint('<p>The &lsquo;90s revival&rsquo; at 225&nbsp;&deg;C.</p>'), []);
});

test('NP1 NP2 the rendered audit reports both in the text the reader gets', async () => {
  const file = path.join(tmp, 'page.html');
  fs.writeFileSync(file, '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title></head><body><p>Bread of the ‘90s, baked at 225 ºC.</p></body></html>');
  const browser = await chromium.launch();
  try {
    const { findings } = await audit(file, { browser });
    for (const re of [/^opening quote for an apostrophe: ‘90s/, /^an ordinal sign for the degree sign: 225 ºC/]) {
      const hits = findings.filter((f) => re.test(f.measured));
      assert.ok(hits.length === 1 && hits[0].severity === 'LOW', JSON.stringify(findings));
    }
  } finally { await browser.close(); }
});

test('NP3 every JavaScript tool answers --help and -h on standard output with exit 0', () => {
  for (const s of fs.readdirSync(SCRIPTS).filter((f) => f.endsWith('.js'))) {
    for (const flag of ['--help', '-h']) {
      const r = spawnSync(process.execPath, [path.join(SCRIPTS, s), flag], { encoding: 'utf8', cwd: tmp });
      assert.equal(r.status, 0, `${s} ${flag}: ${r.stderr}`);
      assert.match(r.stdout, new RegExp(`^usage: (node scripts/)?${s.replace('.', '\\.')} `), `${s} ${flag}`);
      assert.equal(r.stderr, '', `${s} ${flag}`);
    }
  }
});

test('RV1 --help after --baseline is the name of a property, and the page is checked', () => {
  const file = path.join(tmp, 'rv1.html');
  fs.writeFileSync(file, '<!doctype html><html lang="en"><title>t</title><style>p { font-size: 3vw }</style><p>Text</p></html>');
  const r = spawnSync(process.execPath, [path.join(SCRIPTS, 'page-audit.js'), file, '--lite', '--baseline', '--help'], { encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /MT-ZOOM-VW/);
});

test('NP3 the font scripts answer --help too', { skip: !fontToolsReady() && NO_FONTTOOLS }, () => {
  for (const s of fs.readdirSync(SCRIPTS).filter((f) => f.endsWith('.py'))) {
    const r = spawnSync(PY, [path.join(SCRIPTS, s), '--help'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^usage: /);
  }
});

test('NP4 fine-tune.md says how to nitpick, and SKILL.md sends that request there', () => {
  const ref = fs.readFileSync(path.join(SCRIPTS, '..', 'references', 'fine-tune.md'), 'utf8');
  assert.match(ref, /^## When the request is to nitpick$/m);
  assert.match(fs.readFileSync(path.join(SCRIPTS, '..', 'SKILL.md'), 'utf8'), /“nitpick”/);
});
