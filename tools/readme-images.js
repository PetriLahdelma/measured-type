#!/usr/bin/env node
/**
 * Draws the README images from committed pages (spec 0038 V3).
 *
 *   node tools/readme-images.js        # needs the skill's Playwright and Chromium
 *
 * The dashboard is the untouched eval input beside the output of one committed
 * run with the skill; the article is examples/editorial/. The pages are
 * screenshots, never redrawn, and every number on the images is read from the
 * skill's own scripts while they run. system-ui and Helvetica are whatever the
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

    // The social card: the status and number columns only, large enough for a feed.
    const columns = async (key) => {
      await open(key);
      const ths = await rects('thead th');
      const [t] = await rects('table');
      const top = ths[0].y;
      const from = ths[1].x - 6;
      const clip = { x: from, y: top, width: t.x + t.width - from, height: t.y + t.height - top };
      return data(await page.screenshot({ clip }));
    };
    const cb = await columns('dashboardBefore');
    const ca = await columns('dashboardAfter');
    const mark2 = data(fs.readFileSync(path.join(ROOT, '.github', 'brand', 'wordmark-primary.svg'))).replace('image/png', 'image/svg+xml');
    await compose('social-preview', 1280, `
      <img class="word" src="${mark2}">
      <h1>One prompt. <em class="red">${plural(before.high, 'blocking fault')}</em> to none.</h1>
      <div class="two"><div><p>Before</p><div class="shot"><img src="${cb}" width="558"></div></div><div><p>After</p><div class="shot"><img src="${ca}" width="558"></div></div></div>
      <p class="foot">An agent skill that fixes web typography and measures the result in a browser.</p>`, `
      body { padding: 44px 64px; height: 640px; }
      .word { height: 58px; }
      h1 { font-size: 72px; line-height: 80px; font-weight: 400; letter-spacing: -0.02em; margin: 26px 0 20px; }
      .two { display: grid; grid-template-columns: 560px 560px; gap: 32px; }
      .two p { font-size: 24px; line-height: 32px; font-weight: 600; margin-bottom: 6px; }
      .foot { position: absolute; bottom: 40px; font-size: 28px; line-height: 34px; }`, 640);
  } finally {
    await browser.close();
  }
  console.log(`dashboard: ${before.high} HIGH before, none after; article: ${lines.before} and ${lines.after} characters per line`);
}

if (require.main === module) draw().catch((e) => { console.error(e.message); process.exit(1); });

module.exports = { PAGES };
