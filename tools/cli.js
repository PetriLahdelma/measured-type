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
const { audit, launchBrowser } = require('../skills/measured-typography/scripts/page-audit.js');
const { HEAD, html, summary } = require('./report.js');

const USAGE = 'usage: measured-type <address or file.html> [--out measured-type-report.html] [--patience seconds]';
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
    try { return await launchBrowser(chromium, options); } catch { /* not installed: try the next */ }
  }
  throw new UsageError('no browser to open the page in: install Chrome, or run npx playwright install chromium');
}

// A report may replace an earlier report, and no other file.
function checkOut(out) {
  if (!fs.statSync(path.dirname(path.resolve(out)), { throwIfNoEntry: false })?.isDirectory()) throw new UsageError(`there is no folder ${path.dirname(out)} to write the report in`);
  if (fs.existsSync(out) && (fs.statSync(out).isDirectory() || !fs.readFileSync(out, 'utf8').startsWith(HEAD))) {
    throw new UsageError(`${out} is there already and is not a report: choose another name with --out`);
  }
}

// Spec 0051 FR14: a page that stops answering after the audit ends the wait for its pictures as well.
async function pictures(browser, url, patience, limit = 120) {
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`${url} runs a script that never lets go of the page: no report was written`)), (patience + limit) * 1000); });
  return Promise.race([take(browser, url, patience), late]).finally(() => clearTimeout(timer));
}

function take(browser, url, patience) {
  return Promise.all([[1280, 900], [375, 800]].map(async ([width, height]) => { // both at once, so that they wait no longer than the audit (RB3)
    let shot;
    const page = await browser.newPage({ viewport: { width, height } });
    // Spec 0047 RB3: a file that never arrives does not hold the picture back, and a page that sends the
    // reader on by script is taken where it leads.
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    for (let hops = 0; ; hops++) {
      try {
        await page.waitForLoadState('load', { timeout: patience * 1000 }).catch(() => {});
        await page.evaluate(() => Promise.race([document.fonts.ready.then(() => 0), new Promise((r) => setTimeout(r, 3000, 0))]));
        const title = await page.title();
        const lang = await page.evaluate(() => document.documentElement.lang);
        shot = { width, height, title, lang, data: (await page.screenshot({ type: 'jpeg', quality: 70 })).toString('base64') };
        break;
      } catch (err) {
        if (hops === 3) throw err;
      }
    }
    await page.close();
    return shot;
  }));
}

async function main(args) {
  if (args.includes('--help') || args.includes('-h')) { console.log(USAGE); return 0; }
  let out = 'measured-type-report.html';
  let patience = 15; // seconds to wait for the page's files
  const rest = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out') { out = args[++i]; if (!out) throw new UsageError(USAGE); }
    else if (args[i].startsWith('--out=')) out = args[i].slice(6);
    else if (/^--patience(=|$)/.test(args[i])) {
      patience = Number(args[i].includes('=') ? args[i].split('=')[1] : args[++i]);
      if (!(patience > 0)) throw new UsageError('--patience needs a number of seconds, such as 30');
    }
    else if (args[i].startsWith('-')) throw new UsageError(`unknown option ${args[i]}; ${USAGE}`);
    else rest.push(args[i]);
  }
  if (rest.length !== 1) throw new UsageError(USAGE);
  const url = target(rest[0]);
  checkOut(out);
  const browser = await launch();
  try {
    console.log(`Reading ${url}. This takes up to a minute.\n`);
    const taken = pictures(browser, url, patience);
    taken.catch(() => {}); // the audit says what is wrong with a page first, and better
    const report = await audit(url, { browser, patience });
    const shots = await taken;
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

module.exports = { target, source, launch, checkOut, pictures };
