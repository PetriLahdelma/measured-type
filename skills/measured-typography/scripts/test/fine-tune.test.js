// Spec 0039: the fine-tune pass, and a before and after of the reader's own page. Test names carry the spec IDs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, spawn } = require('node:child_process');
const { EXAMPLES, serveFolder } = require('./helpers.js');

const SKILL = path.join(__dirname, '..', '..');
const SCRIPT = path.join(__dirname, '..', 'before-after.js');
const { compareWords } = require(SCRIPT);
const { audit } = require('../page-audit.js');
const read = (p) => fs.readFileSync(path.join(SKILL, p), 'utf8');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-before-after-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
let n = 0;
const folder = () => { const d = path.join(tmp, `case-${n++}`); fs.mkdirSync(d); return d; };
const page = (body, css = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><style>body { font: 1rem/1.5 Georgia, serif; } ${css}</style></head><body>${body}</body></html>`;
const run = (cwd, args, env = {}) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ...env } });
// Records one page, swaps in the other and compares, as an agent editing a page does.
function pair(before, after, { first = [], second = [] } = {}) {
  const dir = folder();
  const file = path.join(dir, 'page.html');
  fs.writeFileSync(file, before);
  const b = run(dir, ['before', 'page.html', ...first]);
  assert.equal(b.status, 0, b.stderr);
  fs.writeFileSync(file, after);
  return { dir, b, a: run(dir, ['after', 'page.html', ...second]) };
}
const pngSize = (file) => { const b = fs.readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

test('FT1 SKILL.md opens its workflows with the fine-tune pass and keeps what the README promises to keep', () => {
  const skill = read('SKILL.md');
  const heads = [...skill.matchAll(/^### (.+)$/gm)].map((m) => m[1]);
  assert.equal(heads[0], 'Fine-tuning a page that already works');
  const at = skill.indexOf(`### ${heads[0]}`);
  const body = skill.slice(at, skill.indexOf(`### ${heads[1]}`)).replace(/\s+/g, ' ');
  for (const re of [/typeface/, /words/, /colours/, /before-after\.js before/, /before-after\.js after/, /references\/fine-tune\.md/]) assert.match(body, re);
});

test('FT2 the passes come in order, with when to stop and what to report, and no verdict', () => {
  const text = read('references/fine-tune.md');
  const order = ['Line length and leading', 'Scale and weight', 'Space', 'Figures', 'Punctuation and hard spaces', "The font's own forms", 'Line breaks'];
  let last = -1;
  for (const name of order) {
    const at = text.search(new RegExp(`^### \\d\\. ${name}$`, 'm'));
    assert.ok(at > last, `"${name}" is missing or out of order`);
    last = at;
  }
  for (const h of ['## When to leave it alone', '## The report']) assert.ok(text.includes(h), h);
  assert.doesNotMatch(text, /\bHIGH\b|\bMEDIUM\b|\bBlock\b/);
});

