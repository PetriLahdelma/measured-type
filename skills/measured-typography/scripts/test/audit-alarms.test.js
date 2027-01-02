// Spec 0050: pages that are right and that the rendered audit used to report, and two findings that named the wrong thing.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const { audit, launchBrowser } = require('../page-audit.js');

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser.close(); });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-audit-alarms-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const LONG = 'A paragraph that is long enough to count as running text, because it holds well over one hundred characters in its two short sentences.';
let n = 0;
async function report(body, css = '', lang = 'en') {
  const file = path.join(tmp, `p${n++}.html`);
  fs.writeFileSync(file, `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>t</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>body { margin: 1.5rem; font: 1.125rem/1.5 serif; color: #222; background: #fff } p { max-width: 30em } ${css}</style></head><body>${body}</body></html>`);
  return audit(file, { browser });
}
const of = (r, rule) => r.findings.filter((f) => f.rule === rule);
const clean = (r, ...rules) => assert.deepEqual(r.findings.filter((f) => rules.includes(f.rule)), []);

test('PA1 words moved out of an icon by text-indent are hidden, and words in a box that clips them are not', async () => {
  const icon = 'display: inline-block; width: 1rem; height: 1rem; overflow: hidden; background: #222;';
  const r = await report(`<h1>Icons</h1><p>${LONG}</p><i class="a">Search this site</i> <i class="b">Close the menu</i> <i class="c">Open the menu</i>`,
    `.a { ${icon} text-indent: calc(100% + 10rem); white-space: nowrap } .b { ${icon} text-indent: -9999px } .c { ${icon} text-indent: -8rem; white-space: nowrap }`);
  clean(r, 'MT-TEXT-SPACING', 'MT-TRUNCATE', 'MT-CONTRAST');
  const back = await report(`<h1>Back</h1><div style="text-indent:-9999px"><p style="text-indent:0;color:#bbb">${LONG}</p></div>`);
  assert.equal(of(back, 'MT-CONTRAST').length, 1, JSON.stringify(back.findings));
  const cut = await report(`<h1>Cut</h1><p>${LONG}</p><div class="a">Search this site now</div>`, '.a { width: 10rem; height: 1.5em; overflow: hidden; text-indent: 2rem; white-space: nowrap }');
  assert.equal(of(cut, 'MT-TEXT-SPACING').length, 1, JSON.stringify(cut.findings));
});

test('PA2 a permalink or a smaller word on the last line is not a line of its own', async () => {
  clean(await report(`<h2 style="width:20em">A heading of <small style="font-size:.5em;vertical-align:super">five</small> words <a href="#x" style="font-size:.6em">¶</a></h2><p>${LONG}</p>`), 'MT-HEADING-RUNT');
  assert.equal(of(await report(`<h2>A heading with one word<br>alone <a href="#x">¶</a></h2><p>${LONG}</p>`), 'MT-HEADING-RUNT').length, 1);
});

test('PA3 the space above a heading is measured to what the reader sees', async () => {
  const css = 'h2, h3 { margin: 3rem 0 1rem } p { margin: 0 }';
  clean(await report(`<p>${LONG}</p><a id="s"></a><h2>One</h2><p>${LONG}</p><h2>Two</h2><h3 style="margin-top:0">Right under it</h3><p>${LONG}</p>`, css), 'MT-HEADING-SPACE');
  clean(await report(`<p>${LONG}</p><div style="display:flex"><span>12</span><h2 style="margin:0">Beside</h2></div><p>${LONG}</p>`, css), 'MT-HEADING-SPACE');
  assert.equal(of(await report(`<p>${LONG}</p><a id="s"></a><h2 style="margin:1rem 0">One</h2><p>${LONG}</p>`, css), 'MT-HEADING-SPACE').length, 1);
});

