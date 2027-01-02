// Spec 0045: everything the project shows looks tuned. Test names carry the spec IDs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, '..', '..');
const SKILL = path.join(ROOT, 'skills', 'measured-typography');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const { html } = require('../report.js');
const { source } = require('../cli.js');
const { clearCut } = require('../readme-images.js');
const { ratio } = (() => {
  const channel = (v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const lum = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  return { ratio: (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); } };
})();

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-visual-'));
let browser;
test.before(async () => { browser = await require(require.resolve('playwright', { paths: [SKILL] })).chromium.launch(); });
test.after(async () => { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const finding = (severity, rule, n = 1) => Array.from({ length: n }, (_, k) => ({ severity, rule, location: `article.prose > p.a-rather-long-class-name-${k}`, measured: '2.85:1 (rgb(153, 153, 153) on rgb(255, 255, 255), needs 4.5:1)', fix: 'color: #767676 reaches 4.54:1 here, the nearest text colour of the same hue (scripts/contrast-fix.js)' }));
const REPORT = html(
  { findings: [...finding('HIGH', 'MT-CONTRAST', 6), ...finding('MEDIUM', 'MT-MEASURE-LONG'), ...finding('LOW', 'MT-QUOTES')], notVerified: ['text in frames'] },
  { name: 'A page', source: 'example.com/post', date: new Date(2027, 0, 2), pictures: [{ width: 1280, height: 900, data: PIXEL }, { width: 375, height: 800, data: PIXEL }] },
);
const open = async (target, width, colorScheme = 'light') => {
  const page = await browser.newPage({ viewport: { width, height: 800 }, colorScheme });
  await page.goto(pathToFileURL(target).href);
  await page.evaluate(() => document.fonts.ready);
  return page;
};
const openReport = (width, scheme) => { const f = path.join(tmp, 'report.html'); fs.writeFileSync(f, REPORT); return open(f, width, scheme); };
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const ground = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number));

// Text and ground of every element with words of its own; the page paints one ground only.
const faint = async (page) => {
  const bg = await ground(page);
  const texts = await page.$$eval('body *', (els) => els.filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())).map((e) => [e.tagName, getComputedStyle(e).color.match(/\d+/g).map(Number)]));
  assert.ok(texts.length > 1);
  return texts.filter(([, colour]) => ratio(colour, bg) < 4.5).map(([tag]) => tag);
};

test('VP1 the report follows the colour scheme and stays readable in both', async () => {
  for (const scheme of ['light', 'dark']) {
    const page = await openReport(1280, scheme);
    const [r] = await ground(page);
    assert.ok(scheme === 'dark' ? r < 60 : r > 230, `${scheme}: ${r}`);
    assert.deepEqual(await faint(page), [], scheme);
    await page.close();
  }
});