const kept = [
  ['straight quotes', `"pulla", it's`, '“pulla”, it’s'],
  ['a range', '12-16 buns', '12–16 buns'],
  ['a spaced range', '12 - 16 buns', '12–16 buns'],
  ['a spaced dash', 'rest - then bake', 'rest – then bake'],
  ['two hyphens', 'rest -- then bake', 'rest—then bake'],
  ['a minus sign', 'at -12 degrees', 'at −12 degrees'],
  ['a multiplication sign', 'a 30 x 40 tin, 4x4', 'a 30 × 40 tin, 4×4'],
  ['a fraction', '2 1/2 cups', '2½ cups'],
  ['a fraction slash', '3/8 cup', '3⁄8 cup'],
  ['a unit', '225°C, 500g and 29€', '225 °C, 500 g and 29 €'],
  ['an ellipsis', 'wait...', 'wait…'],
  ['a soft hyphen', 'typography', 'typo\u00adgraphy'],
  ['a hair space', 'W.B. Yeats', 'W.\u200aB. Yeats'],
  ['symbols', '(c) 2026 Acme(TM)', '© 2026 Acme™'],
  ['raised digits', '40 m2', '40 m²'],
  ['composed accents', 'cafe\u0301', 'caf\u00e9'],
  ['a possessive', "the cats' bowls", 'the cats’ bowls'],
  ['single quotes for double', "the 'cats' and 'dogs' here", 'the “cats” and “dogs” here'],
  ['a minus between operands', 'x - 12 and n-1', 'x − 12 and n − 1'],
  ['a closed dash before a number', 'rest--12 minutes', 'rest – 12 minutes'],
  ['a number split by markup', '1.50 €', '1\u2064.50\u2064 €'],
  ['spans a stylesheet set apart', '\u2064Fresh\u2064\u2064buns\u2064', 'Fresh buns'],
];
for (const [name, before, after] of kept) {
  test(`BA3 ${name}: only the typography changed, so the words are kept`, () => {
    const r = compareWords(before, after);
    assert.deepEqual(r.changes, [], JSON.stringify(r.changes));
  });
}

const changed = [
  ['a dropped word', 'Let the dough rest', 'Let dough rest'],
  ['an added word', 'Let it rest', 'Let it rest well'],
  ['a replaced word', 'Bake at once', 'Cook at once'],
  ['a digit', '225 °C', '220 °C'],
  ['a lost minus', 'at -12 degrees', 'at 12 degrees'],
  ['a lost decimal point', '1.5 kg', '15 kg'],
  ['a decimal comma', '1.5 kg', '1,5 kg'],
  ['a lost apostrophe', "it's ready", 'its ready'],
  ['a joined range', '12-16 buns', '1216 buns'],
  ['a joined compound', 're-sign it', 'resign it'],
  ['a raised digit set flat into a number', '10²', '102'],
  ['a lost currency', '29 €', '29'],
  ['a lost percent sign', '5 %', '5'],
  ['swapped words', 'salt and sugar', 'sugar and salt'],
  ['a lost possessive', "The cats' bowls.", 'The cats bowls.'],
  ['a lost spaced minus', 'x − 12', 'x 12'],
  ['a decimal mark in its own element', '1\u2064.\u20645', '1\u2064,\u20645'],
  ['two words joined beside an element', 'We are now here.', 'We are \u2064nowhere\u2064.'],
];
for (const [name, before, after] of changed) {
  test(`BA4 ${name} is reported`, () => assert.ok(compareWords(before, after).changes.length > 0));
}

test('BA4 a change says where it is, and a change of case is listed apart', () => {
  const r = compareWords('Mix the flour. Let the dough rest for an hour.', 'Mix the flour. Let the dough sit for an hour.');
  assert.deepEqual(r.changes, [{ after: 'let the dough', gone: 'rest', added: 'sit' }]);
  const c = compareWords('ABOUT us', 'About us');
  assert.deepEqual([c.changes, c.caseOnly], [[], ['ABOUT > About']]);
});

test('BA4 long texts with little or everything changed are compared in reasonable time', () => {
  const text = (word) => Array.from({ length: 20000 }, (_, i) => `${word}${String.fromCharCode(97 + (i % 26))}`).join(' ');
  const long = text('a');
  assert.equal(compareWords(long, long.replace('ab ac', 'ab zz ac')).changes.length, 1);
  const t0 = Date.now();
  assert.ok(compareWords(long, text('b')).changes.length > 0);
  assert.ok(Date.now() - t0 < 5000, `${Date.now() - t0}ms`);
});