test('PA4 a picture stacked over its label is not an icon out of line', async () => {
  const svg = (style) => `<svg width="16" height="16" style="${style}"><rect width="16" height="16"/></svg>`;
  clean(await report(`<h1>Tabs</h1><div style="text-align:center">${svg('display:block;margin:auto')}<span>Home</span></div><p>${LONG}</p>`), 'MT-ICON-ALIGN');
  for (const off of [-10, -40]) assert.equal(of(await report(`<h1>Tabs</h1><div>${svg(`vertical-align:${off}px`)} <span>Home</span></div><p>${LONG}</p>`), 'MT-ICON-ALIGN').length, 1, `${off}px`);
});

test('PA5 an icon font in a stylesheet may hide its text while it loads', async () => {
  const face = (name) => `@font-face { font-family: "${name}"; src: url(none.woff2); font-display: block }`;
  const r = await report(`<p>${LONG}</p>`, face('Font Awesome 6 Free') + face('Body Text') + face('Lexicon'));
  assert.deepEqual(of(r, 'MT-FONT-DISPLAY').map((f) => /"(.*?)"/.exec(f.location)[1]), ['Body Text', 'Lexicon'], JSON.stringify(r.findings));
});

test('PA6 a system typeface this machine lacks is not verified; a web font nobody loads is a finding', async () => {
  // Whether the machine has a face, asked of the browser and not of the audit: it sets text unlike both generics.
  const p = await browser.newPage();
  const has = (face) => p.evaluate((f) => {
    const g = document.createElement('canvas').getContext('2d');
    const width = (stack) => { g.font = `40px ${stack}`; return g.measureText('Hamburgefonts 12').width; };
    return width(`"${f}", monospace`) !== width('monospace') || width(`"${f}", serif`) !== width('serif');
  }, face);
  const missing = [];
  for (const f of ['Seravek', 'Sitka Text', 'Bahnschrift']) if (!(await has(f))) missing.push(f); // no machine has all three
  await p.close();
  assert.ok(missing.length);
  const r = await report(`<p style="font-family:'${missing[0]}', sans-serif">${LONG}</p>`);
  clean(r, 'MT-FONT-FALLBACK', 'MT-CONFUSABLE');
  assert.match(r.notVerified.join(' | '), new RegExp(`how the page looks in ${missing[0]}: this machine does not have it`));
  // A page that hides the sample leaves the question open, and the report says so.
  const open = await report(`<main><p style="font-family:'${missing[0]}', sans-serif">${LONG}</p></main>`, 'body > div { display: none !important }');
  clean(open, 'MT-FONT-FALLBACK');
  assert.match(open.notVerified.join(' | '), new RegExp(`how the page looks in ${missing[0]}: a sample of it could not be drawn`));
  assert.doesNotMatch(open.notVerified.join(' | '), /does not have it/);
  assert.equal(of(await report(`<p style="font-family:'Nobody Sans', sans-serif">${LONG}</p>`), 'MT-FONT-FALLBACK').length, 1);
  assert.equal(of(await report(`<p style="font-family:Seravek, sans-serif">${LONG}</p>`, '@font-face { font-family: Seravek; src: url(none.woff2); font-display: swap }'), 'MT-FONT-FALLBACK').length, 1);
});

test('PA6 a web font whose file fails is a finding where the machine has a typeface of that name', async () => {
  const p = await browser.newPage();
  const name = await p.evaluate(() => ['Georgia', 'Liberation Sans', 'DejaVu Sans'].find((f) => {
    const g = document.createElement('canvas').getContext('2d');
    const width = (stack) => { g.font = `40px ${stack}`; return g.measureText('Hamburgefonts 12').width; };
    return width(`"${f}", monospace`) !== width('monospace');
  }));
  await p.close();
  assert.ok(name, 'no known typeface on this machine');
  const body = `<p style="font-family:'${name}', sans-serif">${LONG}</p>`;
  const r = await report(body, `@font-face { font-family: "${name}"; src: url(none.woff2); font-display: swap }`);
  assert.equal(of(r, 'MT-FONT-FALLBACK').length, 1, JSON.stringify(r.findings));
  clean(await report(body), 'MT-FONT-FALLBACK');
});

