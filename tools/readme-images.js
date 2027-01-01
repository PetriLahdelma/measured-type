#!/usr/bin/env node
/**
 * Draws the README images from committed pages (spec 0038 V3).
 *
 *   node tools/readme-images.js        # needs the skill's Playwright and Chromium
 *
 * The recipe and the article are the pages in examples/. The dashboard, in
 * docs/evidence.md, is the untouched eval input beside the output of one
 * committed run with the skill. The pages are screenshots, never redrawn, and
 * every number on the images is measured while they are drawn. system-ui and Helvetica are whatever the
 * machine has, so a redraw on another system changes those letterforms.
 */
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const SKILL = path.join(ROOT, 'skills', 'measured-typography');
const OUT = path.join(ROOT, 'docs', 'images');
const FONTS = path.join(ROOT, 'evals', 'ofl-feature-check', 'files', 'fonts');
const PAGES = {
  recipeBefore: 'examples/recipe/before.html',
  recipeAfter: 'examples/recipe/after.html',
  dashboardBefore: 'evals/h2h-dashboard/files/dashboard.html',
  dashboardAfter: 'evals/results/h2h-2/runs/h2h-dashboard/epuilv/outputs/dashboard.fixed.html',
  articleBefore: 'examples/editorial/before.html',
  articleAfter: 'examples/editorial/after.html',
};

const file = (key) => path.join(ROOT, PAGES[key]);
const run = (script, args) => spawnSync(process.execPath, [path.join(SKILL, 'scripts', script), ...args], { encoding: 'utf8' });

function audit(key) {
  const r = run('page-audit.js', [file(key)]);
  if (r.status !== 0 && r.status !== 1) throw new Error(`page-audit.js on ${PAGES[key]} exited ${r.status}: ${r.stderr}`);
  const verdict = /^Verdict: (Block|Approve)(?: \((\d+) HIGH\))?/m.exec(r.stdout);
  if (!verdict) throw new Error(`no verdict for ${PAGES[key]}`);
  return { approved: verdict[1] === 'Approve', high: Number(verdict[2] || 0), clean: /^No typography findings/m.test(r.stdout), text: r.stdout };
}

function charactersPerLine(key) {
  const r = run('measure-line.js', [file(key), '.prose > p:not(.kicker):not(.standfirst)', '--width', '1280']);
  const m = /: ([\d.]+) chars\/line/.exec(r.stdout);
  if (!m) throw new Error(`no measure for ${PAGES[key]}: ${r.stdout}${r.stderr}`);
  return Math.round(Number(m[1]));
}

const face = (name, style) => `@font-face { font-family: "Source Serif 4"; font-style: ${style}; font-weight: 200 900; src: url("${pathToFileURL(path.join(FONTS, name)).href}"); }`;
const BASE = `
${face('SourceSerif4[opsz,wght].ttf', 'normal')}
${face('SourceSerif4-Italic[opsz,wght].ttf', 'italic')}
* { box-sizing: border-box; margin: 0; }
body { font-family: "Source Serif 4", serif; color: #20211f; background: #f4f0e9; font-variant-numeric: lining-nums; }
.red { color: #b33a32; }
img { display: block; }
.shot { border: 1px solid #cfcabf; background: #fff; position: relative; overflow: hidden; }
`;
const data = (png) => `data:image/png;base64,${png.toString('base64')}`;

// Where a picture of a page may end: the first place at or below `from` with no line of text within
// `pad` of it in any of the pages. `pages` holds the [top, bottom] of every line in each page.
function clearCut(pages, from, pad = 2) {
  const lines = pages.flat().sort((a, b) => a[0] - b[0]);
  let y = from;
  for (const [top, bottom] of lines) if (y > top - pad && y < bottom + pad) y = bottom + pad;
  return y;
}

// The lines of the open page, without the space a typeface keeps above and below its letters.
const textLines = (page) => page.evaluate(() => {
  const out = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.data.trim()) continue;
    const r = document.createRange();
    r.selectNodeContents(n);
    for (const b of r.getClientRects()) out.push([b.top + scrollY + b.height * 0.1, b.bottom + scrollY - b.height * 0.1]);
  }
  return out;
});
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

