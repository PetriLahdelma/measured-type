/** The readable report of the measured-type command (spec 0043). */
const PLAIN = require('./plain.js');

// How every report starts, so that a later run can tell one from another file.
const HEAD = '<!doctype html>\n<!-- measured-type report -->\n';
const GUIDE = 'https://github.com/PetriLahdelma/measured-type/blob/main/docs/by-hand.md';
const GROUPS = [
  ['HIGH', 'Start here', 'start-here', 'Some readers cannot read or reach these words.'],
  ['MEDIUM', 'Worth tuning', 'worth-tuning', 'Readers feel these, even if they cannot name them.'],
  ['LOW', 'Finishing touches', 'finishing-touches', 'Small things that together make a page look finished.'],
];
const PLACES = 4;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// What the audit measured or suggests, for a reader: no script names, one way to write a colour and
// a swatch beside it. It works on escaped text, so nothing from the page reaches the style attribute.
const hex = (_, ...rgb) => `#${rgb.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
// Spec 0045 VP2: an address goes without its query and a file without its folders, and no script is named.
const place = (address) => {
  try {
    const u = new URL(address);
    if (u.protocol !== 'file:') return `${u.host}${u.pathname.replace(/\/$/, '')}`;
    const file = u.pathname.split('/').pop();
    try { return decodeURIComponent(file); } catch { return file; }
  } catch { return address; }
};
// The tools' own scripts only: a page may say “Node.js”.
const SCRIPT = '(?:scripts/)?\\b(?:apca|contrast-fix|estimate-measure|fallback-metrics|font-features|lint-css|measure-line|page-audit|type-scale)\\.(?:js|py)\\b';
const say = (s) => esc(String(s)
  .replace(new RegExp(` \\([^()]*${SCRIPT}[^()]*\\)`, 'g'), '')
  .replace(/ in em: measure-line\.js --solve 66 finds it in the browser/, ' in em, about 66 characters a line')
  .replace(/ fallback: scripts\/fallback-metrics\.py prints its @font-face/, ' fallback @font-face')
  .replace(/^count it: node .*/, 'count the characters in a full line: 66 is a good number')
  .replace(/ and run type-scale\.js --fit MIN:MAX for/, ' and use')
  .replace(new RegExp(` with ${SCRIPT}`, 'g'), '')
  .replace(/\b((?:file|https?):\/\/[^\s"<>]*?)([),.;:'’”]*)(?=[\s"<>]|$)/g, (_, address, after) => place(address) + after))
  .replace(/\brgb\((\d{1,3}), (\d{1,3}), (\d{1,3})\)/g, hex)
  .replace(/(?<![&\w])#[0-9a-f]{6}\b/gi, (c) => `<span class="colour"><i aria-hidden="true" style="background:${c}"></i>${c}</span>`);

const day = (date) => `${date.getDate()} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][date.getMonth()]} ${date.getFullYear()}`;
// The title is in the language of the page it comes from, when that page names a real one.
const language = (lang) => { try { return lang ? ` lang="${esc(Intl.getCanonicalLocales(lang)[0])}"` : ''; } catch { return ''; } };
const SCOPE = 'This report is about type. It does not check keyboard use, alternative text or names for screen readers.';
const DEVICE = { 1280: 'Desktop', 375: 'Phone' };

// One item per rule in each group, in the order the audit found them.
function items(findings) {
  const by = new Map();
  for (const f of findings) {
    const key = `${f.severity}|${f.rule}`;
    if (!by.has(key)) by.set(key, { severity: f.severity, rule: f.rule, places: [] });
    by.get(key).places.push(f);
  }
  return [...by.values()].map((it) => {
    const [title, why] = PLAIN[it.rule] || [it.rule, ''];
    return { ...it, title, why };
  });
}

const count = (n) => `${n} thing${n === 1 ? '' : 's'} to refine`;

function html(report, { name, lang = '', source = '', date = new Date(), pictures = [] }) {
  const all = items(report.findings);
  const place = (p) => `<li>
<p class="where"><code>${esc(p.location)}</code></p>
<dl>
<dt>Measured</dt>
<dd>${say(p.measured)}</dd>
<dt>Try</dt>
<dd>${say(p.fix)}</dd>
</dl>
</li>`;
  const list = (places) => `<ul class="places" role="list">\n${places.map(place).join('\n')}\n</ul>`;
  // The first places are open; the rest are one click away, each with its own measurement and fix.
  const item = (it) => `<article>
<h3>${esc(it.title)}</h3>
<p>${esc(it.why)}</p>
${list(it.places.slice(0, PLACES))}
${it.places.length > PLACES ? `<details>\n<summary>${it.places.length - PLACES} more place${it.places.length - PLACES === 1 ? '' : 's'}</summary>\n${list(it.places.slice(PLACES))}\n</details>\n` : ''}<p class="id">${esc(it.rule)}</p>
</article>`;
  const used = GROUPS.map(([severity, title, id, lead]) => ({ title, id, lead, own: all.filter((it) => it.severity === severity) })).filter((g) => g.own.length);
  const groups = used.map((g) => `<section id="${g.id}">\n<h2>${g.title}</h2>\n<p>${g.lead}</p>\n${g.own.map(item).join('\n')}\n</section>`).join('\n');
  // Pictures of different shapes come out equally tall when their columns follow their proportions.
  const columns = pictures.map((p) => `${(p.width / (p.height || p.width)).toFixed(4)}fr`).join(' ');
  return `${HEAD}<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)}: type report</title>
