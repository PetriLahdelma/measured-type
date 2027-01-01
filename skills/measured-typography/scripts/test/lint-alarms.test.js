// Specs 0048 and 0049: false alarms and misses of the linter, and input made to slow it down.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { lint, textFindings } = require('../lint-css.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-alarms-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
const write = (ext, text) => { const f = path.join(dir, `f${n++}.${ext}`); fs.writeFileSync(f, text); return f; };
const css = (text, ext = 'css') => lint([write(ext, text)]);
const rules = (r) => r.findings.map((f) => f.rule);
const has = (r, rule) => rules(r).includes(rule);
const said = (text, what) => textFindings(text).filter((f) => f.measured.startsWith(what)).map((f) => f.measured);

test('LA1 a viewport length for a box is not a text size, whatever its name holds', () => {
  for (const name of ['--grid_adapt_mixin-viewport_context', '--hero-height', '--container-size', '--title-gap', '--heroHeight', '--text-width']) {
    assert.deepEqual(rules(css(`:root { ${name}: 100vw }`)), [], name);
  }
  assert.deepEqual(rules(css(':root { --step-4: 5vw } section { padding: var(--step-4) }')), []);
});

test('LA1 a text size is still found, by name or by use', () => {
  for (const name of ['--font-size-hero', '--step-4', '--text-xl', '--h1', '--fontSizeHero', '--size-5']) {
    assert.deepEqual(rules(css(`:root { ${name}: 5vw }`)), ['MT-ZOOM-VW'], name);
  }
  assert.deepEqual(rules(css(':root { --step-4: 5vw } section { padding: var(--step-4) } h1 { font-size: var(--step-4) }')), ['MT-ZOOM-VW']);
  assert.deepEqual(rules(css(':root { --step-4: 5vw; --big: var(--step-4) } section { padding: var(--step-4) } h1 { font-size: var(--big) }')), ['MT-ZOOM-VW', 'MT-ZOOM-VW']);
  assert.deepEqual(rules(css(':root { --container-size: 5vw } h1 { font-size: var(--container-size) }')), ['MT-ZOOM-VW']);
});

test('LA2 a name that only contains a reading word is not reading text', () => {
  for (const sel of ['.copyright', '.copy-button', '.postcode', '.docked', '.post-icon', '.contentious']) assert.deepEqual(rules(css(`${sel} { font-size: 12px }`)), [], sel);
  for (const sel of ['.post-content', '.docs', '.copy', '.entry p', '.article .copy', 'body']) assert.deepEqual(rules(css(`${sel} { font-size: 14px }`)), ['MT-FONT-PX'], sel);
  assert.deepEqual(rules(css('const PostContent = styled.div`font-size: 14px;`; const a = { bodyCopy: { fontSize: "14px" } };', 'js')), ['MT-FONT-PX']);
});

test('LA2 a note marker with no line height of its own is right', () => {
  assert.deepEqual(rules(css('.content sup, .content sub { line-height: 0 } .prose a sup.ref { line-height: 0 }')), []);
  assert.deepEqual(rules(css('.content sup, .content p { line-height: 1 }')), ['MT-LH-TIGHT']);
});

test('LA3 the font shorthand is read for its size and line height', () => {
  assert.deepEqual(rules(css('body { font: 14px/1.1 Georgia, serif }')), ['MT-FONT-PX', 'MT-LH-TIGHT']);
  assert.deepEqual(rules(css('html { font: normal 400 15px/1.5 Georgia, serif }')), ['MT-ROOT-PX']);
  assert.deepEqual(rules(css('.a { font: italic 1rem/24px Georgia, serif }')), ['MT-LH-LENGTH']);
  assert.deepEqual(rules(css('h1 { font: 700 5vw/1.1 Georgia, serif }')), ['MT-ZOOM-VW']);
  assert.deepEqual(rules(css('h1 { font: 700 calc(2vw + 1px)/1.1 Georgia, serif }')), ['MT-ZOOM-VW']);
  assert.match(css('body { font: 14px/1.5 Georgia, serif }').findings[0].measured, /^body \{ font: 14px\/1\.5 georgia, serif \}$/i);
});