test('PA7 entries of a table of contents are not running text', async () => {
  const entries = Array.from({ length: 9 }, (_, i) => `<li><a href="#a${i}">An entry of section ${i}</a></li>`).join('');
  const toc = `<ul style="font-size:14px;width:12em"><li><a href="#a">A chapter</a><ul>${entries}</ul></li><li><a href="#b">${LONG}</a></li></ul>`;
  clean(await report(`<h1>Contents</h1>${toc}<p>${LONG}</p>`), 'MT-SIZE-FLOOR', 'MT-MEASURE-SHORT');
  clean(await report(`<h1>Contents</h1><nav><ul style="font-size:14px;width:12em"><li>${LONG}</li></ul></nav><p>${LONG}</p>`), 'MT-SIZE-FLOOR', 'MT-MEASURE-SHORT');
  const r = await report(`<h1>List</h1><ul style="font-size:14px;width:12em"><li>${LONG} <a href="#a">More</a></li></ul><p>${LONG}</p>`);
  assert.ok(of(r, 'MT-SIZE-FLOOR').length && of(r, 'MT-MEASURE-SHORT').length, JSON.stringify(r.findings));
});

test('PA9 justified Arabic needs no hyphens, and justified Latin does', async () => {
  const arabic = 'هذه فقرة طويلة بما يكفي لتعد نصا جاريا لأنها تحتوي على أكثر من مئة حرف في جملتين قصيرتين، وهي تكفي لقياس السطور في هذه الصفحة التجريبية.';
  clean(await report(`<div dir="rtl"><h1>عنوان</h1><p style="text-align:justify">${arabic}</p></div>`, '', 'ar'), 'MT-JUSTIFY');
  assert.equal(of(await report(`<p style="text-align:justify">${LONG}</p>`), 'MT-JUSTIFY').length, 1);
});

test('PA10 an identifier in capitals is not a label', async () => {
  const r = await report(`<h1>Variables</h1><dl><dt>GIT_TRACE</dt><dd>${LONG}</dd><dt>SETTINGS</dt><dd>${LONG}</dd></dl>`, 'dd { max-width: 30em }');
  assert.equal(of(r, 'MT-CAPS-TRACKING').length, 1, JSON.stringify(r.findings));
  clean(await report(`<h1>Variables</h1><dl><dt>GIT_TRACE</dt><dd>${LONG}</dd></dl>`, 'dd { max-width: 30em }'), 'MT-CAPS-TRACKING');
});

test('PA11 a page that is too wide because of a word names the element that holds the word', async () => {
  const r = await report(`<h1>Address</h1><p>${LONG}</p><p class="address">https://example.com/${'averylongaddress'.repeat(5)}</p>`);
  const wide = of(r, 'MT-REFLOW');
  assert.ok(wide.length, JSON.stringify(r.findings));
  for (const f of wide) { assert.match(f.location, /p\.address/); assert.match(f.fix, /overflow-wrap/); }
});

test('PA12 a synthesized style names the face that drew it, by the name the stylesheet gives it', async () => {
  const outfit = require('node:url').pathToFileURL(path.join(__dirname, '../../../../evals/ofl-feature-check/files/fonts/Outfit[wght].ttf')).href;
  const r = await report(`<h1>A heading</h1><p style="font-family:'Nobody Sans', Loaded, serif">${LONG} <em>Slanted words</em></p>`, `@font-face { font-family: Loaded; src: url("${outfit}"); font-display: swap }`);
  const [f] = of(r, 'MT-ITALIC-SYNTH');
  assert.ok(f, JSON.stringify(r.findings));
  assert.match(f.measured, /italic in Loaded is synthesized/);
});

