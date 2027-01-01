// Spec 0042: form fields, text over pictures and note markers. Test names carry the spec IDs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const { audit } = require('../page-audit.js');

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser.close(); });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-fields-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
let n = 0;
const run = (css, body) => {
  const file = path.join(tmp, `p${++n}.html`);
  fs.writeFileSync(file, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>t</title>
<style>body { font: 1rem/1.5 serif; color: #222; background: #fff; margin: 1rem; } input, select, textarea, button { font: inherit; } ${css}</style></head><body><main><h1>Title</h1>${body}</main></body></html>`);
  return audit(file, { browser });
};
const find = (r, rule, at = '') => r.findings.filter((f) => f.rule === rule && f.location.includes(at));
const show = (r) => JSON.stringify([r.findings, r.notVerified], null, 1);
const svg = (inner) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100' preserveAspectRatio='none'>${inner}</svg>`)}")`;
const flat = (colour) => svg(`<rect width='100' height='100' fill='${colour}'/>`);

// ---------- form fields ----------

test('FF1 a pale placeholder is MT-CONTRAST HIGH, with its own opacity counted', async () => {
  const r = await run('.a::placeholder { color: #ccc; opacity: 1 } .b::placeholder { color: #222; opacity: .3 } .ok::placeholder { color: #666; opacity: 1 }',
    '<p><label>A <input class="a" placeholder="you@example.com"></label> <label>B <textarea class="b" placeholder="A note"></textarea></label> <label>C <input class="ok" placeholder="Town"></label></p>');
  for (const c of ['input.a::placeholder', 'textarea.b::placeholder']) assert.equal(find(r, 'MT-CONTRAST', c)[0]?.severity, 'HIGH', show(r));
  assert.match(find(r, 'MT-CONTRAST', 'input.a')[0].measured, /1\.61:1/);
  assert.equal(find(r, 'MT-CONTRAST', 'input.ok').length, 0, show(r));
});

test('FF1 a pale typed value, chosen option or button label is MT-CONTRAST HIGH', async () => {
  const r = await run('.pale { color: #ccc }',
    '<p><input class="pale t" aria-label="Name" value="Ada"> <select class="pale s" aria-label="Size"><option>Large</option></select> <input type="submit" class="pale b" style="background:#fff" value="Send"></p>');
  for (const c of ['.t', '.s', '.b']) assert.equal(find(r, 'MT-CONTRAST', c).length, 1, c + show(r));
});

test('FF2 fields that show no text, disabled fields and the browser defaults stay quiet', async () => {
  const r = await run('.float::placeholder { color: transparent } .pale, .pale::placeholder { color: #ccc }',
    '<p><input aria-label="a" placeholder="Town"> <input class="float" aria-label="b" placeholder="Floating label"> <input class="pale" aria-label="c" placeholder=" "> <input class="pale" aria-label="d" value="Ada" disabled> <input class="pale" type="checkbox" aria-label="e" value="yes"> <input class="pale" type="hidden" value="x"></p>');
  assert.equal(find(r, 'MT-CONTRAST').length, 0, show(r));
});

test('FF3 a text field under 16px on a phone is MT-FIELD-SIZE LOW; 16px, a phone rule that raises it and a checkbox are not', async () => {
  const r = await run('.small, .box { font-size: 14px } .edge { font-size: 16px } .raised { font-size: 14px } @media (max-width: 600px) { .raised { font-size: 1rem } }',
    '<p><input class="small" aria-label="a"> <select class="small" aria-label="b"><option>One</option></select> <input class="edge" aria-label="c"> <input class="raised" aria-label="d"> <input class="box" type="checkbox" aria-label="e"></p>');
  const hits = find(r, 'MT-FIELD-SIZE');
  assert.equal(hits.length, 1, show(r));
  assert.equal(hits[0].severity, 'LOW');
  assert.match(hits[0].location, /input\.small.*select\.small at 375px/);
  assert.doesNotMatch(hits[0].location, /edge|raised|box/);
  assert.match(hits[0].measured, /^14px/);
});

test('FF4 a control left in the browser\'s own typeface is MT-FIELD-FONT LOW; inherited and chosen faces are not', async () => {
  const r = await run('.left { font-family: revert } .code { font-family: monospace }',
    '<p><input class="left" aria-label="a"> <button class="left">Send</button> <input class="kept" aria-label="b"> <input class="code" aria-label="c"> <input class="left" type="checkbox" aria-label="d"></p>');
  const hits = find(r, 'MT-FIELD-FONT');
  assert.equal(hits.length, 1, show(r));
  assert.match(hits[0].location, /input\.left.*button\.left/);
});

// ---------- text over pictures ----------

test('PC1 text over a pale picture is measured against its pixels: HIGH, naming the worst word', async () => {
  const r = await run(`.hero { padding: 2rem; color: #fff; background: ${flat('#eee')} }`, '<div class="hero"><p class="t">White words</p></div>');
  const [hit] = find(r, 'MT-CONTRAST', 'p.t');
  assert.equal(hit?.severity, 'HIGH', show(r));
  assert.match(hit.measured, /1\.1\d:1/);
  assert.match(hit.measured, /2 of 2 words/);
  assert.match(hit.fix, /rgb\(0 0 0 \/ \d+%\)/);
});

test('PC2 text that reads over its picture passes and is not listed as unverified', async () => {
  const r = await run(`.hero { padding: 2rem; color: #fff; background: ${flat('#333')} }`, '<div class="hero"><p class="t">White words</p></div>');
  assert.equal(find(r, 'MT-CONTRAST').length, 0, show(r));
  assert.ok(!r.notVerified.some((x) => /picture|background image/.test(x)), show(r));
});

test('PC3 only the words over the pale part count', async () => {
  const r = await run(`.hero { inline-size: 600px; color: #fff; background: linear-gradient(to right, #222 50%, #eee 50%) } .hero p { margin: 0; display: flex; justify-content: space-between }`,
    '<div class="hero"><p class="t"><span>Left</span><span class="r">Right</span></p></div>');
  const hits = find(r, 'MT-CONTRAST');
  assert.equal(hits.length, 1, show(r));
  assert.match(hits[0].location, /span\.r/);
});

test('PC4 the layer the fix names passes when it is added', async () => {
  const css = (layer) => `.hero { padding: 2rem; color: #fff; background: ${layer}${flat('#bbb')} }`;
  const body = '<div class="hero"><p class="t">White words</p></div>';
  const [hit] = find(await run(css(''), body), 'MT-CONTRAST', 'p.t');
  const layer = /rgb\(0 0 0 \/ \d+%\)/.exec(hit.fix)[0];
  const r = await run(css(`linear-gradient(${layer} 0 0), `), body);
  assert.equal(find(r, 'MT-CONTRAST').length, 0, show(r));
});

test('PC5 an img element behind the text is a picture too', async () => {
  const src = flat('#eee').slice(5, -2);
  const r = await run('.hero { position: relative; isolation: isolate; color: #fff; background: #111; padding: 2rem } .hero img { position: absolute; inset: 0; inline-size: 100%; block-size: 100%; z-index: -1 }',
    `<div class="hero"><img alt="" src="${src}"><p class="t">White words</p></div>`);
  assert.equal(find(r, 'MT-CONTRAST', 'p.t').length, 1, show(r));
});

test('PC6 a moving picture and gradient-filled letters are listed under Not verified', async () => {
  const moving = await run('.hero { position: relative; isolation: isolate; color: #fff; padding: 2rem } canvas { position: absolute; inset: 0; inline-size: 100%; block-size: 100%; z-index: -1 }',
    '<div class="hero"><canvas></canvas><p class="t">White words</p></div><script>const c = document.querySelector("canvas").getContext("2d"); let i = 0; (function f() { c.fillStyle = `hsl(0 0% ${(i += 3) % 100}%)`; c.fillRect(0, 0, 999, 999); requestAnimationFrame(f); })()</script>');
  assert.equal(find(moving, 'MT-CONTRAST').length, 0, show(moving));
  assert.ok(moving.notVerified.some((x) => /pictures that move/.test(x)), show(moving));
  const filled = await run('.t { color: transparent; background: linear-gradient(red, blue); -webkit-background-clip: text; background-clip: text }', '<p class="t">Filled words</p>');
  assert.equal(find(filled, 'MT-CONTRAST').length, 0, show(filled));
  assert.ok(filled.notVerified.some((x) => /letters filled with a gradient or picture/.test(x)), show(filled));
});

test('PC7 a crop that fails only on a phone is reported at 375px', async () => {
  const r = await run(`.hero { padding: 2rem; color: #fff; background: ${flat('#222')} } @media (max-width: 600px) { .hero { background: ${flat('#eee')} } }`, '<div class="hero"><p class="t">White words</p></div>');
  const hits = find(r, 'MT-CONTRAST');
  assert.equal(hits.length, 1, show(r));
  assert.match(hits[0].location, /at 375px/);
});

test('PC8 a field over a picture is measured too', async () => {
  const r = await run(`.hero { padding: 2rem; background: ${flat('#eee')} } .f { background: none; border: 0; color: #222 } .f::placeholder { color: #fff; opacity: 1 }`, '<div class="hero"><input class="f" aria-label="a" placeholder="Search"></div>');
  assert.equal(find(r, 'MT-CONTRAST', 'input.f::placeholder').length, 1, show(r));
});

// ---------- note markers ----------

const LONG = 'A claim that needs a source sits in this paragraph, which goes on for long enough to fill several lines of the column';
test('NM1 a raised figure that opens its line is MT-NOTE-LEADING LOW with the pixels it adds', async () => {
  const r = await run('p { max-inline-size: 30em }', `<p class="t">${LONG}<sup>12</sup> and so the reader sees one line stand further from the next than the others do in the same block of text.</p>`);
  const [hit] = find(r, 'MT-NOTE-LEADING');
  assert.equal(hit?.severity, 'LOW', show(r));
  assert.match(hit.measured, /\d\.\d+px/);
  assert.match(hit.fix, /line-height: 0/);
});

test('NM1 a raised figure with no line height of its own, and the font\'s own raised figures, are not reported', async () => {
  const r = await run('p { max-inline-size: 30em } .a sup { line-height: 0 } .b sup { vertical-align: baseline; font-size: inherit; font-variant-position: super }',
    `<p class="a">${LONG}<sup>12</sup> and it ends here, a little later.</p><p class="b">${LONG}<sup>12</sup> and it ends here, a little later.</p>`);
  assert.equal(find(r, 'MT-NOTE-LEADING').length, 0, show(r));
});