test('BA1 before writes the record, two pictures and a .gitignore, and nothing beside them', () => {
  const dir = folder();
  fs.writeFileSync(path.join(dir, 'page.html'), page('<p>Let the dough rest.</p>'));
  const r = run(dir, ['before', 'page.html']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['.measured-type', 'page.html']);
  assert.deepEqual(fs.readdirSync(path.join(dir, '.measured-type')).sort(), ['.gitignore', 'before-1280.png', 'before-375.png', 'before.json']);
  assert.equal(fs.readFileSync(path.join(dir, '.measured-type', '.gitignore'), 'utf8'), '*\n');
});

test('BA2 a record is not replaced by accident, and after needs one', () => {
  const dir = folder();
  const file = path.join(dir, 'page.html');
  fs.writeFileSync(file, page('<p>First words.</p>'));
  const none = run(dir, ['after', 'page.html']);
  assert.equal(none.status, 2);
  assert.match(none.stderr, /before-after\.js before/);
  assert.equal(run(dir, ['before', 'page.html']).status, 0);
  fs.writeFileSync(file, page('<p>Second words.</p>'));
  const again = run(dir, ['before', 'page.html']);
  assert.equal(again.status, 2);
  assert.match(again.stderr, /--replace/);
  assert.match(fs.readFileSync(path.join(dir, '.measured-type', 'before.json'), 'utf8'), /First/);
  assert.equal(run(dir, ['before', 'page.html', '--replace']).status, 0);
  assert.match(fs.readFileSync(path.join(dir, '.measured-type', 'before.json'), 'utf8'), /Second/);
});

test('BA3 BA7 a page with only its typography changed passes and gets a sheet and a picture', async () => {
  const { dir, a } = pair(
    page('<h1>Buns</h1><p>Bake 12-16 "pulla" at 225°C.</p><table><tr><td>500 g</td><td>flour</td></tr></table>'),
    page('<h1>Bu<b>ns</b></h1><p>Bake 12–16 “pulla” at 225 °C.</p><table><tr><td>500</td><td>g</td><td>flour</td></tr></table>', 'h1 { font-size: 3rem; }'),
  );
  assert.equal(a.status, 0, a.stdout + a.stderr);
  assert.match(a.stdout, /Words: all \d+ kept/);
  const out = path.join(dir, '.measured-type');
  const sheet = fs.readFileSync(path.join(out, 'before-after.html'), 'utf8');
  for (const img of ['before-1280.png', 'after-1280.png', 'before-375.png', 'after-375.png']) {
    assert.ok(sheet.includes(`src="${img}"`), img);
    assert.ok(fs.existsSync(path.join(out, img)), img);
  }
  assert.ok(pngSize(path.join(out, 'before-after.png'))[0] >= 1600);
  const r = await audit(path.join(out, 'before-after.html'));
  assert.deepEqual(r.findings.filter((f) => f.severity !== 'LOW'), []);
});

test('BA4 BA5 a word lost from hidden text fails with its place', () => {
  const { a } = pair(
    page('<p>Seen.</p><details><summary>More</summary><p>Keep the cardamom dry.</p></details>'),
    page('<p>Seen.</p><details><summary>More</summary><p>Keep the dry.</p></details>'),
  );
  assert.equal(a.status, 1, a.stderr);
  assert.match(a.stdout, /cardamom/);
  assert.match(a.stdout, /keep the/);
});

test('BA5 what cannot be read is named only when the page has it, and a page without text is an error', () => {
  const extra = `<p class="g">Seen.</p><iframe srcdoc="<p>framed</p>"></iframe><x-a></x-a><script>document.querySelector('x-a').attachShadow({ mode: 'open' }).innerHTML = '<p>shadow</p>';</script>`;
  const html = page(extra, '.g::before { content: "Note"; }');
  const { a } = pair(html, html);
  assert.equal(a.status, 0, a.stderr);
  assert.match(a.stdout, /Not verified: .*stylesheet.*frame.*shadow/);
  const plain = pair(page('<p>Seen.</p>'), page('<p>Seen.</p>'));
  assert.doesNotMatch(plain.a.stdout, /Not verified/);
  const dir = folder();
  fs.writeFileSync(path.join(dir, 'page.html'), page('<img alt="">'));
  const empty = run(dir, ['before', 'page.html']);
  assert.equal(empty.status, 2);
  assert.match(empty.stderr, /no text/);
});