test('VP2 the report names its source and day, counts its groups and points to no script', () => {
  assert.match(REPORT, /example\.com\/post/);
  assert.match(REPORT, /<span class="day">2 January 2027</);
  for (const [id, n] of [['start-here', 1], ['worth-tuning', 1], ['finishing-touches', 1]]) {
    assert.match(REPORT, new RegExp(`<a href="#${id}">[^<]+</a> ${n}\\b`));
    assert.match(REPORT, new RegExp(`id="${id}"`));
  }
  assert.doesNotMatch(REPORT, /scripts\//);
});

test('VP2 the fixes the audit prints reach the reader without a script, a query or a folder', () => {
  const printed = ['page-audit.js', 'lint-css.js'].flatMap((f) => read(`skills/measured-typography/scripts/${f}`).split('\n'))
    .filter((l) => /\badd\(|const fix =|return \['MT-/.test(l)).flatMap((l) => l.match(/'(?:[^'\\]|\\.)*'|`[^`]*`/g) || [])
    .map((s) => s.slice(1, -1)).filter((s) => /\.(?:js|py)\b/.test(s));
  assert.ok(printed.length >= 4, `${printed.length}`);
  const given = [...printed, 'the image at https://me:pw@example.com/a/b.jpg?token=1 and file:///Users/someone/secret%20client/b.png', 'styles (https://example.com/s.css?v=1;token=example, x), then', 'Apps with Node.js (broken.js documentation) here'];
  const page = html({ findings: given.map((fix) => ({ severity: 'LOW', rule: 'MT-QUOTES', location: 'p', measured: 'x', fix })), notVerified: [] }, { name: 'A', source: 'a', date: new Date(2027, 0, 2), pictures: [] });
  assert.doesNotMatch(page, /(?<!Node|broken)\.(?:js|py)\b|token|someone|secret|me:pw/);
  assert.match(page, /example\.com\/a\/b\.jpg and b\.png/);
  assert.match(page, /styles \(example\.com\/s\.css, x\), then/);
  assert.match(page, /Apps with Node\.js \(broken\.js documentation\) here/);
});

test('VP2 a source leaves out folders, queries and sign-in details', () => {
  assert.equal(source('file:///Users/someone/secret%20client/my%20page.html'), 'my page.html');
  assert.equal(source('file:///a/100%.html'), '100%.html');
  assert.equal(source('https://me:pw@example.com/post?token=1#a'), 'example.com/post');
  assert.equal(source('https://example.com/'), 'example.com');
  assert.equal(source('http://localhost:3000/a/'), 'localhost:3000/a');
});

test('VP3 a place labels its measurement and its fix, with a swatch beside each colour', () => {
  assert.match(REPORT, /<dt>Measured<\/dt>\s*<dd>2\.85:1/);
  assert.match(REPORT, /<dt>Try<\/dt>\s*<dd>color: /);
  assert.match(REPORT, /style="background:#999999"><\/i>#999999/);
  assert.doesNotMatch(REPORT, /rgb\(153/);
});

test('VP3 nothing in the report scrolls sideways at 320px, and its pictures are equally tall', async () => {
  for (const width of [320, 1280]) {
    const page = await openReport(width);
    assert.ok(await overflow(page) <= 0, `${width}px`);
    const [a, b] = await page.$$eval('figure img', (els) => els.map((e) => e.getBoundingClientRect().height));
    assert.ok(Math.abs(a - b) <= 1, `${a} and ${b} at ${width}px`);
    await page.close();
  }
});

test('VP4 the before and after sheet has a dark scheme and stacks the desktop pair on a phone', async () => {
  const src = path.join(tmp, 'page.html');
  fs.writeFileSync(src, '<!doctype html><html lang="en"><title>x</title><body><p>Some words.</p></body></html>');
  for (const step of ['before', 'after']) {
    const r = spawnSync(process.execPath, [path.join(SKILL, 'scripts', 'before-after.js'), step, src, '--out', path.join(tmp, 'sheet')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  }
  const file = path.join(tmp, 'sheet', 'before-after.html');
  const tops = (page) => page.$$eval('#w1280 img', (els) => els.map((e) => e.getBoundingClientRect().top));
  const wide = await open(file, 1280);
  const [a, b] = await tops(wide);
  assert.equal(a, b);
  await wide.close();
  const phone = await open(file, 375, 'dark');
  const [c, d] = await tops(phone);
  assert.ok(d > c, 'the desktop pair is still side by side at 375px');
  assert.ok((await ground(phone))[0] < 60);
  assert.deepEqual(await faint(phone), []);
  assert.ok(await overflow(phone) <= 0);
  await phone.close();
});

test('VP5 the tuned headlines take two lines on a phone and on a desktop', async () => {
  for (const name of ['recipe', 'editorial']) {
    for (const width of [320, 375, 1280]) {
      const page = await open(path.join(ROOT, 'examples', name, 'after.html'), width);
      const lines = await page.$eval('h1', (h) => { const r = document.createRange(); r.selectNodeContents(h); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; });
      assert.equal(lines, 2, `${name} at ${width}px`);
      assert.ok(await overflow(page) <= 0, `${name} at ${width}px`);
      await page.close();
    }
  }
});

test('VP6 a cut moves down to the first gap that is clear of text in every page', () => {
  const a = [[0, 20], [30, 50], [60, 80]];
  assert.equal(clearCut([a], 25, 2), 25);
  assert.equal(clearCut([a], 40, 2), 52);
  assert.equal(clearCut([a, [[48, 58]]], 40, 2), 82);
  assert.equal(clearCut([a], 51, 2), 52);
});

test('VP6 the recipe images have a drawing for narrow screens', () => {
  const readme = read('README.md');
  for (const name of ['recipe-before-after', 'recipe-details']) {
    assert.ok(readme.includes(`<source media="(max-width: 600px)" srcset="docs/images/${name}-narrow.png">`), name);
    assert.ok(fs.existsSync(path.join(ROOT, 'docs', 'images', `${name}-narrow.png`)), name);
  }
});

test('VP7 the report says whose language its title is in and what it does not cover', () => {
  const of = (lang) => html({ findings: [], notVerified: [] }, { name: 'Otsikko', lang });
  assert.match(of('fi'), /<h1 lang="fi" dir="auto">Otsikko/);
  for (const bad of ['', 'en_US', '"><script>']) assert.match(of(bad), /<h1 dir="auto">/);
  assert.match(of('fi'), /<li>This report is about type\./);
  assert.match(REPORT, /:focus-visible \{ outline: 2px/);
});

test('VP7 changed words are a list on the sheet, and every example page has a main', () => {
  const src = path.join(tmp, 'words.html');
  for (const [step, text] of [['before', 'One red bun and a cup of tea.'], ['after', 'One big bun and a cup of milk.']]) {
    fs.writeFileSync(src, `<!doctype html><html lang="en"><title>x</title><body><p>${text}</p></body></html>`);
    spawnSync(process.execPath, [path.join(SKILL, 'scripts', 'before-after.js'), step, src, '--out', path.join(tmp, 'words')]);
  }
  const sheet = fs.readFileSync(path.join(tmp, 'words', 'before-after.html'), 'utf8');
  assert.match(sheet, /<main>[\s\S]*<ul>\n<li>after &quot;one&quot;[^<]*<\/li>\n<li>[^<]*milk<\/li>\n<\/ul>/);
  for (const name of ['recipe', 'editorial']) for (const side of ['before', 'after']) assert.match(read(`examples/${name}/${side}.html`), /<main>\n<article/);
  for (const side of ['before', 'after']) assert.equal(read(`examples/recipe/${side}.html`).split('<th scope="row">').length, 5);
});