test('LA3 a font shorthand with tokens is read through them, and a fluid token is reported once', () => {
  const r = css(':root { --b: 14px; --f: Georgia } body { font: var(--b)/1.5 var(--f) }');
  assert.deepEqual(rules(r), ['MT-FONT-PX']);
  assert.match(r.findings[0].measured, /--b: 14px/);
  assert.deepEqual(rules(css(':root { --font-size-hero: 5vw } h1 { font: 700 var(--font-size-hero)/1.1 Georgia }')), ['MT-ZOOM-VW']);
  assert.match(css('body { font: var(--nowhere) }').notVerified.join(' '), /1 declaration/);
});

test('LA3 a sound or keyword shorthand stays clean', () => {
  for (const v of ['inherit', 'caption', '100%/1.5 Georgia, serif', '400 1rem/1.5 "Font 12px", serif', 'italic 1.125rem Georgia']) assert.deepEqual(rules(css(`body { font: ${v} }`)), [], v);
});

test('LA4 an icon font may hide its text while it loads', () => {
  const face = (name, more) => `@font-face { font-family: ${name}; src: url(a.woff2); ${more} }`;
  for (const name of ['"Font Awesome 6 Free"', '"bootstrap-icons"', '"Material Symbols Outlined"', 'icomoon']) {
    assert.deepEqual(rules(css(face(name, 'font-display: block'))), [], name);
    assert.deepEqual(rules(css(face(name, ''))), [], name);
  }
  for (const name of ['PrimeIcons', 'Ionicons', 'ElementIcon', 'octicon', '"Brand Icon"']) assert.deepEqual(rules(css(face(name, ''))), [], name);
  for (const name of ['Lexicon', 'Rubicon', '"Silicon Text"']) assert.deepEqual(rules(css(face(name, ''))), ['MT-FONT-DISPLAY'], name);
  assert.deepEqual(rules(css(face('Inter', 'font-display: block'))), ['MT-FONT-DISPLAY']);
  assert.deepEqual(rules(css(face('"Noto Sans Symbols"', ''))), ['MT-FONT-DISPLAY']);
});

test('LA5 figures in a name are not a range or a product', () => {
  for (const t of ['ISO-8859-1', 'iso_8859-1', 'iso 8859-1', 'IEEE Std 1003.1-1990', 'call 555-123-4567', 'from 2019-05']) assert.deepEqual(said(t, 'hyphen in'), [], t);
  for (const t of ['the 680x0 family', 'an 80x86 chip', 'the 80x87']) assert.deepEqual(said(t, 'x for'), [], t);
  assert.deepEqual(said('pages 12-15, 2.5-3.5 hours, 1,000-2,000 people', 'hyphen in').map((s) => s.split(': ')[1]), ['12-15', '2.5-3.5', '1,000-2,000']);
  assert.equal(said('a 1920x1080 screen and 80x60 cm', 'x for').length, 2);
});

test('LA6 a spaced hyphen between words of a sentence is a dash', () => {
  assert.equal(said('It was late - very late - when he came.', 'a spaced hyphen').length, 2);
  assert.match(said('Open it now - it is late.', 'a spaced hyphen')[0], /it now - it is$/);
  assert.equal(said('He said “stop it” - and then he\u00A0left.', 'a spaced hyphen').length, 1);
  assert.equal(said('It was late -\n   very late, he said.', 'a spaced hyphen').length, 1);
});

test('LA6 a hyphen that is no dash stays clean', () => {
  for (const t of [
    'Shopping:\n- milk and eggs.\n- bread and butter.', // list bullets
    'Getting started - Measured Type', 'Opening hours - the library', // titles
    'The answer is a - b.', 'Take total - tax.', 'Then x = total sum - tax paid.', 'It is 5 - 3 here.', // subtraction
    'Run the tool -verbose to see more.', 'Vor- und Nachteile sind da.', // a flag, a suspended hyphen
    'It was late — very late — when he came.', 'It was late – very late – when he came.', 'a well-known fact is known.',
  ]) assert.deepEqual(said(t, 'a spaced hyphen'), [], t);
  const page = write('html', '<!doctype html><html lang="en"><title>The best page - a guide</title><p>Run <code>ls the dir - and then list it.</code></p><p>Data<b>-</b>driven work is good.</p></html>');
  assert.deepEqual(rules(lint([page])), []);
});

