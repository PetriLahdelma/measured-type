#!/usr/bin/env node
/**
 * House style for prose (spec 0011, CONTRIBUTING.md "Writing the text").
 *
 *   node tools/prose-check.js            # every Markdown file in the repository
 *   node tools/prose-check.js docs/      # one folder or file
 *
 * Reports em dashes, middle dots and serial commas ("A, B, and C") as
 * file:line, skipping code, URLs and blockquotes, and in live documents also
 * straight quotes and American spellings (spec 0044). Exit code 1 on an error;
 * a note is for review and does not fail. No dependencies.
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
// Agent outputs and test fixtures are data, not house prose.
const SKIP = [/(^|[\\/])node_modules([\\/]|$)/, /(^|[\\/])\.git([\\/]|$)/, /\.github[\\/]brand/, /evals[\\/]results[\\/][^\\/]+[\\/]runs[\\/]/, /evals[\\/]results[\\/].*[\\/]outputs[\\/]/, /evals[\\/][^\\/]+[\\/]files[\\/]/, /scripts[\\/]test[\\/]/];

// Spec 0044 HS3: results and the specs before it are records of their day; everything else is live.
function isLive(file) {
  const p = file.split(path.sep).join('/');
  const spec = /^specs\/(\d{4})-/.exec(p);
  return spec ? Number(spec[1]) >= 44 : !p.startsWith('evals/') || p === 'evals/README.md';
}

// Spec 0044 HS2: American forms and the British ones. "License" and -ize are left alone on purpose.
const SPELLING = [
  [/\bcolor(s|ed|ing|less|ful)?\b/gi, 'colour$1'], [/\bgray(s|ed|ish|scale)?\b/gi, 'grey$1'], [/\bcenter(s|ed)?\b/gi, (m, e) => ({ s: 'centres', ed: 'centred' }[e] || 'centre')],
  [/\bcentering\b/gi, 'centring'], [/\bcatalog(s|ed|ing)?\b/gi, (m, e = '') => ({ ed: 'catalogued', ing: 'cataloguing' }[e.toLowerCase()] || `catalogue${e}`)], [/\bbehavior(s|al)?\b/gi, 'behaviour$1'], [/\b(neighbor|favor|honor|labor|flavor|harbor)(s|ed|ing|hood|ite|able)?\b/gi, (m, a, b = '') => `${a.slice(0, -1)}ur${b}`],
  [/\b(defen|offen)se\b/gi, '$1ce'], [/\b(label|model|travel|cancel|level)(ed|ing)\b/gi, '$1l$2'], [/\bmath\b/gi, 'maths'], [/\bfulfill\b/gi, 'fulfil'], [/\bartifact(s)?\b/gi, 'artefact$1'],
];

function files(target) {
  const out = [];
  const walk = (p) => {
    if (SKIP.some((re) => re.test(path.relative(ROOT, p)))) return;
    const st = fs.statSync(p);
    if (st.isDirectory()) for (const e of fs.readdirSync(p).sort()) walk(path.join(p, e));
    else if (/\.md$/i.test(p)) out.push(p);
  };
  walk(target);
  return out;
}

// Replace what is not prose with spaces of the same length, so columns and
// lines stay where they were.
const blank = (s) => s.replace(/[^\n]/g, ' ');
function prose(text) {
  const lines = text.split(/\r?\n/);
  let fence = null;
  let comment = false;
  const shown = lines.map((line) => {
    if (fence) { if (line.trim().startsWith(fence)) fence = null; return ''; }
    const f = /^\s*(```|~~~)/.exec(line);
    if (f) { fence = f[1]; return ''; }
    if (comment) { if (line.includes('-->')) comment = false; return ''; }
    if (/^\s*<!--/.test(line) && !line.includes('-->')) { comment = true; return ''; }
    if (/^\s*>/.test(line)) return '';
    return line.replace(/<!--.*?-->/g, blank);
  });
  // Of a tag, which may span lines, only the alt and title text is prose.
  const tagText = (tag) => {
    let out = '';
    for (const m of tag.matchAll(/(?<=\s)(?:alt|title)=(?:"([^"]*)"|'([^']*)')/g)) {
      const value = m[1] ?? m[2];
      const at = m.index + m[0].length - 1 - value.length;
      out += blank(tag.slice(out.length, at)) + value;
    }
    return out + blank(tag.slice(out.length));
  };
  // Inline code may wrap onto the next line, but not past an empty one.
  // A run of backticks closes at the next run of the same length.
  return shown.join('\n').replace(/(?<!`)(`+)(?!`)(?:[^\n]|\n(?!\s*\n))*?(?<!`)\1(?!`)/g, blank)
    .replace(/<[a-z/!](?:[^>\n]|\n(?!\s*\n))*>/gi, tagText)
    .split('\n').map((line) => line
      .replace(/\]\([^)]*\)/g, (m) => `]${blank(m.slice(1))}`)
      .replace(/https?:\/\/\S+/g, blank));
}

const LIST_DELIM = /[.;:!?()|\n]/;
const CONJ = /\b(and|or)\b/i;

// "A, B, and C": two short items before ", and"/", or", in one sentence,
// neither already joined by "and" or "or" (those commas join clauses).
function serialCommas(paragraph) {
  const hits = [];
  const re = /, (and|or) /g;
  let m;
  while ((m = re.exec(paragraph))) {
    const before = paragraph.slice(0, m.index);
    const c2 = before.lastIndexOf(',');
    if (c2 < 0) continue;
    const item2 = before.slice(c2 + 1);
    if (LIST_DELIM.test(item2)) continue;
    const head = before.slice(0, c2);
    const start = Math.max(head.lastIndexOf(','), ...[...'.;:!?(|'].map((ch) => head.lastIndexOf(ch)));
    const item1 = head.slice(start + 1);
    const ok = (s) => s.trim().length >= 1 && s.trim().length <= 40 && !CONJ.test(s);
    if (!ok(item1) || !ok(item2)) continue;
    // The final item runs to the next comma or sentence break.
    const final = paragraph.slice(m.index + m[0].length).split(/[,.;:!?()|]/)[0];
    const words = (x) => x.trim().split(/\s+/).filter(Boolean).length;
    const short = [item1, item2, final].every((x) => words(x) <= 3);
    hits.push({ at: m.index, level: short ? 'error' : 'note' });
  }
  return hits;
}

// The lines of YAML front matter, whose quotes are syntax.
function frontMatter(lines) {
  return lines[0] === '---' ? lines.indexOf('---', 1) + 1 : 0;
}

function checkText(text, { live = false } = {}) {
  const lines = prose(text);
  const findings = [];
  lines.forEach((line, i) => {
    for (const [ch, rule] of [['—', 'em-dash'], ['·', 'middle-dot']]) {
      let at = line.indexOf(ch);
      while (at !== -1) { findings.push({ rule, level: 'error', line: i + 1, column: at + 1 }); at = line.indexOf(ch, at + 1); }
    }
  });
  if (live) {
    const matter = frontMatter(text.split(/\r?\n/));
    lines.forEach((line, i) => {
      if (i >= matter) for (const m of line.matchAll(/["']/g)) findings.push({ rule: 'straight-quote', level: 'error', line: i + 1, column: m.index + 1 });
      for (const [re, to] of SPELLING) {
        for (const m of line.matchAll(re)) findings.push({ rule: 'spelling', level: 'error', line: i + 1, column: m.index + 1, message: `American spelling: ${m[0]}, here ${m[0].toLowerCase().replace(re, to)}` });
      }
    });
  }
  // Serial commas can span a line break, so join each paragraph and map back.
  let para = '';
  let map = [];
  const flush = () => {
    for (const { at, level } of serialCommas(para)) findings.push({ rule: 'serial-comma', level, line: map[at] + 1, column: 0 });
    para = '';
    map = [];
  };
  lines.forEach((line, i) => {
    if (!line.trim() || /^\s*(#|\||[-*+] |\d+\. )/.test(line)) flush();
    if (!line.trim()) return;
    const text = `${line.replace(/^\s*([-*+]|\d+\.)\s+/, '').trim()} `;
    for (let k = 0; k < text.length; k++) map.push(i);
    para += text;
  });
  flush();
  return findings.sort((a, b) => a.line - b.line || a.column - b.column);
}

const MESSAGE = {
  'em-dash': 'em dash: use a comma, colon, full stop or a new sentence',
  'middle-dot': 'middle dot: use a comma, a line break or spacing',
  'straight-quote': 'straight quote: use “ ” or ’, or put code in backticks',
  'serial-comma': 'serial comma: no comma before the "and" or "or" that ends a list',
};

if (require.main === module) {
  const targets = process.argv.slice(2);
  const list = (targets.length ? targets : [ROOT]).flatMap((t) => files(path.resolve(t)));
  let errors = 0;
  let notes = 0;
  for (const file of list) {
    for (const f of checkText(fs.readFileSync(file, 'utf8'), { live: isLive(path.relative(ROOT, file)) })) {
      if (f.level === 'error') errors++; else notes++;
      console.log(`${path.relative(process.cwd(), file)}:${f.line} ${f.level} ${f.message || MESSAGE[f.rule]}`);
    }
  }
  const tail = notes ? `, ${notes} note${notes === 1 ? '' : 's'} to review` : '';
  console.log(`prose check: ${list.length} files, ${errors} error${errors === 1 ? '' : 's'}${tail}`);
  process.exit(errors ? 1 : 0);
}

module.exports = { checkText, files, isLive, prose };
