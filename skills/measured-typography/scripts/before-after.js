#!/usr/bin/env node
/**
 * A before and after of the page being fine-tuned, and proof that its words
 * were kept (spec 0039).
 *
 *   node scripts/before-after.js before page.html     # first, before any edit
 *   node scripts/before-after.js after page.html      # once the edits are done
 *
 * The page is a file or a URL, such as a dev server. `before` records the
 * words, the typefaces and full-page pictures at 1280 and 375px. `after`
 * compares the words at both widths and draws before-after.html (both widths, side by side)
 * and before-after.png (the desktop pair).
 *
 * Options:
 *   --selector S   crop the pictures to the first element S matches; `after`
 *                  reuses the selector of the record. Words are always compared
 *                  over the whole page.
 *   --out DIR      where the files go (default .measured-type): a folder of
 *                  their own, which ignores itself in git
 *   --replace      let `before` replace an earlier record
 *
 * What counts as the same words: quotes, dashes, spaces, soft hyphens and the
 * ellipsis are set aside; x between numbers is ×, 1/2 is ½ and (c) is ©. A
 * minus sign, a decimal mark, a currency or percent sign and an apostrophe
 * still count. Words that only changed case are listed apart.
 *
 * Exit code 0 when every word was kept, 1 when one was added, dropped or
 * replaced, 2 when nothing could be compared. Requires Playwright: npm install
 * && npx playwright install chromium.
 */
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { loadPlaywright, needsInstall, revealAll, launchBrowser } = require('./page-audit.js');

const WIDTHS = [[1280, 'Desktop'], [375, 'Phone']];
const MAX_HEIGHT = 4000; // CSS px. Chromium cannot draw a picture much over 16,000 device px tall.
const MAX_EDITS = 2000; // past this many changed words the texts are not the same text

// ---------- the words ----------

// Two marks readText() leaves in the text where an inline element starts or ends. JOIN: the letters
// on both sides may be one word (a drop cap) or two (spans a stylesheet sets apart). RAISED: a
// superscript or subscript, so 10<sup>2</sup> is not 102.
const JOIN = '\u2064';
const RAISED = '\u2063';
const GAP = `[\\s${JOIN}${RAISED}]*`;
const FRACTIONS = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅐': '1/7', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅑': '1/9', '⅒': '1/10' };
const RAISED_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉';
const TOKEN = new RegExp([
  `[\\p{L}\\p{M}][\\p{L}\\p{M}\u200c\u200d${JOIN}${RAISED}]*`, // a word
  `\\p{Nd}[\\p{Nd}${JOIN}]*`, // a number, up to its decimal mark
  `(?<=\\p{Nd}${JOIN}*)[.,:/](?=${JOIN}*\\p{Nd})`, // the marks that change a number's value
  '[¬¦]', // a minus sign or a range and a possessive apostrophe, marked in tokens()
  '[%‰&@#*§¶]|(?!\\p{Sk})\\p{S}', // signs that carry meaning
].join('|'), 'gu');

// The apostrophe of "the cats' bowls" looks like a closing quote. It is one only if a quote is open.
function markPossessives(text) {
  let open = false;
  return text.replace(new RegExp(`(?<=(\\p{L}|\\p{N})?[${JOIN}${RAISED}]*)['‘’](?=[${JOIN}${RAISED}]*([\\p{L}\\p{N}])?)`, 'gu'), (mark, prev, next, at) => {
    if (prev && next) return mark;
    if (next) { open = true; return mark; }
    if (open) { open = false; return mark; }
    return /s[\u2063\u2064]*$/i.test(text.slice(Math.max(0, at - 8), at)) ? '¦' : mark;
  });
}

const OPERAND = `(?:\\p{Nd}|(?<![\\p{L}\\p{M}\\p{N}'’])\\p{L})`; // a digit, or a letter on its own as in x − 12

