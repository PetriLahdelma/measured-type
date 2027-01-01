// Spec 0046: the accessibility checks the audit claimed and did not make.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const { audit } = require('../page-audit.js');
const { lint } = require('../lint-css.js');

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser.close(); });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-a11y-'));
const write = (name, text) => { const p = path.join(tmp, name); fs.writeFileSync(p, text); return p; };
const VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1">';
const page = (body, { css = '', meta = VIEWPORT, html = ' lang="en"' } = {}) => `<!doctype html><html${html}><head><meta charset="utf-8">${meta}
<style>body { margin: 1rem; font: 1rem/1.5 serif; color: #222; background: #fff; max-width: 34em; } ${css}</style></head><body>${body}</body></html>`;
const run = (name, body, opts) => audit(write(name, page(body, opts)), { browser });
const at = (r, rule, where) => r.findings.filter((f) => f.rule === rule && (!where || f.location.includes(where)));
const show = (r) => JSON.stringify([r.findings, r.notVerified], null, 1);
const PROSE = 'Good typography is measured and not guessed at, and a paragraph of this length gives <a href="#">the audit</a> more than enough running text to work with.';

test('AX1 a viewport that blocks zoom is HIGH in the rendered page and in the source, at under 2 and not at 2', async () => {
  const cases = [
    ['<meta name="viewport" content="width=device-width, user-scalable=no">', true],
    ['<meta name="viewport" content="width=device-width, user-scalable=0">', true],
    ['<meta content="width=device-width, maximum-scale=1.9" name=viewport>', true],
    ['<meta name="viewport" content="width=device-width, maximum-scale=2">', false],
    [`<meta name="viewport" content="user-scalable=no">${VIEWPORT}`, false],
  ];
  await Promise.all(cases.map(async ([meta, blocked], i) => {
    const file = write(`ax1-${i}.html`, page('<p>Text</p>', { meta }));
    const r = await audit(file, { browser });
    assert.equal(at(r, 'MT-VIEWPORT-ZOOM').length, blocked ? 1 : 0, `rendered ${meta}: ${show(r)}`);
    assert.equal(lint([file]).findings.filter((f) => f.rule === 'MT-VIEWPORT-ZOOM' && f.severity === 'HIGH').length, blocked ? 1 : 0, `source ${meta}`);
  }));
});

test('AX2 text that is pale only at 375px is found there, once, and text pale everywhere is not repeated', async () => {
  const css = '.only { display: none } .all { color: #bbb } @media (max-width: 600px) { .step { color: #bbb } .only { display: block; color: #bbb } .fine { color: #444 } }';
  const r = await run('ax2.html', '<p class="step">One</p><p class="only">Two</p><p class="all">Three</p><p class="fine">Four</p>', { css });
  for (const c of ['p.step', 'p.only']) assert.deepEqual(at(r, 'MT-CONTRAST', c).map((f) => f.location), [`${c} at 375px`], show(r));
  assert.deepEqual(at(r, 'MT-CONTRAST', 'p.all').map((f) => f.location), ['p.all'], show(r));
  assert.equal(at(r, 'MT-CONTRAST', 'p.fine').length, 0, show(r));
});

test('AX3 a link told apart by colour alone is found in the dark scheme, and an underlined one is not', async () => {
  const dark = (line) => ({ css: `a { color: #06f; text-decoration: ${line} } @media (prefers-color-scheme: dark) { body { color: #eee; background: #111 } a { color: #ddd } }` });
  const bad = await run('ax3-bad.html', `<p>${PROSE}</p>`, dark('none'));
  assert.deepEqual(at(bad, 'MT-LINK-COLOUR').map((f) => f.location), ['p > a (dark scheme)'], show(bad));
  const good = await run('ax3-good.html', `<p>${PROSE}</p>`, dark('underline'));
  assert.equal(at(good, 'MT-LINK-COLOUR').length, 0, show(good));
});