async function draw() {
  const { chromium } = require(require.resolve('playwright', { paths: [SKILL] }));
  const before = audit('dashboardBefore');
  const after = audit('dashboardAfter');
  if (before.approved || !after.approved || !after.clean) throw new Error('the dashboard verdicts are not Block and then a clean Approve');
  const faint = /section\.kpis > div\.kpi > p\.kpi-label`, `thead > tr > th` \| ([\d.]+):1/.exec(before.text);
  if (!faint) throw new Error('the audit no longer reports the column heads');
  // The point of the recipe pair: the page was already fine.
  if (!audit('recipeBefore').approved || !audit('recipeAfter').approved) throw new Error('the audit no longer approves both recipe pages');
  const lines = { before: charactersPerLine('articleBefore'), after: charactersPerLine('articleAfter') };
  fs.mkdirSync(OUT, { recursive: true });

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
    const open = async (key) => { await page.goto(pathToFileURL(file(key)).href); await page.evaluate(() => document.fonts.ready); };
    const rects = (selector) => page.$$eval(selector, (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }));
    const fine = await browser.newPage({ deviceScaleFactor: 3 }); // for the drawings that phones show
    const compose = async (name, width, body, css, { height, dir = OUT, clear = false, page: on = page } = {}) => {
      const html = path.join(OUT, `.${name}.html`);
      fs.writeFileSync(html, `<!doctype html><html lang="en"><meta charset="utf-8"><style>${BASE}${css}</style><body>${body}</body></html>`);
      try {
        await on.setViewportSize({ width, height: height || 400 });
        await on.goto(pathToFileURL(html).href);
        await on.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
        await on.screenshot({ path: path.join(dir, `${name}.png`), fullPage: !height, omitBackground: clear });
      } finally {
        fs.unlinkSync(html);
        await page.setViewportSize({ width: 1280, height: 900 });
      }
    };

    // The table of each dashboard, with the page's own margins round it.
    const PAD = 14;
    const table = async (key) => {
      await open(key);
      const [t] = await rects('table');
      const clip = { x: t.x - PAD, y: t.y - PAD, width: t.width + 2 * PAD, height: t.height + PAD + 6 };
      return { clip, src: data(await page.screenshot({ clip })) };
    };
    const b = await table('dashboardBefore');
    const cut = (await rects('td .name'))[0];
    const dots = await rects('td .dot');
    const digits = await rects('tbody td:nth-child(3)');
    const heads = (await rects('thead th')).slice(2);
    const a = await table('dashboardAfter');

    const W = 1000;
    const M = 36;
    const inner = W - 2 * M - 2;
    const k = inner / b.clip.width;
    const span = (rs) => { const x = Math.min(...rs.map((r) => r.x)); const y = Math.min(...rs.map((r) => r.y)); return { x, y, width: Math.max(...rs.map((r) => r.x + r.width)) - x, height: Math.max(...rs.map((r) => r.y + r.height)) - y }; };
    const mark = (r, n, grow = 4) => `<i class="mark" style="left:${(r.x - b.clip.x - grow) * k}px;top:${(r.y - b.clip.y - grow) * k}px;width:${(r.width + 2 * grow) * k}px;height:${(r.height + 2 * grow) * k}px"><b>${n}</b></i>`;
    const digitBox = { ...span(digits), width: 74 };
    const headBox = { ...span(heads.slice(1)), width: 206 };
    const label = (word, count, cls) => `<p class="label"><span>${word}</span><span class="${cls}">${count}</span></p>`;
    await compose('dashboard-before-after', W, `
      <p class="prompt">“Our ops dashboard is hard to scan and people misread it. <em>Fix it.</em>”</p>
      ${label('Before', plural(before.high, 'blocking finding'), 'red')}
      <div class="shot"><img src="${b.src}" width="${inner}">${mark(cut, 1)}${mark(span(dots), 2, 8)}${mark(digitBox, 3, 0)}${mark(headBox, 4, -2)}</div>
      <p class="key"><span><b>1</b> name cut off</span><span><b>2</b> status by colour alone</span><span><b>3</b> digits out of line</span><span><b>4</b> labels at ${faint[1]}:1</span></p>
      ${label('After', 'no findings', '')}
      <div class="shot"><img src="${a.src}" width="${inner}"></div>`, `
      body { padding: 30px ${M}px 36px; }
      .prompt { font-size: 31px; line-height: 38px; letter-spacing: -0.01em; }
      .label { display: flex; justify-content: space-between; align-items: baseline; font-size: 25px; font-weight: 600; line-height: 32px; margin: 24px 0 8px; }
      .mark { position: absolute; border: 2px solid #b33a32; border-radius: 4px; }
      .mark b, .key b { font: 600 15px/22px "Source Serif 4"; font-variant-numeric: lining-nums; color: #fff; background: #b33a32; width: 22px; height: 22px; border-radius: 50%; text-align: center; display: inline-block; }
      .mark b { position: absolute; right: -12px; top: -12px; }
      .key { display: flex; justify-content: space-between; font-size: 20px; line-height: 26px; margin-top: 12px; }
      .key b { margin-right: 4px; }`);

    const articles = {};
    for (const key of ['articleBefore', 'articleAfter']) { await open(key); articles[key] = await textLines(page); }
    // 12px is more than the space between two lines of a paragraph, so the cut falls between blocks.
    const shot = async (key, from) => {
      const height = Math.ceil(clearCut(Object.values(articles), from, 12));
      await page.setViewportSize({ width: 1280, height });
      await open(key);
      const src = data(await page.screenshot());
      await page.setViewportSize({ width: 1280, height: 900 });
      return src;
    };
    const ab = await shot('articleBefore', 780);
    const aa = await shot('articleAfter', 780);
    const half = (W - 2 * M - 24) / 2;
    const panel = (src, n, cls) => `<div><div class="shot"><img src="${src}" width="${half - 2}"></div><p class="num ${cls}">${n}</p><p class="unit">characters per line</p></div>`;
    await compose('article-before-after', W, `<div class="two">${panel(ab, lines.before, 'red')}${panel(aa, lines.after, '')}</div>`, `
      body { padding: ${M}px; }
      .two { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
      .num { font-size: 84px; line-height: 88px; letter-spacing: -0.02em; margin-top: 14px; }
      .unit { font-size: 24px; line-height: 30px; }`);

    // The same pair with its measurements, for examples/editorial/ and docs/evidence.md.
    const facts = async (key) => {
      await open(key);
      const look = () => page.evaluate(() => {
        const css = (sel) => getComputedStyle(document.querySelector(sel));
        return { heading: parseFloat(css('h1').fontSize), align: css('.prose > p:not(.kicker):not(.standfirst)').textAlign, hyphens: css('.prose').hyphens, figures: css('td').fontVariantNumeric, minus: document.querySelector('table').innerText.includes('\u2212') };
      });
      const at100 = await look();
      await page.setViewportSize({ width: 640, height: 450 }); // what a 1280px window is at 200% zoom
      const at200 = await look();
      await page.setViewportSize({ width: 1280, height: 900 });
      return [
        ['Heading growth at 200% zoom', `${((2 * at200.heading) / at100.heading).toFixed(2)}×`],
        ['Body text', at100.align === 'justify' ? 'justified' : `ragged${at100.hyphens === 'auto' ? ', hyphenated' : ''}`],
        ['Negative numbers', at100.minus ? 'true minus sign' : 'hyphen'],
        ['Figures in the table', /lining-nums tabular-nums/.test(at100.figures) ? 'tabular lining, declared' : 'left to the font'],
      ];
    };
    const tall = [await shot('articleBefore', 980), await shot('articleAfter', 980)];
    const column = (title, src, rows, cls) => `<div><h2>${title}</h2><div class="shot"><img src="${src}" width="${half - 2}"></div>${rows.map(([what, value]) => `<p class="fact"><span>${what}</span><span class="${cls}">${value}</span></p>`).join('')}</div>`;
    await compose('before-after', W, `<h1>The same article, before and after the skill.</h1><div class="two">
      ${column('Before: template defaults', tall[0], [['Characters per line', lines.before], ...await facts('articleBefore')], 'red')}
      ${column('After: set with Measured Type', tall[1], [['Characters per line', lines.after], ...await facts('articleAfter')], '')}</div>
      <p class="how">Both pages in a 1280px window in Chromium. Numbers measured with scripts/measure-line.js and computed styles. The files are in examples/editorial/.</p>`, `
      body { padding: ${M}px; }
      h1 { font-size: 42px; line-height: 50px; font-weight: 400; letter-spacing: -0.01em; }
      h2 { font-size: 20px; line-height: 28px; font-weight: 600; margin: 20px 0 10px; }
      .two { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
      .shot { margin-bottom: 10px; }
      .fact { display: flex; justify-content: space-between; font-size: 18px; line-height: 24px; padding: 7px 0; border-bottom: 1px solid #cfcabf; }
      .fact:last-child { border: 0; padding-bottom: 0; }
      .how { font-size: 16px; line-height: 22px; color: #5f5e58; margin-top: 20px; padding-top: 12px; border-top: 1px solid #cfcabf; text-wrap: balance; }`, { dir: path.join(ROOT, 'examples', 'editorial') });

    // The recipe, set twice, in a narrow window so the type is large enough to judge.
    const NARROW = { width: 496, height: 900 };
    const recipe = await browser.newPage({ viewport: NARROW, deviceScaleFactor: 4 });
    const openRecipe = async (key) => { await recipe.goto(pathToFileURL(file(key)).href); await recipe.evaluate(() => document.fonts.ready); };
    const snap = async (clip) => data(await recipe.screenshot({ clip }));
    // The box of a phrase; phrases sit inside one text node and on one line.
    const phrase = (text) => recipe.evaluate((t) => {
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const at = n.data.indexOf(t);
        if (at === -1) continue;
        const r = document.createRange();
        r.setStart(n, at);
        r.setEnd(n, at + t.length);
        const box = r.getBoundingClientRect();
        return { x: box.x, y: box.y, width: box.width, height: box.height };
      }
      throw new Error(`"${t}" is not on the page`);
    }, text);
    const ZOOM = 1.8;
    const crop = async (key, parts, bleed) => {
      await openRecipe(key);
      const boxes = [];
      for (const part of parts) boxes.push(await phrase(part));
      const r = span(boxes);
      const clip = { x: r.x - bleed, y: r.y + r.height / 2 - 12, width: r.width + 2 * bleed, height: 25 };
      return `<img src="${await snap(clip)}" width="${clip.width * ZOOM}">`;
    };
    // The amounts, from the widest figure to the end of the rules, so both start at the column's edge.
    const amounts = async (key, first, widest) => {
      await openRecipe(key);
      const r = await phrase(first);
      const x = (await phrase(widest)).x - 1;
      const clip = { x, y: r.y + r.height / 2 - 14, width: 472 - x, height: 152 };
      return `<img src="${await snap(clip)}" width="${clip.width * ZOOM}">`;
    };
    // The two pages from `y` on, both cut at the first gap past `to` that is clear in both.
    const KEYS = ['recipeBefore', 'recipeAfter'];
    const pairAt = async (width, y, to, pad) => {
      await recipe.setViewportSize({ width, height: 900 });
      const texts = [];
      for (const key of KEYS) { await openRecipe(key); texts.push(await textLines(recipe)); }
      // One height for both unless each has a cut of its own.
      const cuts = Array.isArray(to) ? to.map((from, i) => clearCut([texts[i]], from, pad)) : [1, 1].map(() => clearCut(texts, to, pad));
      const out = [];
      for (const [i, key] of KEYS.entries()) { await openRecipe(key); out.push(await snap({ x: 0, y, width, height: cuts[i] - y })); }
      await recipe.setViewportSize(NARROW);
      return out;
    };
    const full = await pairAt(496, 24, 850, 12);
    const top = await pairAt(496, 28, 352, 3);
    // On a phone each page ends with its first paragraph. The next line is close, so the card adds the margin.
    const ends = [];
    await recipe.setViewportSize({ width: 375, height: 900 });
    for (const key of KEYS) { await openRecipe(key); const e = await phrase('still in use.'); ends.push(e.y + e.height / 2); }
    const phone = await pairAt(375, 32, ends, 3);
    // Each page is a card with its name in it, on no ground, so that the pair sits on GitHub's light and dark pages alike.
    const cards = ([was, is], width) => `<div class="cards"><div class="shot"><p>Before</p><img src="${was}" width="${width}"></div><div class="shot"><p class="red">After</p><img src="${is}" width="${width}"></div></div>`;
    const CARDS = `
      body { background: none; }
      .cards { display: grid; gap: 12px; }
      .cards .shot { background: #fbf7f0; border-radius: 4px; }
      .cards p { font-style: italic; border-bottom: 1px solid #e4dacb; }`;
    await compose('recipe-before-after', W, cards(full, 492), `${CARDS}
      .cards { grid-template-columns: 494px 494px; }
      .cards p { font-size: 22px; line-height: 48px; padding-left: 24px; }`, { clear: true });
    await compose('recipe-before-after-narrow', 375, cards(phone, 373), `${CARDS}
      .cards .shot { padding-bottom: 18px; }
      .cards p { font-size: 18px; line-height: 40px; padding-left: 24px; }`, { clear: true, page: fine });

    const DETAILS = [
      ['Quotes', ['"pulla", and it\'s'], ['“', 'pulla', '”, and it’s'], 1, 1],
      ['Ranges, fractions', ['12-16 buns, 2 1/2 hours'], ['12–16 buns, 2½\u00a0hours'], 1, 1],
      ['Figures in a sentence', ['1958 on, in a 30 x 40 cm'], ['1958 on, in a 30\u00a0×\u00a040\u00a0cm'], 1, 1],
    ];
    const rows = [];
    for (const [name, was, is, bleedWas, bleedIs] of DETAILS) rows.push([name, await crop('recipeBefore', was, bleedWas), await crop('recipeAfter', is, bleedIs)]);
    rows.push(['Figures in a column', await amounts('recipeBefore', '250 ml', '1,100 g'), await amounts('recipeAfter', '250', '1,100')]);
    const SHEET = `
      body { background: none; }
      main { background: #fbf7f0; border: 1px solid #cfcabf; border-radius: 4px; }
      .row { display: grid; align-items: center; border-top: 1px solid #e4dacb; }
      .row p { color: #6b5f57; }
      .row.head { border-top: 0; }
      .row.head p { color: #2a2522; font-style: italic; }
      .row.head p.red { color: #b33a32; }`;
    const details = `<main><div class="row head"><p></p><p>Before</p><p class="red">After</p></div>${rows.map(([name, was, is]) => `<div class="row"><p>${name}</p><div>${was}</div><div>${is}</div></div>`).join('')}</main>`;
    await compose('recipe-details', W, details, `${SHEET}
      main { padding: 4px 24px 8px; }
      .row { grid-template-columns: 180px 372px 372px; gap: 14px; padding: 16px 0; }
      .row.head { padding: 10px 0; }
      .row p { font-size: 21px; line-height: 27px; }`, { clear: true });
    await compose('recipe-details-narrow', 375, details, `${SHEET}
      main { padding: 2px 13px 8px; }
      .row { grid-template-columns: 167px 167px; gap: 6px 12px; padding: 12px 0; align-items: start; }
      .row:not(.head) p { grid-column: 1 / -1; }
      .row.head { padding: 8px 0; }
      .row.head p:first-child { display: none; }
      .row p { font-size: 15px; line-height: 20px; }
      .row img { zoom: ${(167 / (194 * ZOOM)).toFixed(3)}; }`, { clear: true, page: fine });

    // The social card: the top of the same pair, large enough for a feed.
    const wordmark = `data:image/svg+xml;base64,${fs.readFileSync(path.join(ROOT, '.github', 'brand', 'wordmark-primary.svg')).toString('base64')}`;
    await compose('social-preview', 1280, `
      <img class="word" src="${wordmark}">
      <h1>The same page, <em class="red">fine-tuned.</em></h1>
      <div class="two"><div class="shot"><img src="${top[0]}" width="558"></div><div class="shot"><img src="${top[1]}" width="558"></div></div>`, `
      body { padding: 36px 64px; height: 640px; }
      .word { height: 52px; }
      h1 { font-size: 76px; line-height: 84px; font-weight: 400; letter-spacing: -0.02em; margin: 14px 0 22px; }
      .two { display: grid; grid-template-columns: 560px 560px; gap: 32px; }
      .two .shot { background: #fbf7f0; padding-bottom: 10px; }`, { height: 640 });
  } finally {
    await browser.close();
  }
  console.log(`dashboard: ${before.high} HIGH before, none after; article: ${lines.before} and ${lines.after} characters per line`);
}

if (require.main === module) draw().catch((e) => { console.error(e.message); process.exit(1); });

module.exports = { PAGES, clearCut };
