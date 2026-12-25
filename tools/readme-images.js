#!/usr/bin/env node
/**
 * Draws the README images from committed pages (spec 0038 V3).
 *
 *   node tools/readme-images.js        # needs the skill's Playwright and Chromium
 *
 * The recipe and the article are the pages in examples/. The dashboard, in
 * docs/evidence.md, is the untouched eval input beside the output of one
 * committed run with the skill. The pages are screenshots, never redrawn, and
 * every number on the images is read from the skill's own scripts while they
 * run. system-ui and Helvetica are whatever the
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
    const compose = async (name, width, body, css, height) => {
      const html = path.join(OUT, `.${name}.html`);
      fs.writeFileSync(html, `<!doctype html><html lang="en"><meta charset="utf-8"><style>${BASE}${css}</style><body>${body}</body></html>`);
      try {
        await page.setViewportSize({ width, height: height || 400 });
        await page.goto(pathToFileURL(html).href);
        await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
        await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: !height });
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

    const shot = async (key) => { await open(key); return data(await page.screenshot({ clip: { x: 0, y: 0, width: 1280, height: 800 } })); };
    const ab = await shot('articleBefore');
    const aa = await shot('articleAfter');
    const half = (W - 2 * M - 24) / 2;
    const panel = (src, n, cls) => `<div><div class="shot"><img src="${src}" width="${half - 2}"></div><p class="num ${cls}">${n}</p><p class="unit">characters per line</p></div>`;
    await compose('article-before-after', W, `<div class="two">${panel(ab, lines.before, 'red')}${panel(aa, lines.after, '')}</div>`, `
      body { padding: ${M}px; }
      .two { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
      .num { font-size: 84px; line-height: 88px; letter-spacing: -0.02em; margin-top: 14px; }
      .unit { font-size: 24px; line-height: 30px; }`);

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
    // The amounts column, cut at the same place on both pages.
    const amounts = async (key, first) => {
      await openRecipe(key);
      const r = await phrase(first);
      const clip = { x: 320, y: r.y + r.height / 2 - 14, width: 152, height: 152 };
      return `<img src="${await snap(clip)}" width="${clip.width * ZOOM}">`;
    };
    const full = {};
    const top = {};
    for (const key of ['recipeBefore', 'recipeAfter']) {
      await openRecipe(key);
      full[key] = await snap({ x: 0, y: 16, width: 496, height: 840 });
      top[key] = await snap({ x: 0, y: 28, width: 496, height: 330 });
    }
    await compose('recipe-before-after', W, `<div class="two">
      <div><p>Before</p><div class="shot"><img src="${full.recipeBefore}" width="486"></div></div>
      <div><p>After</p><div class="shot"><img src="${full.recipeAfter}" width="486"></div></div></div>`, `
      body { padding: 8px 6px 6px; }
      .two { display: grid; grid-template-columns: 488px 488px; gap: 12px; }
      .two p { font-size: 22px; line-height: 40px; padding-left: 24px; }
      .two div + div p { color: #b33a32; font-style: italic; }`);

    const DETAILS = [
      ['Quotes', ['"pulla", and it\'s'], ['“', 'pulla', '”, and it’s'], 1, 1],
      ['Ranges, fractions', ['12-16 buns, 2 1/2 hours'], ['12–16 buns, 2½\u00a0hours'], 1, 1],
      ['Figures in a sentence', ['1958 on, in a 30 x 40 cm'], ['1958 on, in a 30\u00a0×\u00a040\u00a0cm'], 1, 1],
    ];
    const rows = [];
    for (const [name, was, is, bleedWas, bleedIs] of DETAILS) rows.push([name, await crop('recipeBefore', was, bleedWas), await crop('recipeAfter', is, bleedIs)]);
    rows.push(['Figures in a column', await amounts('recipeBefore', '250 ml'), await amounts('recipeAfter', '250')]);
    await compose('recipe-details', W, rows.map(([name, was, is]) => `<div class="row"><p>${name}</p><div>${was}</div><div>${is}</div></div>`).join(''), `
      body { padding: 14px 24px; background: #fbf7f0; }
      .row { display: grid; grid-template-columns: 180px 372px 372px; gap: 14px; align-items: center; padding: 16px 0; border-top: 1px solid #e4dacb; }
      .row:first-child { border-top: 0; }
      .row p { font-size: 21px; line-height: 27px; color: #6b5f57; }`);

    // The social card: the top of the same pair, large enough for a feed.
    const wordmark = `data:image/svg+xml;base64,${fs.readFileSync(path.join(ROOT, '.github', 'brand', 'wordmark-primary.svg')).toString('base64')}`;
    await compose('social-preview', 1280, `
      <img class="word" src="${wordmark}">
      <h1>The same page, <em class="red">fine-tuned.</em></h1>
      <div class="two"><div class="shot"><img src="${top.recipeBefore}" width="558"></div><div class="shot"><img src="${top.recipeAfter}" width="558"></div></div>`, `
      body { padding: 36px 64px; height: 640px; }
      .word { height: 52px; }
      h1 { font-size: 76px; line-height: 84px; font-weight: 400; letter-spacing: -0.02em; margin: 14px 0 22px; }
      .two { display: grid; grid-template-columns: 560px 560px; gap: 32px; }`, 640);
  } finally {
    await browser.close();
  }
  console.log(`dashboard: ${before.high} HIGH before, none after; article: ${lines.before} and ${lines.after} characters per line`);
}

if (require.main === module) draw().catch((e) => { console.error(e.message); process.exit(1); });

module.exports = { PAGES };
