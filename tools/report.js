/** The readable report of the measured-type command (spec 0043). */
const PLAIN = require('./plain.js');

// How every report starts, so that a later run can tell one from another file.
const HEAD = '<!doctype html>\n<!-- measured-type report -->\n';
const GUIDE = 'https://github.com/PetriLahdelma/measured-type/blob/main/docs/by-hand.md';
const GROUPS = [
  ['HIGH', 'Start here', 'Some readers cannot read or reach these words.'],
  ['MEDIUM', 'Worth tuning', 'Readers feel these, even if they cannot name them.'],
  ['LOW', 'Finishing touches', 'Small things that together make a page look finished.'],
];
const PLACES = 4;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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

function html(report, { name, pictures = [] }) {
  const all = items(report.findings);
  const place = (p) => `<li><p class="where"><code>${esc(p.location)}</code></p>
<p>Measured: ${esc(p.measured)}</p>
<p>Try: ${esc(p.fix)}</p></li>`;
  const list = (places) => `<ul>\n${places.map(place).join('\n')}\n</ul>`;
  // The first places are open; the rest are one click away, each with its own measurement and fix.
  const item = (it) => `<article>
<h3>${esc(it.title)}</h3>
<p>${esc(it.why)}</p>
${list(it.places.slice(0, PLACES))}
${it.places.length > PLACES ? `<details>\n<summary>${it.places.length - PLACES} more</summary>\n${list(it.places.slice(PLACES))}\n</details>\n` : ''}<p class="id">${esc(it.rule)}</p>
</article>`;
  const groups = GROUPS.map(([severity, title, lead]) => {
    const own = all.filter((it) => it.severity === severity);
    return own.length ? `<section>\n<h2>${title}</h2>\n<p>${lead}</p>\n${own.map(item).join('\n')}\n</section>` : '';
  }).filter(Boolean).join('\n');
  return `${HEAD}<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)}: type report</title>
<style>
:root { color-scheme: light; }
body { margin: 0; padding: 3rem 1.25rem 5rem; color: #20211f; background: #fbfaf7; font: 1.0625rem/1.55 Charter, "Bitstream Charter", Georgia, "DejaVu Serif", serif; }
main { overflow-wrap: anywhere; max-inline-size: 32rem; margin-inline: auto; }
h1, h2, h3, p, ul, figure { margin: 0; }
h1 { font-size: 2rem; line-height: 1.15; font-weight: 600; text-wrap: balance; }
h1 + p { margin-block-start: 0.75rem; }
h2 { margin-block: 3.5rem 0.5rem; font-size: 1.5rem; line-height: 1.2; font-weight: 600; }
h3 { margin-block: 2.25rem 0.375rem; font-size: 1.1875rem; line-height: 1.3; font-weight: 600; text-wrap: balance; }
p { text-wrap: pretty; }
ul { margin-block-start: 0.75rem; padding-inline-start: 1.25rem; }
li + li { margin-block-start: 0.75rem; }
details { margin-block-start: 0.75rem; }
summary { cursor: pointer; }
code { font: 0.875em/1.4 ui-monospace, Menlo, "DejaVu Sans Mono", monospace; }
.id { margin-block-start: 0.5rem; color: #5f5e58; font-size: 0.875rem; }
.pictures { display: grid; grid-template-columns: 3fr 1fr; gap: 1rem; align-items: start; margin-block-start: 2rem; }
.pictures img { display: block; inline-size: 100%; block-size: auto; border: 1px solid #c9c7c0; }
figcaption { margin-block-start: 0.375rem; color: #5f5e58; font-size: 0.875rem; }
a { color: #8f2a24; text-underline-offset: 0.15em; }
</style>
</head>
<body>
<main>
<h1>${esc(name)}</h1>
<p>${all.length ? `${count(all.length)}. Take them in order and stop when the page reads well.` : 'The measurements found nothing to refine. What is left is a matter of eye.'} For what no tool can judge, <a href="${GUIDE}">tune it by hand in seven steps</a>.</p>
${pictures.length ? `<div class="pictures">\n${pictures.map((p) => `<figure><img alt="The top of the page at ${p.width}px" src="data:image/jpeg;base64,${p.data}"><figcaption>${p.width}px</figcaption></figure>`).join('\n')}\n</div>` : ''}
${groups}
<section>
<h2>Not checked</h2>
<p>Look at these yourself.</p>
<ul>
${report.notVerified.map((n) => `<li>${esc(n)}</li>`).join('\n')}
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