test('PA12 of two web fonts in a stack, the one that drew the words is named', async () => {
  const outfit = require('node:url').pathToFileURL(path.join(__dirname, '../../../../evals/ofl-feature-check/files/fonts/Outfit[wght].ttf')).href;
  const face = (name, range) => `@font-face { font-family: ${name}; src: url("${outfit}"); font-display: swap; unicode-range: ${range} }`;
  const r = await report(`<p style="font-family:Capitals, Small, serif">${LONG} <em>slanted words</em></p>`, face('Capitals', 'U+41-5A') + face('Small', 'U+20-40, U+61-7A'));
  const [f] = of(r, 'MT-ITALIC-SYNTH');
  assert.ok(f, JSON.stringify(r.findings));
  assert.match(f.measured, /italic in Small is synthesized/);
});

test('PA1 a second line that an indent leaves in its box is read', async () => {
  const words = 'Several words that go on over more than a single line';
  for (const text of [words, `<span>${words}</span>`]) {
    const r = await report(`<p style="width:120px;overflow:hidden;text-indent:-120px;color:#ccc">${text}</p>`);
    assert.equal(of(r, 'MT-CONTRAST').length, 1, JSON.stringify(r.findings));
  }
  // The paragraph is measured too, when all its words or all but the hidden first line are in a span.
  for (const text of [`<span>${LONG.repeat(4)}</span>`, `Hidden words <span>${LONG.repeat(4)}</span>`]) {
    const wide = await report(`<p style="width:1000px;overflow:hidden;text-indent:-1000px">${text}</p>`);
    assert.equal(of(wide, 'MT-MEASURE-LONG').length, 1, JSON.stringify(wide.findings));
  }
});

test('PA6 an installed system typeface that lacks the letters is still a finding', async () => {
  const p = await browser.newPage();
  const face = await p.evaluate(() => ['Liberation Sans', 'Verdana', 'Georgia'].find((f) => {
    const g = document.createElement('canvas').getContext('2d');
    const width = (stack) => { g.font = `40px ${stack}`; return g.measureText('Hamburgefonts 12').width; };
    return width(`"${f}", monospace`) !== width('monospace');
  }));
  await p.close();
  assert.ok(face);
  const r = await report(`<p style="font-family:'${face}', fantasy">${'ภาษาไทยเป็นภาษาที่มีระดับเสียงของคำแน่นอน'.repeat(4)}</p>`, '', 'th');
  assert.equal(of(r, 'MT-FONT-FALLBACK').length, 1, JSON.stringify(r));
  assert.doesNotMatch(r.notVerified.join(' | '), /does not have it/);
});

test('PA13 ranges in the report have an en dash, and one value is no range', async () => {
  const r = await report(`<p style="max-width:none;width:70rem">${LONG} ${LONG} ${LONG}</p>`);
  assert.match(of(r, 'MT-MEASURE-LONG')[0].measured, /\((range \d+–\d+|every line \d+)\)/);
});

test('LA6 the rendered audit reports a spaced hyphen for a dash', async () => {
  const r = await report(`<p>It was late - very late - when he <b>came</b>. ${LONG}</p>`);
  assert.match(of(r, 'MT-PUNCT')[0].measured, /a spaced hyphen for a dash: .*\(2 in 1 block\)/);
});

test('PA14 the browser starts in its sandbox, and without one only where the system refuses it', async () => {
  const fake = (refuses) => { const asked = []; return { asked, launch: async (o) => { asked.push(o.chromiumSandbox === true); if (refuses && o.chromiumSandbox) throw new Error('no sandbox'); return 'browser'; } }; };
  for (const [refuses, root, asked] of [[false, false, [true]], [true, false, [true, false]], [false, true, [false]]]) {
    const c = fake(refuses);
    assert.equal(await launchBrowser(c, {}, root), 'browser');
    assert.deepEqual(c.asked, asked);
  }
});