function tokens(text) {
  const t = markPossessives(text.normalize('NFC').replace(/[¬¦]/g, ' '))
    .replace(/[\u00ad\u200b\u2060\ufeff]/g, '')
    .replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅐⅛⅜⅝⅞⅑⅒]/g, (c) => ` ${FRACTIONS[c]} `)
    .replace(new RegExp(`[${RAISED_DIGITS}]+`, 'g'), (run) => ` ${[...run].map((c) => RAISED_DIGITS.indexOf(c) % 10).join('')} `)
    .replace(/\u2044/g, '/')
    .replace(/\(c\)/gi, '©').replace(/\(r\)/gi, '®').replace(/\(tm\)/gi, '™')
    .replace(new RegExp(`(?<=\\p{Nd}${GAP})[x×](?=${GAP}\\p{Nd})`, 'gu'), ' × ')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(new RegExp(`(?<=${OPERAND}${GAP})-+(?=${GAP}(?:\\p{Nd}|\\p{L}(?![\\p{L}\\p{M}\\p{N}'’])))`, 'gu'), '¬')
    .replace(new RegExp(`(?<![\\p{L}\\p{N}-][${JOIN}${RAISED}]*)-(?=[${JOIN}${RAISED}]*\\p{Nd})`, 'gu'), '¬');
  return [...t.matchAll(TOKEN)].map((m) => {
    const raw = m[0].replace(new RegExp(`[${JOIN}${RAISED}]`, 'g'), '').replace('¬', '-').replace('¦', '’');
    const joins = []; // where an element starts or ends inside the word, counted in its characters
    let at = 0;
    for (const c of m[0]) { if (c === JOIN) joins.push(at); else if (c !== RAISED) at += c.length; }
    return { raw, key: raw.toLowerCase(), joins };
  });
}

// The same letters, split or joined only where an element starts or ends: markup, not wording.
function sameLetters(gone, added) {
  const letters = (list) => list.map((t) => t.raw).join('').toLowerCase();
  if (letters(gone) !== letters(added)) return false;
  const [a, b] = [gone, added].map((list) => {
    const ends = new Set();
    const joins = new Set();
    let at = 0;
    for (const t of list) { for (const j of t.joins) joins.add(at + j); at += t.raw.length; ends.add(at); }
    return { ends, joins };
  });
  const covered = (x, y) => [...x.ends].every((e) => y.ends.has(e) || y.joins.has(e));
  return covered(a, b) && covered(b, a);
}

// The shortest edit script between two token lists (Myers, 1986), as pairs of runs that differ.
// Returns null past MAX_EDITS.
function differences(a, b) {
  let start = 0;
  while (start < a.length && start < b.length && a[start].key === b[start].key) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1].key === b[endB - 1].key) { endA--; endB--; }
  const n = endA - start;
  const m = endB - start;
  const at = (d) => d + MAX_EDITS + 1;
  const reach = new Int32Array(2 * MAX_EDITS + 3);
  const trace = [];
  let found = -1;
  for (let d = 0; d <= Math.min(n + m, MAX_EDITS) && found < 0; d++) {
    trace.push(reach.slice(at(-d - 1), at(d + 1) + 1));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && reach[at(k - 1)] < reach[at(k + 1)]) ? reach[at(k + 1)] : reach[at(k - 1)] + 1;
      while (x < n && x - k < m && a[start + x].key === b[start + x - k].key) x++;
      reach[at(k)] = x;
      if (x >= n && x - k >= m) { found = d; break; }
    }
  }
  if (found < 0) return null;
  const goneAt = new Set();
  const addedAt = new Set();
  for (let d = found, x = n, y = m; d > 0; d--) {
    const row = trace[d];
    const get = (k) => row[k + d + 1];
    const k = x - y;
    const down = k === -d || (k !== d && get(k - 1) < get(k + 1));
    const px = get(down ? k + 1 : k - 1);
    const py = px - (down ? k + 1 : k - 1);
    if (down) addedAt.add(start + py); else goneAt.add(start + px);
    x = px;
    y = py;
  }
  const runs = [];
  const pairs = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    const run = { i, j };
    while (goneAt.has(i)) i++;
    while (addedAt.has(j)) j++;
    if (i > run.i || j > run.j) runs.push({ gone: a.slice(run.i, i), added: b.slice(run.j, j), before: a.slice(Math.max(0, run.i - 3), run.i) });
    else pairs.push([a[i++], b[j++]]);
  }
  return { runs, pairs };
}