test('AX4 text in a drawing is judged by its fill, on the shape it sits on and at the size it is drawn', async () => {
  const r = await run('ax4.html', `<div style="color: #fff"><svg width="300" height="160" viewBox="0 0 150 80">
<defs><linearGradient id="g"><stop stop-color="red"/></linearGradient></defs>
<text class="pale" x="5" y="74" font-size="8" fill="#ccc">Pale</text><text class="dark" x="80" y="74" font-size="8" fill="#333">Dark</text>
<rect width="70" height="20" fill="#036"/><text class="on" x="5" y="14" font-size="8" fill="#fff">Fine on blue</text>
<rect y="30" width="70" height="20" fill="#9cf"/><text class="off" x="5" y="44" font-size="8" fill="#fff">Lost</text>
<text class="large" x="80" y="44" font-size="12" fill="#888">Large</text><text class="less" x="80" y="60" font-size="11" fill="#888">Less</text>
<text class="grad" x="80" y="14" font-size="8" fill="url(#g)">Filled</text></svg></div>`);
  for (const c of ['pale', 'off', 'less']) assert.equal(at(r, 'MT-CONTRAST', `text.${c}`).length, 1, `${c}: ${show(r)}`);
  for (const c of ['dark', 'on', 'large', 'grad']) assert.equal(at(r, 'MT-CONTRAST', `text.${c}`).length, 0, `${c}: ${show(r)}`);
  assert.match(at(r, 'MT-CONTRAST', 'text.pale')[0].fix, /^fill: #/);
  assert.ok(r.notVerified.some((n) => /letters filled/.test(n)), show(r));
});

test('AX4 -webkit-text-fill-color is the colour the reader sees, and outlined letters are not verified', async () => {
  const r = await run('ax4-fill.html', '<p class="pale" style="-webkit-text-fill-color: #ccc">Pale</p><p class="out" style="-webkit-text-stroke: 1px #000; -webkit-text-fill-color: transparent">Outline</p>');
  assert.equal(at(r, 'MT-CONTRAST', 'p.pale').length, 1, show(r));
  assert.equal(at(r, 'MT-CONTRAST', 'p.out').length, 0, show(r));
  assert.ok(r.notVerified.some((n) => /drawn as an outline/.test(n)), show(r));
});

test('AX5 the label of a disabled control is exempt, and the label of a working one is not', async () => {
  const r = await run('ax5.html', '<label class="wrap">Name <input disabled></label><label class="ref" for="q">Name</label><input id="q" disabled><label class="live">Name <input></label>', { css: 'label { color: #aaa }' });
  assert.equal(at(r, 'MT-CONTRAST', 'label.wrap').length + at(r, 'MT-CONTRAST', 'label.ref').length, 0, show(r));
  assert.equal(at(r, 'MT-CONTRAST', 'label.live').length, 1, show(r));
});

test('AX6 words the stylesheet draws and the states of a link are listed as not verified; icons and alternative text are not words', async () => {
  const r = await run('ax6.html', '<p class="new">Item</p>', { css: '.new::after { content: "New"; color: #ddd }' });
  assert.ok(r.notVerified.some((n) => /text the stylesheet draws .* on 1 element:/.test(n)), show(r));
  assert.ok(r.notVerified.some((n) => /hovered, focused or pressed/.test(n)), show(r));
  const quiet = await run('ax6-icon.html', '<p class="a">Item</p><p class="b">Item</p>', { css: '.a::before { content: "\\2022" } .b::before { content: "\\2192" / "Next" }' });
  assert.ok(!quiet.notVerified.some((n) => /stylesheet draws/.test(n)), show(quiet));
});

test('AX7 a page with no language, or one that is no language tag, is HIGH (WCAG 3.1.1); a passage stays MEDIUM', async () => {
  for (const [name, html, severity] of [['none', '', 'HIGH'], ['bad', ' lang="en_US"', 'HIGH']]) {
    const file = write(`ax7-${name}.html`, page('<p>Text</p>', { html }));
    assert.deepEqual(at(await audit(file, { browser }), 'MT-LANG').map((f) => f.severity), [severity], name);
    assert.deepEqual(lint([file]).findings.filter((f) => f.rule === 'MT-LANG').map((f) => f.severity), [severity], `source ${name}`);
  }
  const file = write('ax7-part.html', page('<p lang="sv_SE">Hej</p>'));
  assert.deepEqual(at(await audit(file, { browser }), 'MT-LANG').map((f) => f.severity), ['MEDIUM']);
  assert.deepEqual(lint([file]).findings.filter((f) => f.rule === 'MT-LANG').map((f) => f.severity), ['MEDIUM']);
});

test('AX8 the references say what the audit covers of WCAG and what it does not, and the advice keeps text reachable', () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'references', f), 'utf8');
  const wcag = read('audit.md').split('## What this covers of WCAG')[1]?.split('\n## ')[0] || '';
  for (const c of ['1.4.1', '1.4.3', '1.4.4', '1.4.10', '1.4.12', '3.1.1', '3.1.2']) assert.ok(wcag.includes(`| ${c} `), c);
  assert.match(wcag, /not an accessibility audit/);
  const ui = read('product-ui.md');
  assert.match(ui, /role="region" aria-labelledby="[^"]+" tabindex="0"/);
  assert.match(ui, /2\.5\.8/);
  assert.match(read('rules.md'), /content: "\\2022" \/ ""/);
  assert.match(read('taste.md'), /role="list"/);
});

test('AX9 a sign that only keeps links apart is decoration; a pale word, a control and a table cell are not', async () => {
  const r = await run('ax9.html', '<p class="nav"><a href="#">Home</a> | <a href="#">Docs</a> | <a href="#">Blog</a></p><span class="sep">/</span><p class="word">Home | Docs</p><a class="next" href="#">\u203a</a><table><tr><td class="cell">\u2022</td></tr></table>',
    { css: 'a { color: #222 } .nav, .sep, .word, .next, .cell { color: #ccc }' });
  for (const c of ['p.nav', 'span.sep']) assert.equal(at(r, 'MT-CONTRAST', c).filter((f) => f.location === c).length, 0, `${c}: ${show(r)}`);
  for (const c of ['p.word', 'a.next', 'td.cell']) assert.equal(at(r, 'MT-CONTRAST', c).length, 1, `${c}: ${show(r)}`);
});