test('BA5 closed shadow roots and text that starts with a counter are named', () => {
  const shadow = page(`<p>Seen.</p><x-a></x-a><x-b><template shadowrootmode="closed"><p>declared</p></template></x-b><script>document.querySelector('x-a').attachShadow({ mode: 'closed' }).innerHTML = '<p>shadow</p>';</script>`);
  assert.match(pair(shadow, shadow).a.stdout, /Not verified: text in shadow roots/);
  const counter = page('<p>Seen.</p>', 'p { counter-increment: n; } p::before { content: counter(n) ". "; }');
  assert.match(pair(counter, counter).a.stdout, /Not verified: .*stylesheet/);
  const bare = page('<p>Seen.</p><input value="x">', 'p::before { content: ""; } p::after { content: url("data:image/gif;base64,R0lGODlhAQABAAAAACw=") / "Alt"; }');
  assert.doesNotMatch(pair(bare, bare).a.stdout, /Not verified/);
});

test('BA4 a word lost only at the phone width fails and names the width', () => {
  const html = (words) => page(`<p>Seen.</p><script>if (innerWidth < 600) document.body.insertAdjacentHTML('beforeend', '<p>${words}</p>');</script>`);
  const { a } = pair(html('Tap the cardamom.'), html('Tap the.'));
  assert.equal(a.status, 1, a.stdout + a.stderr);
  assert.match(a.stdout, /gone: cardamom, at 375px/);
  const both = pair(page('<p>Rest the dough.</p>'), page('<p>Rest dough.</p>'));
  assert.match(both.a.stdout, /1 place differs/);
});

test('BA1 BA2 a folder with other files is refused and left as it was; an empty one is used', () => {
  const dir = folder();
  fs.writeFileSync(path.join(dir, 'page.html'), page('<p>Words.</p>'));
  fs.mkdirSync(path.join(dir, 'mine'));
  fs.writeFileSync(path.join(dir, 'mine', 'before-after.html'), 'mine');
  const r = run(dir, ['before', 'page.html', '--out', 'mine']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /other files/);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'mine')), ['before-after.html']);
  assert.equal(fs.readFileSync(path.join(dir, 'mine', 'before-after.html'), 'utf8'), 'mine');
  fs.mkdirSync(path.join(dir, 'empty'));
  assert.equal(run(dir, ['before', 'page.html', '--out', 'empty']).status, 0);
  assert.ok(fs.existsSync(path.join(dir, 'empty', '.gitignore')));
  fs.writeFileSync(path.join(dir, 'empty', 'notes.txt'), 'mine');
  assert.equal(run(dir, ['before', 'page.html', '--out', 'empty', '--replace']).status, 2);
  assert.ok(fs.existsSync(path.join(dir, 'empty', 'notes.txt')));
  assert.deepEqual(fs.readdirSync(dir).sort(), ['empty', 'mine', 'page.html']);
});

test('BA2 --replace starts afresh, without the sheet of the earlier record', () => {
  const html = page('<p>Words.</p>');
  const { dir } = pair(html, html);
  assert.ok(fs.existsSync(path.join(dir, '.measured-type', 'before-after.html')));
  assert.equal(run(dir, ['before', 'page.html', '--replace']).status, 0);
  assert.deepEqual(fs.readdirSync(path.join(dir, '.measured-type')).sort(), ['.gitignore', 'before-1280.png', 'before-375.png', 'before.json']);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['.measured-type', 'page.html']);
});