<style>
:root { color-scheme: light dark; --ink: #20211f; --soft: #5f5e58; --ground: #fbfaf7; --rule: #dedbd2; --link: #8f2a24; }
@media (prefers-color-scheme: dark) { :root { --ink: #e8e5de; --soft: #aaa69c; --ground: #1a1a18; --rule: #3b3a36; --link: #f0a196; } }
body { margin: 0; padding: 3rem 1.25rem 5rem; color: var(--ink); background: var(--ground); font: 1.0625rem/1.55 Charter, "Bitstream Charter", Georgia, "DejaVu Serif", serif; }
main { overflow-wrap: anywhere; max-inline-size: 32rem; margin-inline: auto; }
h1, h2, h3, p, ul, dl, dd, figure { margin: 0; }
h1 { font-size: 2.25rem; line-height: 1.15; font-weight: 600; letter-spacing: -0.01em; text-wrap: balance; }
h2 { font-size: 1.5rem; line-height: 1.2; font-weight: 600; }
h3 { margin-block-end: 0.375rem; font-size: 1.1875rem; line-height: 1.3; font-weight: 600; text-wrap: balance; }
p { text-wrap: pretty; }
section { margin-block-start: 4rem; padding-block-start: 1rem; border-block-start: 2px solid var(--ink); }
h2 + p { margin-block-start: 0.375rem; color: var(--soft); }
article { margin-block-start: 1.75rem; }
article + article { padding-block-start: 1.75rem; border-block-start: 1px solid var(--rule); }
.source { margin-block: 0.75rem 1.5rem; color: var(--soft); font-size: 0.9375rem; }
.groups { display: flex; flex-wrap: wrap; gap: 0.25rem 1.5rem; margin-block-start: 1rem; padding: 0; list-style: none; }
.places { padding: 0; list-style: none; }
.places > li { margin-block-start: 1rem; }
dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); column-gap: 0.75rem; margin-block-start: 0.125rem; }
dt { color: var(--soft); white-space: nowrap; }
/* Not a hard space: on a Mac, Charter draws that one wider than a space. */
.colour, .day { white-space: nowrap; }
.colour i { display: inline-block; inline-size: 0.75em; block-size: 0.75em; margin-inline-end: 0.3em; border: 1px solid var(--soft); border-radius: 50%; vertical-align: -0.05em; forced-color-adjust: none; }
details { margin-block-start: 1rem; }
summary { cursor: pointer; color: var(--link); }
code { font: 0.875em/1.4 ui-monospace, Menlo, "DejaVu Sans Mono", monospace; }
.id { margin-block-start: 1rem; color: var(--soft); font-size: 0.8125rem; letter-spacing: 0.05em; }
.pictures { display: grid; grid-template-columns: ${columns}; gap: 1rem; margin-block-start: 2rem; }
.pictures img { display: block; box-sizing: border-box; inline-size: 100%; block-size: auto; outline: 1px solid var(--rule); }
figcaption { margin-block-start: 0.5rem; color: var(--soft); font-size: 0.875rem; line-height: 1.4; }
.unchecked { margin-block-start: 1rem; padding-inline-start: 1.25rem; }
.unchecked li + li { margin-block-start: 0.5rem; }
a { color: var(--link); text-underline-offset: 0.15em; }
:focus-visible { outline: 2px solid var(--link); outline-offset: 3px; }
@media (min-width: 50rem) { .pictures { margin-inline: -6rem; } }
@media print { body { padding: 0; } h2, h3 { break-after: avoid; } .places > li, figure { break-inside: avoid; } }
</style>
</head>
<body>
<main>
<h1${language(lang)} dir="auto">${esc(name)}</h1>
<p class="source">Type report${source ? ` for ${esc(source)}` : ''}, <span class="day">${day(date)}</span></p>
<p>${all.length ? `${count(all.length)}. Take them in order and stop when the page reads well.` : 'The measurements found nothing to refine. What is left is a matter of eye.'} For what no tool can judge, <a href="${GUIDE}">tune it by hand in seven steps</a>.</p>
${used.length ? `<ul class="groups" role="list">\n${used.map((g) => `<li><a href="#${g.id}">${g.title}</a> ${g.own.length}</li>`).join('\n')}\n</ul>` : ''}
${pictures.length ? `<div class="pictures">\n${pictures.map((p) => `<figure><img alt="The top of the page at ${p.width}px" style="aspect-ratio:${p.width}/${p.height || p.width}" src="data:image/jpeg;base64,${p.data}"><figcaption>${DEVICE[p.width] ? `${DEVICE[p.width]}, ` : ''}${p.width}px</figcaption></figure>`).join('\n')}\n</div>` : ''}
${groups}
<section>
<h2>Not checked</h2>
<p>Look at these yourself.</p>
<ul class="unchecked">
${[...report.notVerified, SCOPE].map((n) => `<li>${say(n)}</li>`).join('\n')}
</ul>
</section>
</main>
</body>
</html>
`;
}

function summary(report) {
  const all = items(report.findings);
  if (!all.length) return 'The measurements found nothing to refine.\n';
  return `${count(all.length)}:\n${GROUPS.map(([severity, title]) => {
    const own = all.filter((it) => it.severity === severity);
    return own.length ? `\n${title}\n${own.map((it) => `  - ${it.title}${it.places.length > 1 ? ` (${it.places.length} places)` : ''}`).join('\n')}\n` : '';
  }).join('')}`;
}

module.exports = { HEAD, html, summary };
