#!/usr/bin/env node
/**
 * Checks the type on one page and writes a report anyone can read (spec 0043).
 *
 *   npx github:PetriLahdelma/measured-type https://example.com
 *   npx github:PetriLahdelma/measured-type page.html --out report.html
 *
 * No agent is needed. It opens the page in Playwright's Chromium, or in the
 * Chrome or Edge already on the computer, and sends nothing anywhere else.
 * Exit code 0 when the report is written, 2 when nothing could be checked. To
 * gate a build, use skills/measured-typography/scripts/page-audit.js instead.
 */
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { audit } = require('../skills/measured-typography/scripts/page-audit.js');
const { HEAD, html, summary } = require('./report.js');

const USAGE = 'usage: measured-type <address or file.html> [--out measured-type-report.html]';
class UsageError extends Error {}

// A path that exists is a file; anything else that looks like a web address is one.
function target(arg) {
  if (/^(https?|file):\/\//i.test(arg)) return arg;
  if (fs.existsSync(arg)) {
    if (fs.statSync(arg).isDirectory()) throw new UsageError(`${arg} is a folder: name the page in it, such as ${path.join(arg, 'index.html')}`);
    return pathToFileURL(path.resolve(arg)).href;
  }
  if (/^localhost(:\d+)?(\/|$)|^127\.0\.0\.1(:\d+)?(\/|$)/i.test(arg)) return `http://${arg}`;
  // A bare page.html is a file that is missing; example.com/page.html is an address.
  const host = /^([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})(?::\d+)?(?:[/?#]\S*)?$/i.exec(arg);
  if (host && !/\.html?$/i.test(host[1])) return `https://${arg}`;
  throw new UsageError(`${arg} is not a file here or a web address`);
}

// What the report calls the page. Reports get passed on, so a file goes without its folders and an
// address without its query, which can hold a token, or its sign-in details.
function source(url) {
  const u = new URL(url);
  if (u.protocol === 'file:') {
    const file = path.posix.basename(u.pathname);
    try { return decodeURIComponent(file); } catch { return file; } // a stray % in a typed file: address
  }
  return `${u.host}${u.pathname.replace(/\/$/, '')}`;
}

// Playwright's own Chromium first, then a browser the computer already has.
async function launch(chromium = require('playwright').chromium) {
  for (const options of [{}, { channel: 'chrome' }, { channel: 'msedge' }]) {
    try { return await chromium.launch(options); } catch { /* not installed: try the next */ }
  }
  throw new UsageError('no browser to open the page in: install Chrome, or run npx playwright install chromium');
}

// A report may replace an earlier report, and no other file.
function checkOut(out) {
  if (fs.existsSync(out) && (fs.statSync(out).isDirectory() || !fs.readFileSync(out, 'utf8').startsWith(HEAD))) {
    throw new UsageError(`${out} is there already and is not a report: choose another name with --out`);
  }
}

async function pictures(browser, url) {
  const out = [];
  for (const [width, height] of [[1280, 900], [375, 800]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const title = await page.title();
    const lang = await page.evaluate(() => document.documentElement.lang);
    out.push({ width, height, title, lang, data: (await page.screenshot({ type: 'jpeg', quality: 70 })).toString('base64') });
    await page.close();
  }
  return out;
}

async function main(args) {
  if (args.includes('--help') || args.includes('-h')) { console.log(USAGE); return 0; }
  let out = 'measured-type-report.html';
  const rest = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out') { out = args[++i]; if (!out) throw new UsageError(USAGE); }
    else if (args[i].startsWith('--out=')) out = args[i].slice(6);
    else if (args[i].startsWith('-')) throw new UsageError(`unknown option ${args[i]}; ${USAGE}`);
    else rest.push(args[i]);
  }
  if (rest.length !== 1) throw new UsageError(USAGE);
  const url = target(rest[0]);
  checkOut(out);
  const browser = await launch();
  try {
    console.log(`Reading ${url}. This takes up to a minute.\n`);
    const report = await audit(url, { browser });
    const shots = await pictures(browser, url);
    fs.writeFileSync(out, html(report, { name: shots[0].title.trim() || source(url), lang: shots[0].lang, source: source(url), pictures: shots }));
    console.log(`${summary(report)}\nThe report, with what to change: ${path.resolve(out)}`);
  } finally {
    await browser.close();
  }
  return 0;
}

if (require.main === module) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (err) => {
    console.error(err instanceof UsageError ? err.message : `nothing was checked: ${String(err.message).split('\n')[0]}`);
    process.exitCode = 2;
  });
}

module.exports = { target, source, launch, checkOut };