const git = (...a) => execFileSync('git', a, { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' });
const run = (...a) => spawnSync(process.execPath, [path.join(__dirname, '..', 'lint-css.js'), ...a], { cwd: dir, encoding: 'utf8' });

test('SD1 git settings for colour or an outside diff tool do not hide a changed line', () => {
  git('init', '-q');
  git('config', 'user.email', 't@example.com');
  git('config', 'user.name', 'T');
  fs.writeFileSync(path.join(dir, 'd.css'), 'p { color: red }\n');
  git('add', 'd.css');
  git('commit', '-qm', 'a', '--no-gpg-sign');
  fs.writeFileSync(path.join(dir, 'd.css'), 'p { color: red }\nh1 { font-size: 5vw }\n');
  git('config', 'color.ui', 'always');
  assert.equal(run('d.css', '--diff', 'HEAD').status, 1);
  git('config', 'color.ui', 'auto');
  git('config', 'diff.external', 'true');
  assert.equal(run('d.css', '--diff', 'HEAD').status, 1);
});

test('SD2 a ref that starts with a hyphen is refused before git sees it', () => {
  const r = run('d.css', '--diff', '-Oevil');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /needs a git ref/);
  assert.throws(() => lint([path.join(dir, 'd.css')], { diff: '--output=x' }), /needs a git ref/);
});

test('SL1 SL2 input made to be slow is read in linear time, and what was given up is said', () => {
  const many = (s, k = 20000) => s.repeat(k);
  const inputs = [
    ['html', many('<style')], ['html', many('<!--')], ['html', many('<link ')], ['html', many('<meta ')], ['html', many('<a b')], ['html', many('<code>')], ['html', `<p ${many('a-')}`],
    ['html', `<p>${many('7', 60000)}</p>`], ['html', `<p>${many('word - ')}</p>`], ['html', many('<p a="')],
    ['css', `a{--x:a${many(' ', 60000)}b}`], ['css', `a{b:a${many(' ', 60000)}b}`], ['css', many('--x:a')], ['css', `a{font-size:${many('calc(')}`],
    ['jsx', many('className={')], ['jsx', many('cn(')], ['jsx', many('styled.a`${')], ['jsx', `<a${many('-a')} `], ['vue', many('<style')],
  ];
  for (const [ext, text] of inputs) {
    const file = write(ext, text);
    const t = process.hrtime.bigint();
    lint([file]);
    const ms = Number(process.hrtime.bigint() - t) / 1e6;
    assert.ok(ms < 1500, `${ext} ${text.slice(0, 20)}: ${Math.round(ms)} ms`);
  }
  assert.match(css(many('className={'), 'jsx').notVerified.join(' '), /too many brackets that never close/);
  assert.doesNotMatch(css('const a = cn("p-1"', 'jsx').notVerified.join(' '), /too many brackets/);
});

test('RV2 a page with a Turkish dotted capital is read at the right places', () => {
  const page = (c) => lint([write('html', `<!doctype html><html lang="tr"><title>${c.repeat(60)}</title><style>p { font-size: 14px }</style><p>x</p><style>li { line-height: 20px }</style></html>`)]).findings.map((f) => f.measured);
  assert.deepEqual(page('\u0130'), page('I'));
});

test('RV3 the slant of an oblique face is not the size in a font shorthand', () => {
  assert.deepEqual(rules(css('p { font: oblique 10deg 14px/1.1 serif }')).sort(), ['MT-FONT-PX', 'MT-LH-TIGHT']);
  assert.deepEqual(rules(css('p { font: oblique 10deg 1rem/1.5 serif }')), []);
});