/**
 * Compares two texts by their words. Returns { words, changes, caseOnly }:
 * `changes` holds { after, gone, added } for each place that differs, where
 * `after` is up to three words that come before it.
 */
function compareWords(before, after) {
  const a = tokens(before);
  const b = tokens(after);
  const words = a.filter((t) => /[\p{L}\p{N}]/u.test(t.raw)).length;
  const diff = differences(a, b);
  if (!diff) return { words, changes: [{ after: '', gone: `${a.length} words and signs`, added: `${b.length} others: these are different texts` }], caseOnly: [] };
  const join = (list, key) => list.map((t) => t[key]).join(' ');
  const changes = diff.runs
    .filter((r) => !sameLetters(r.gone, r.added))
    .map((r) => ({ after: join(r.before, 'key'), gone: join(r.gone, 'raw'), added: join(r.added, 'raw') }));
  const caseOnly = [...new Set(diff.pairs.filter(([x, y]) => x.raw !== y.raw).map(([x, y]) => `${x.raw} > ${y.raw}`))];
  return { words, changes, caseOnly };
}

// Runs inside the page: all its text, shown or not, the first family of each typeface in use, and
// what this script cannot read (shadow roots are counted from outside, where closed ones show too).
function readText([JOIN, RAISED]) {
  const skip = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT']);
  const inline = new Set('A ABBR B BDI BDO BIG CITE CODE DATA DEL DFN EM FONT I INS KBD MARK Q RUBY S SAMP SMALL SPAN STRONG TIME TT U VAR WBR'.split(' '));
  const out = [];
  const families = new Set();
  const cannot = { drawn: 0, frames: 0, shadows: 0 };
  (function walk(el) {
    if (skip.has(el.tagName)) return;
    if (/^I?FRAME$/.test(el.tagName)) { cannot.frames++; return; }
    for (const pseudo of ['::before', '::after']) {
      const parts = getComputedStyle(el, pseudo).content.replace(/url\("(?:[^"\\]|\\.)*"\)/g, '').match(/"(?:[^"\\]|\\.)*"|counters?\(|\//g) || [];
      const alt = parts.indexOf('/'); // what follows a slash is alternative text, not drawn
      if ((alt < 0 ? parts : parts.slice(0, alt)).some((p) => p.startsWith('counter') || /[\p{L}\p{N}]/u.test(p))) cannot.drawn++;
    }
    const mark = /^SU[BP]$/.test(el.tagName) ? RAISED : inline.has(el.tagName) ? JOIN : '\n';
    out.push(mark);
    for (const node of el.childNodes) {
      if (node.nodeType === 1) walk(node);
      else if (node.nodeType === 3) {
        out.push(node.data);
        if (node.data.trim() && el.checkVisibility()) families.add(getComputedStyle(el).fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, ''));
      }
    }
    out.push(mark);
  })(document.body);
  return { text: out.join(''), typefaces: [...families].sort(), cannot };
}

// ---------- the page ----------

class UsageError extends Error {}

async function shadowRoots(page) {
  const cdp = await page.context().newCDPSession(page);
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  let count = 0;
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    count += (node.shadowRoots || []).filter((r) => r.shadowRootType !== 'user-agent').length;
    stack.push(...(node.children || []));
  }
  await cdp.detach();
  return count;
}

async function capture(browser, target, selector) {
  const url = /^[a-z]+:\/\//i.test(target) ? target : pathToFileURL(path.resolve(target)).href;
  const state = { target, recorded: new Date().toISOString(), selector, cut: {}, views: {} };
  const pictures = {};
  for (const [width] of WIDTHS) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
    const response = await page.goto(url, { waitUntil: 'load' });
    if (response && response.status() >= 400) throw new UsageError(`${url} answered ${response.status()}: this is an error response, not the page`);
    await page.evaluate(() => document.fonts.ready);
    await revealAll(page);
    const view = await page.evaluate(readText, [JOIN, RAISED]);
    view.cannot.shadows = await shadowRoots(page);
    if (!tokens(view.text).length) throw new UsageError(`${target} has no text to compare at ${width}px`);
    state.views[width] = view;
    const box = await page.evaluate((sel) => {
      if (!sel) return { x: 0, y: 0, width: innerWidth, height: document.documentElement.scrollHeight };
      let el;
      try { el = document.querySelector(sel); } catch { return 'invalid'; }
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return r.width && r.height ? { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height } : null;
    }, selector || null);
    if (box === 'invalid') throw new UsageError(`--selector ${selector} is not a CSS selector`);
    if (!box) throw new UsageError(`--selector ${selector} matches nothing on show at ${width}px`);
    state.cut[width] = box.height > MAX_HEIGHT;
    pictures[width] = await page.screenshot({ fullPage: true, animations: 'disabled', clip: { ...box, height: Math.min(box.height, MAX_HEIGHT) } });
    await page.close();
  }
  return { state, pictures };
}