test('BA6 a changed typeface is named, a new fallback behind the same face is not', () => {
  const css = (f) => `p { font-family: ${f}; }`;
  const swapped = pair(page('<p>Words.</p>', css('Georgia, serif')), page('<p>Words.</p>', css('Verdana, sans-serif')));
  assert.match(swapped.a.stdout, /Typefaces: changed.*Georgia.*Verdana/);
  const same = pair(page('<p>Words.</p>', css('Georgia, serif')), page('<p>Words.</p>', css('"Georgia", "Georgia fallback", serif')));
  assert.match(same.a.stdout, /Typefaces: the same \(Georgia\)/);
  const at = (wide, narrow) => page('<p>Words.</p>', `${css(wide)} @media (max-width: 600px) { ${css(narrow)} }`);
  const traded = pair(at('Georgia', 'Verdana'), at('Verdana', 'Georgia'));
  assert.match(traded.a.stdout, /Typefaces: changed at 1280px, before Georgia, after Verdana\nTypefaces: changed at 375px, before Verdana, after Georgia/);
});

test('BA7 --selector crops the pictures and after reuses it; a long page is cut and says so', () => {
  const html = page('<main style="width: 300px; height: 200px"><p>Small.</p></main><div style="height: 6000px"></div>');
  const { dir, a } = pair(html, html, { first: ['--selector', 'main'] });
  assert.equal(a.status, 0, a.stderr);
  const [w] = pngSize(path.join(dir, '.measured-type', 'before-1280.png'));
  assert.deepEqual([w, pngSize(path.join(dir, '.measured-type', 'after-1280.png'))[0]], [w, w]);
  assert.ok(w < 1000, `${w}px`);
  const long = pair(html, html);
  assert.match(fs.readFileSync(path.join(long.dir, '.measured-type', 'before-after.html'), 'utf8'), /first 4000px/);
  assert.equal(pngSize(path.join(long.dir, '.measured-type', 'before-1280.png'))[1], 8000);
});

test('BA8 usage errors exit 2 with a way on', async () => {
  const dir = folder();
  fs.writeFileSync(path.join(dir, 'page.html'), page('<p>Words.</p>'));
  for (const [args, re] of [
    [[], /usage/], [['page.html'], /usage/], [['before'], /usage/], [['before', 'page.html', '--nope'], /--nope/],
    [['before', 'page.html', '--out'], /--out/], [['before', 'gone.html'], /no such file/],
    [['before', 'page.html', '--selector', '.gone'], /matches nothing/], [['before', 'page.html', '--selector', '::('], /not a CSS selector/],
  ]) {
    const r = run(dir, args);
    assert.equal(r.status, 2, args.join(' '));
    assert.match(r.stderr, re, args.join(' '));
  }
  const bare = run(dir, ['before', 'page.html'], { MT_NO_PLAYWRIGHT: '1' });
  assert.equal(bare.status, 2);
  assert.match(bare.stderr, /npm install && npx playwright install chromium/);
  assert.ok(!fs.existsSync(path.join(dir, '.measured-type')), 'a failed run left a folder');
  const server = await serveFolder(dir);
  const child = spawn(process.execPath, [SCRIPT, 'before', `http://127.0.0.1:${server.address().port}/gone.html`], { cwd: dir });
  let err = '';
  child.stderr.on('data', (c) => { err += c; });
  const code = await new Promise((resolve) => child.on('close', resolve));
  server.close();
  assert.equal(code, 2);
  assert.match(err, /404/);
});

test('BA3 the recipe example keeps its words and its typeface', { skip: fs.existsSync(EXAMPLES) ? false : 'examples missing' }, () => {
  const dir = folder();
  assert.equal(run(dir, ['before', path.join(EXAMPLES, 'recipe', 'before.html'), '--selector', '.recipe']).status, 0);
  const a = run(dir, ['after', path.join(EXAMPLES, 'recipe', 'after.html')]);
  assert.equal(a.status, 0, a.stdout + a.stderr);
  assert.match(a.stdout, /Typefaces: the same \(Source Serif 4\)/);
});