// ---------- the sheet ----------

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function sheet(before, after, lines) {
  const pair = ([width, name]) => {
    const figure = (side, state) => `<figure><figcaption>${side}${state.cut[width] ? `, the first ${MAX_HEIGHT}px` : ''}</figcaption><img src="${side.toLowerCase()}-${width}.png" alt="The page ${side.toLowerCase()} the changes, ${width}px wide"></figure>`;
    return `<section id="w${width}">\n<h2>${name}, ${width}px</h2>\n<div class="pair">${figure('Before', before)}${figure('After', after)}</div>\n</section>`;
  };
  // The places that differ start with a hyphen on the command line; here they are a list.
  const notes = lines.map((l) => (l.startsWith('- ') ? `<li>${esc(l.slice(2))}</li>` : `<p>${esc(l)}</p>`)).join('\n')
    .replace(/<li>[\s\S]*<\/li>/, (items) => `<ul>\n${items}\n</ul>`);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Before and after</title>
<style>
:root { color-scheme: light dark; --ink: #20211f; --soft: #56554f; --ground: #ecebe7; --rule: #c9c7c0; }
@media (prefers-color-scheme: dark) { :root { --ink: #e8e5de; --soft: #aaa69c; --ground: #1a1a18; --rule: #3b3a36; } }
body { margin: 0; padding-block: 2.5rem; color: var(--ink); background: var(--ground); font: 1rem/1.5 system-ui, sans-serif; }
h1, p, section { padding-inline: 1.5rem; }
h1 { margin: 0 0 0.75rem; font-size: 1.75rem; line-height: 1.2; }
p { margin: 0; max-inline-size: 36em; overflow-wrap: anywhere; }
p + p, ul + p { margin-block-start: 0.25rem; }
ul { margin-block: 0.25rem; padding-inline: 2.75rem 1.5rem; max-inline-size: 36em; overflow-wrap: anywhere; }
section { padding-block: 2.5rem 1.5rem; }
h2 { margin: 0 0 1rem; font-size: 1.25rem; line-height: 1.3; }
.pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.5rem; align-items: start; }
#w375 .pair { max-inline-size: 50rem; }
@media (max-width: 40rem) { h1, p, section { padding-inline: 1rem; } .pair { gap: 1rem; } #w1280 .pair { grid-template-columns: minmax(0, 1fr); } }
figure { margin: 0; }
figcaption { margin-block-end: 0.5rem; color: var(--soft); }
img { display: block; max-inline-size: 100%; block-size: auto; outline: 1px solid var(--rule); }
</style>
</head>
<body>
<main>
<h1>Before and after</h1>
${notes}
${WIDTHS.map(pair).join('\n')}
</main>
</body>
</html>
`;
}

// ---------- the command ----------

function report(before, after) {
  // A page can show other words on a phone, so both widths are compared; what differs at both is said once.
  const [wide, narrow] = WIDTHS.map(([w]) => compareWords(before.views[w].text, after.views[w].text));
  const say = (c) => `- ${c.after ? `after "${c.after}"` : 'at the start'}, ${[c.gone && `gone: ${c.gone}`, c.added && `new: ${c.added}`].filter(Boolean).join('; ')}`;
  const changes = wide.changes.map(say);
  for (const line of narrow.changes.map(say)) if (!changes.includes(line)) changes.push(`${line}, at ${WIDTHS[1][0]}px`);
  const caseOnly = [...new Set([...wide.caseOnly, ...narrow.caseOnly])];
  const lines = [];
  if (!changes.length) lines.push(`Words: all ${wide.words} kept (quotes, dashes and spaces set aside)`);
  else {
    lines.push(`Words: ${changes.length} ${changes.length === 1 ? 'place differs' : 'places differ'}`, ...changes.slice(0, 20));
    if (changes.length > 20) lines.push(`- and ${changes.length - 20} more`);
  }
  if (caseOnly.length) lines.push(`Case only: ${caseOnly.slice(0, 20).join(', ')}${caseOnly.length > 20 ? ` and ${caseOnly.length - 20} more` : ''}`);
  const views = [before, after].map((s) => Object.values(s.views));
  const faces = WIDTHS.map(([w]) => [before, after].map((s) => s.views[w].typefaces.join(', ')));
  const changed = faces.map(([was, now]) => was !== now);
  if (!changed.includes(true)) lines.push(`Typefaces: the same (${[...new Set(views[1].flatMap((v) => v.typefaces))].sort().join(', ')})`);
  else if (String(faces[0]) === String(faces[1])) lines.push(`Typefaces: changed, before ${faces[0][0]}, after ${faces[0][1]}`);
  else faces.forEach(([was, now], i) => { if (changed[i]) lines.push(`Typefaces: changed at ${WIDTHS[i][0]}px, before ${was}, after ${now}`); });
  const has = (key) => views.flat().some((v) => v.cannot[key] > 0);
  const unread = [has('drawn') && 'text the stylesheet draws (::before, ::after)', has('frames') && 'text in frames', has('shadows') && 'text in shadow roots'].filter(Boolean);
  if (unread.length) lines.push(`Not verified: ${unread.join('; ')}`);
  return { lines, kept: !changes.length };
}

const DRAWN = [...WIDTHS.map(([w]) => `after-${w}.png`), 'before-after.html', 'before-after.png'];
const OURS = new Set(['.gitignore', 'before.json', ...WIDTHS.map(([w]) => `before-${w}.png`), ...DRAWN, '.DS_Store', 'Thumbs.db']);

// Builds the record beside its folder and moves it into place whole, so an interrupted run leaves
// the earlier record as it was and two runs cannot mix their files.
function saveRecord(out, state, pictures, replace) {
  const draft = `${out}.${process.pid}.new`;
  const old = `${out}.${process.pid}.old`;
  try {
    fs.mkdirSync(draft, { recursive: true });
    fs.writeFileSync(path.join(draft, '.gitignore'), '*\n');
    for (const [width] of WIDTHS) fs.writeFileSync(path.join(draft, `before-${width}.png`), pictures[width]);
    fs.writeFileSync(path.join(draft, 'before.json'), `${JSON.stringify(state, null, 2)}\n`);
    if (fs.existsSync(out)) {
      if (replace) fs.renameSync(out, old);
      else fs.rmdirSync(out); // empty when main() looked; fails if another run has filled it since
    }
    try { fs.renameSync(draft, out); } catch (err) {
      if (fs.existsSync(old)) fs.renameSync(old, out);
      throw err;
    }
    fs.rmSync(old, { recursive: true, force: true });
  } finally {
    fs.rmSync(draft, { recursive: true, force: true });
  }
}

const USAGE = 'usage: before-after.js before|after <url|file.html> [--selector S] [--out DIR] [--replace]';

function parseArgs(argv) {
  const opts = { out: '.measured-type' };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--replace') opts.replace = true;
    else if (argv[i] === '--out' || argv[i] === '--selector') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw new UsageError(`${argv[i - 1]} needs a value; ${USAGE}`);
      opts[argv[i - 1].slice(2)] = value;
    } else if (argv[i].startsWith('--')) throw new UsageError(`unknown option ${argv[i]}; ${USAGE}`);
    else rest.push(argv[i]);
  }
  if (rest.length !== 2 || !['before', 'after'].includes(rest[0])) throw new UsageError(USAGE);
  return { ...opts, step: rest[0], target: rest[1] };
}

async function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) { console.log(USAGE); return 0; }
  const opts = parseArgs(argv);
  const out = path.resolve(opts.out);
  const file = (name) => path.join(out, name);
  const recorded = fs.existsSync(file('before.json'));
  if (!/^[a-z]+:\/\//i.test(opts.target) && !fs.existsSync(path.resolve(opts.target))) throw new UsageError(`no such file: ${opts.target}`);
  if (opts.step === 'before' && recorded && !opts.replace) {
    throw new UsageError(`${opts.out} already holds a record of the page before the changes; go on with "after", or pass --replace to record it again`);
  }
  if (opts.step === 'after' && !recorded) {
    throw new UsageError(`no record in ${opts.out}: run before-after.js before <page> ahead of the first edit (in git, on the version before the changes)`);
  }
  if (opts.step === 'before' && fs.existsSync(out)) {
    const files = fs.readdirSync(out);
    if (files.some((f) => !OURS.has(f)) || (files.length && !recorded)) throw new UsageError(`${opts.out} holds other files; name a new folder with --out`);
  }
  const record = opts.step === 'after' ? fs.readFileSync(file('before.json'), 'utf8') : null;
  const before = record && JSON.parse(record);

  const browser = await launchBrowser(loadPlaywright().chromium);
  try {
    const { state, pictures } = await capture(browser, opts.target, opts.selector || (before && before.selector));
    if (!before) {
      saveRecord(out, state, pictures, opts.replace);
      console.log(`Recorded ${opts.target} in ${opts.out}. Once the changes are made: before-after.js after ${opts.target}`);
      return 0;
    }
    if (fs.readFileSync(file('before.json'), 'utf8') !== record) throw new UsageError(`the record in ${opts.out} was replaced during this run; run "after" again`);
    for (const name of DRAWN) fs.rmSync(file(name), { force: true }); // no earlier sheet stays if this run stops
    for (const [width] of WIDTHS) fs.writeFileSync(file(`after-${width}.png`), pictures[width]);
    const { lines, kept } = report(before, state);
    fs.writeFileSync(file('before-after.html'), sheet(before, state, lines));
    const page = await browser.newPage({ viewport: { width: 1800, height: 1000 } });
    await page.goto(pathToFileURL(file('before-after.html')).href, { waitUntil: 'load' });
    await page.locator(`#w${WIDTHS[0][0]}`).screenshot({ path: file('before-after.png') });
    console.log([...lines, `Sheet: ${path.join(opts.out, 'before-after.html')}`, `Picture: ${path.join(opts.out, 'before-after.png')}`].join('\n'));
    return kept ? 0 : 1;
  } finally {
    await browser.close();
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }).catch((err) => {
    console.error(needsInstall(err) ? 'before-after.js needs a browser: npm install && npx playwright install chromium' : err instanceof UsageError ? err.message : `nothing was compared: ${err.message}`);
    process.exitCode = 2;
  });
}

module.exports = { compareWords };
