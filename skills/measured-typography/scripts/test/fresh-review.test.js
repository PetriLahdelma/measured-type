// Spec 0051: what a reader who wrote none of it found in the changes of specs 0045 to 0049.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { chromium } = require('playwright');
const { audit } = require('../page-audit.js');
const { lint, textFindings } = require('../lint-css.js');

let browser;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-fresh-'));
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); });
let n = 0;
const write = (ext, text) => { const f = path.join(tmp, `f${n++}.${ext}`); fs.writeFileSync(f, text); return f; };
const rules = (ext, text) => lint([write(ext, text)]).findings.map((f) => f.rule);
const doc = (body, css = '', head = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">${head}<title>t</title><style>body { margin: 1rem; font: 1rem/1.5 serif; color: #222; background: #fff } ${css}</style></head><body>${body}</body></html>`;
const pale = async (body, css) => { const r = await audit(write('html', doc(body, css)), { browser }); return { r, at: r.findings.filter((f) => f.rule === 'MT-CONTRAST').map((f) => f.location) }; };

test('FR1 --diff reads a file that git is told not to diff or takes for binary', () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'git-'));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: dir });
  const cwd = process.cwd();
  git('init', '-q');
  fs.writeFileSync(path.join(dir, '.gitattributes'), 'a.css -diff\n');
  for (const f of ['a.css', 'b.css']) fs.writeFileSync(path.join(dir, f), '/* \0 */\np { color: red }\n');
  git('add', '-A'); git('commit', '-qm', 'x', '--no-verify');
  process.chdir(dir);
  try {
    for (const f of ['a.css', 'b.css']) {
      fs.appendFileSync(f, 'h1 { font-size: 5vw }\n');
      assert.deepEqual(lint([f], { diff: 'HEAD' }).findings.map((x) => x.rule), ['MT-ZOOM-VW'], f);
    }
  } finally { process.chdir(cwd); }
});

test('FR2 a page that scrolls smoothly is measured where its text is', async () => {
  const body = (c) => `<div style="height:3000px"></div><div style="position:relative;height:3rem"><div style="position:absolute;inset:0;background:#000"></div><p style="position:relative;color:${c}">Text</p></div>`;
  assert.equal((await pale(body('#222'), 'html { scroll-behavior: smooth }')).at.length, 1);
  assert.deepEqual((await pale(body('#fff'), 'html { scroll-behavior: smooth }')).at, []);
});

test('FR3 tags in comments and scripts are not read, and a lang a template fills in is not verified', () => {
  const meta = (c) => `<meta name="viewport" content="${c}">`;
  const page = (x) => `<!doctype html>${x}<title>t</title><p>x</p></html>`;
  assert.deepEqual(rules('html', page(`<html lang="en">${meta('user-scalable=no')}<!-- ${meta('width=device-width')} -->`)), ['MT-VIEWPORT-ZOOM']);
  assert.deepEqual(rules('html', page(`<html lang="en">${meta('width=device-width')}<!-- ${meta('user-scalable=no')} -->`)), []);
  assert.deepEqual(rules('html', page('<!--[if lt IE 9]><html class="ie"><![endif]--><html lang="en">')), []);
  assert.deepEqual(rules('html', page(`<html lang="en"><!-- <script> -->${meta('user-scalable=no')}<script>1</script>`)), ['MT-VIEWPORT-ZOOM']);
  assert.deepEqual(rules('html', page(`<html lang="en"><style>p { color: red }</style>${meta('user-scalable=no')}`)), ['MT-VIEWPORT-ZOOM'], 'a tag right after a style element');
  assert.deepEqual(rules('html', page(`<html lang="en"><p title="one\n<!--">x</p><style>h1 { font-size: 5vw }</style>${meta('user-scalable=no')}<!-- y -->`)).sort(), ['MT-VIEWPORT-ZOOM', 'MT-ZOOM-VW'], 'a comment opener in an attribute');
  for (const lang of ['{{ .Site.Lang }}', '<?= $lang ?>', '${lang}']) {
    const r = lint([write('html', page(`<html lang="${lang}">`))]);
    assert.deepEqual(r.findings, [], lang);
    assert.match(r.notVerified.join(), /a template fills it in/, lang);
  }
  assert.deepEqual(rules('html', page('<html lang="en_US">')), ['MT-LANG']);
});

test('FR4 a string ends where CSS ends it', () => {
  assert.deepEqual(rules('css', 'a::before { content: "\\\\" } h1 { font-size: 5vw }'), ['MT-ZOOM-VW']);
  assert.deepEqual(rules('css', "a { content: 'x\n}\nh1 { font-size: 5vw }"), ['MT-ZOOM-VW']);
  assert.deepEqual(rules('css', 'a::before { content: "} h1 { font-size: 5vw }\\"" }'), []);
  assert.deepEqual(rules('css', 'a::before { content: "x\\\r\ny" } h1 { font-size: 5vw } /* " */'), ['MT-ZOOM-VW'], 'a string that goes on over a CRLF');
  assert.deepEqual(lint([write('scss', '// it\'s\r\na::before { content: "x\\\r\n//y" }\r\nh1 { font-size: 5vw }')]).findings.map((f) => f.line), [4]);
});

test('FR17 a call inside a ${...} part of a class list is read', () => {
  assert.deepEqual(rules('jsx', 'const a = cn(`static ${clsx("text-[5vw]")} p-4`);'), ['MT-ZOOM-VW']);
  assert.deepEqual(rules('jsx', 'const a = cn(clsx("text-[5vw]"), `a ${b} c`);'), ['MT-ZOOM-VW']);
  assert.deepEqual(rules('jsx', '<div className={cn(`static ${clsx("text-[5vw]")} p-4`)} />'), ['MT-ZOOM-VW']);
  assert.deepEqual(rules('jsx', '<div className={`static ${clsx("text-[5vw]")} p-4`} />'), ['MT-ZOOM-VW']);
  assert.deepEqual(rules('jsx', '<div className={cn(clsx("text-[5vw]"), "p-4")} />'), ['MT-ZOOM-VW'], 'read once');
  assert.deepEqual(rules('jsx', '<p className={`a ${f({ b: 1 }) && clsx("text-[5vw]")} c`} />'), ['MT-ZOOM-VW'], 'after an object');
  // It is judged with the classes around it.
  for (const text of ['<p className={`a ${clsx("text-justify")} hyphens-auto`} />', '<p className={cn(`a ${clsx("uppercase")} tracking-wider`)} />', 'const a = cn(`a ${clsx("text-justify")}`, "hyphens-auto");']) assert.deepEqual(rules('jsx', text), [], text);
  assert.deepEqual(rules('jsx', '<p className={`a ${clsx("text-justify")} b`} />'), ['MT-JUSTIFY']);
  // Text against the part makes what the call gives the end, or the start, of a longer name.
  for (const text of ['<p className={`card--${clsx({ "text-[5vw]": a, "text-justify": !a })}`} />', '<p className={`${clsx("text-[5vw]")}--on b`} />', '<p className={`card--${clsx(a && "b", "text-[5vw]")}`} />', 'const a = cn(`card--${clsx("text-[5vw]", cn("b"))} b`);', '<p className={cn(`card--${clsx("text-[5vw]")}`)} />',
    '<p className={`card--${clsx("b", "text-[5vw]") + "--on"}`} />', '<p className={`a ${"b-" + clsx("text-[5vw]")} c`} />', 'const a = cn(`a ${clsx("text-[5vw]").concat("--on")} b`);', '<p className={`a ${/* clsx("text-[5vw]") */ "p-4"} b`} />', 'const a = cn(`a ${/* clsx("text-[5vw]") */ b} c`);']) assert.deepEqual(rules('jsx', text), [], text);
  assert.deepEqual(rules('jsx', '<p className={`card--${clsx("b")} ${clsx("text-[5vw]")}`} />'), ['MT-ZOOM-VW']);
  // A class is clear of that text when a class that is always there stands between them.
  for (const text of ['<p className={`card--${clsx("selected", "text-[5vw]")}`} />', 'const a = cn(`card--${clsx("b", cn("text-[5vw]"))} b`);', '<p className={`${clsx("b text-[5vw]", { c: 1 }, "d")}--on`} />', '<p className={`a--${clsx(x, /* , "y", */ "b", { "text-[5vw]": 1 }, "c")}--d`} />']) assert.deepEqual(rules('jsx', text), ['MT-ZOOM-VW'], text);
  assert.deepEqual(rules('jsx', '<p className={`card--${clsx("b", "text-[5vw]", "c") + "--on"}`} />'), ['MT-ZOOM-VW']);
  // The // that ends a regular expression is no comment.
  for (const text of ['const a = cn(/https?:\\/\\//.test(b) && "text-[5vw]");', '<p className={cn("a", !/[/]\\//.test(b) && "text-[5vw]")} />', '<p className={`a ${/\\//.test(b) && clsx("text-[5vw]")} c`} />']) assert.deepEqual(rules('jsx', text), ['MT-ZOOM-VW'], text);
  assert.ok(lint([write('jsx', '<p className={`card--${clsx("text-[5vw]")}`} />')]).notVerified.some((x) => /interpolated parts/.test(x)));
});

test('FR17 --diff sees a change on any line of a class list, and only the classes on that line', () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'git-'));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: dir });
  const cwd = process.cwd();
  git('init', '-q');
  const cases = [
    ['<p className={`a ${', 'clsx("text-[1rem]")', '} b`} />'], 'clsx("text-[5vw]")', ['MT-ZOOM-VW'],
    ['const a = cn(', '"text-[1rem]",', '"text-[6vw]");'], '"text-[5vw]",', ['MT-ZOOM-VW'],
    ['<p class="text-justify', 'hyphens-auto', 'b">x</p>'], 'hyphens-none', ['MT-JUSTIFY'],
    ['<p class="text-[5vw]', 'a', 'b">x</p>'], 'c', [],
    ['const a = cn(', '// text-[5vw] old', '"text-[5vw]");'], '// text-[5vw] new', [],
    ['const a = cn(', '// "text-[5vw]" old', '"p-4");'], '// "text-[5vw]" new', [],
    ['const a = cn("https://x", /* "b" */', '/* it\'s "text-[5vw]" */', '"text-[6vw]");'], '"text-[5vw]",', ['MT-ZOOM-VW'],
    ['const a = cn(', '"focus:text-[1rem]",', '"text-[5vw]");'], '"focus:text-[5vw]",', ['MT-ZOOM-VW'],
    ['<p class="a', 'tracking-widest', 'uppercase">x</p>'], 'b', ['MT-CAPS-TRACKING'],
    ['<p class="mr-4', 'ml-4', 'b">x</p>'], 'mt-4', ['MT-PHYSICAL'],
  ];
  process.chdir(dir);
  try {
    for (let i = 0; i < cases.length; i += 3) {
      const [lines, line, expected] = cases.slice(i, i + 3);
      fs.writeFileSync('a.jsx', `${lines.join('\n')}\n`);
      git('add', '-A'); git('commit', '-qm', 'x', '--no-verify');
      fs.writeFileSync('a.jsx', `${[lines[0], line, lines[2]].join('\n')}\n`);
      const found = lint(['a.jsx'], { diff: 'HEAD' }).findings;
      assert.deepEqual(found.map((x) => x.rule), expected, lines.join(' '));
      if (expected[0] === 'MT-ZOOM-VW') assert.equal(found[0].line, 2, 'on the line of the class');
      if (expected[0] === 'MT-CAPS-TRACKING') assert.equal(found[0].line, 3, 'on the line of the class');
      if (expected[0] === 'MT-PHYSICAL') assert.equal(found[0].line, 1, 'on the line of the class');
    }
  } finally { process.chdir(cwd); }
});

test('FR5 input whose reading grew with its square or faster is read in time', () => {
  const nest = Array.from({ length: 6 }, (_, i) => `--a${i}:${` var(--a${i + 1})`.repeat(22)};`).join('');
  const cases = [
    ['css', `:root{${nest}--a6:1px}p{font-size:var(--a0)}`],
    ['css', `a{${'left:1;'.repeat(25000)}}`],
    ['css', `.copy a${' sup.x'.repeat(20000)},x{line-height:1}`],
    ['jsx', `const a = ${'cn(`${'.repeat(10000)}"p"${'}`)'.repeat(10000)}`],
    ['html', `<html lang="en">${'="<style'.repeat(20000)}${"='a".repeat(20000)}`],
    ['jsx', `const a = ${'cn('.repeat(20000)}"p"${')'.repeat(20000)}`],
    ['css', `${'.a[b="c d"]:not(:has('.repeat(10000)}{line-height:1}`],
    ['jsx', `<a className={${'cn(`${'.repeat(5000)}"p"${'}`)'.repeat(5000)}}>`],
    ['jsx', `const a = cn("${'text-[5vw]\n'.repeat(3000)}")`],
    ['jsx', `const a = cn("${'ml-4\n'.repeat(20000)}")`],
    ['css', `${':is(a,b)'.repeat(20000)}{line-height:1}`],
    ['css', `${':is('.repeat(20000)}{line-height:1}`],
    ['css', `.copy${':is(.a,.b,.c,.d,.e,.f)'.repeat(8)}{line-height:1}`],
    ['jsx', `const a = cn("p", ${'(/['.repeat(50000)}//)`],
    ['jsx', `const a = cn(\`\${${'clsx("p") + '.repeat(20000)}"b"}\`)`],
    ['jsx', `const a = cn("p" ${'/*'.repeat(50000)}`],
    ['jsx', `const a = cn("p", ${"'\\".repeat(50000)}//)`],
    ['css', `:root{--font-size:5vw}p{font-size:${'var(--font-size,'.repeat(20000)}}`],
    ['html', `<p>1" ${'".'.repeat(50000)}</p>`],
    ['html', `<html lang="en"><link${' rel=a'.repeat(20000)}>`],
  ];
  for (const [ext, text] of cases) {
    // In a process of its own, which can be stopped.
    const from = Date.now();
    const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'lint-css.js'), write(ext, text)], { timeout: 20000, encoding: 'utf8' });
    assert.ok(r.status === 0 || r.status === 1, `${r.signal || r.stderr} for ${text.slice(0, 40)}`);
    assert.ok(Date.now() - from < 3000, `${Date.now() - from}ms for ${text.slice(0, 40)}`);
  }
});

test('FR6 a viewport length beside a size token is checked', () => {
  assert.deepEqual(rules('css', ':root { --font-size-min: 14px } h1 { font-size: max(var(--font-size-min), 5vw) }'), ['MT-ZOOM-VW']);
  assert.deepEqual(rules('css', ':root { --font-size-h: 5vw } h1 { font-size: var(--font-size-h) }'), ['MT-ZOOM-VW']);
  // The fallback of a property that is defined is not used.
  assert.deepEqual(rules('css', ':root { --font-size: 5vw } h1 { font-size: var(--font-size, calc(1rem + 1vw)) }'), ['MT-ZOOM-VW']);
  assert.deepEqual(rules('css', ':root { --font-size-min: 14px } h1 { font-size: max(var(--font-size-min, calc(1rem)), 5vw) }'), ['MT-ZOOM-VW']);
  assert.deepEqual(rules('css', ':root { --font-size-min: 14px } h1 { font-size: max(var(--font-size-min), var(--x, calc(5vw))) }'), ['MT-ZOOM-VW']);
});

test('FR7 a pale element at 375px is found beside one of the same name that is pale everywhere', async () => {
  const { at, r } = await pale('<div><p>One</p></div><div><p style="color:#bbb">Two</p></div><div><p id="n">Three</p></div>'.replace(' id="n"', ''), '@media (max-width: 600px) { div:last-of-type p { color: #ddd } }');
  assert.deepEqual(at.map((l) => / at 375px/.test(l)).sort(), [false, true], JSON.stringify(r.findings));
});

test('FR7 an element that takes the turn of one a phone leaves out is still found', async () => {
  const f = write('html', doc('<div><p id="d" style="color:#bbb">Desktop</p></div><div><p id="m">Mobile</p></div><script>if (innerWidth < 600) { document.getElementById("d").remove(); document.getElementById("m").style.color = "#ccc"; }</script>'));
  const r = await audit(f, { browser });
  assert.equal(r.findings.filter((x) => x.rule === 'MT-CONTRAST').length, 2, JSON.stringify(r.findings));
  const same = write('html', doc('<div id="d"><p style="color:#bbb">Same words</p></div><div id="m"><p>Same words</p></div><script>if (innerWidth < 600) { document.getElementById("d").remove(); document.querySelector("#m p").style.color = "#ccc"; }</script>'));
  const s = await audit(same, { browser });
  assert.equal(s.findings.filter((x) => x.rule === 'MT-CONTRAST').length, 2, JSON.stringify(s.findings));
});

test('FR7 a counter with other words in each load is one finding', async () => {
  const { at } = await pale('<p style="color:#bbb" id="n"></p><script>document.getElementById("n").textContent = `${Math.random()} installs`;</script>');
  assert.equal(at.length, 1, at.join());
});

test('FR8 a click that leads to an error page audits nothing', async () => {
  const server = http.createServer((q, a) => { a.writeHead(q.url === '/' ? 200 : 404, { 'content-type': 'text/html' }); a.end(doc(q.url === '/' ? '<a class="n" href="/gone">Go</a>' : '<p>Gone</p>')); });
  await new Promise((r) => server.listen(0, r));
  try { await assert.rejects(audit(`http://127.0.0.1:${server.address().port}/`, { browser, click: ['a.n'] }), /nothing was audited/); } finally { server.close(); }
});

test('FR9 running text in a disabled fieldset keeps its contrast; its legend and controls need none', async () => {
  const { at } = await pale('<fieldset disabled><legend>Name</legend><p>Read this</p><label>Off <input></label></fieldset>', 'p, legend, label { color: #ccc }');
  assert.deepEqual(at, ['fieldset > p']);
});

test('FR10 a thick stroke is a ground for the text of a drawing', async () => {
  const svg = (x) => `<svg width="200" height="80">${x}</svg>`;
  const { at, r } = await pale(svg('<line x1="0" y1="20" x2="200" y2="20" stroke="#036" stroke-width="40"/><text class="ok" x="5" y="25" fill="#fff">Fine</text>')
    + svg('<line x1="0" y1="20" x2="200" y2="20" stroke="#9cf" stroke-width="40"/><text class="lost" x="5" y="25" fill="#fff">Lost</text>')
    + '<svg width="200" height="200"><circle cx="100" cy="100" r="60" fill="none" stroke="#036" stroke-width="60"/><text class="ring" x="85" y="45" fill="#fff">Ring</text></svg>');
  assert.deepEqual(at, ['svg > text.lost'], JSON.stringify(r.findings));
});

test('FR11 a fixed box that scrolls with a transformed parent is a ground where it is', async () => {
  const body = (c) => `<div style="transform:translateZ(0)"><div style="height:4000px">Top</div><div style="position:fixed;top:3000px;left:0;right:0;height:60px;background:#000"></div><p style="position:absolute;top:3010px;margin:0;color:${c}">Text</p></div>`;
  assert.deepEqual((await pale(body('#fff'))).at, []);
  assert.equal((await pale(body('#222'))).at.length, 1);
});

test('FR12 a mark inside reading text, a box named after text and a telephone number are left alone', () => {
  assert.deepEqual(rules('css', '.content .icon { line-height: 1 } .docs .btn { font-size: 12px; line-height: 1 }'), []);
  assert.deepEqual(rules('css', '.content .icon p { line-height: 1 }'), ['MT-LH-TIGHT']);
  assert.deepEqual(rules('css', '.content p:not(.icon) { line-height: 1 }'), ['MT-LH-TIGHT']);
  for (const sel of ['.content p:has(.icon)', '.content p:has(> a:not(:is(.btn, .icon)))', '.content p[data-icon]', '.content p[aria-label="[icon] x"]']) assert.deepEqual(rules('css', `${sel} { font-size: 12px; line-height: 1 }`).sort(), ['MT-FONT-PX', 'MT-LH-TIGHT'], sel);
  for (const sel of ['.content sup[aria-label="Note 1"]', ".content sup[aria-label='a, b > c']", '.content sup:not(.a, .b)', '.content :is(sup, sub)', '.content .icon:nth-child(2n + 1)', '.content .icon[aria-label="a b"]', '.content [class~="icon"]', '.content [ class = "icon" ]', '.content [id|="icon"]', '.content [data-slot="icon"]', '.content span[class*="icon"]']) assert.deepEqual(rules('css', `${sel} { line-height: 0 }`), [], sel);
  assert.deepEqual(rules('css', '.content p[aria-label="a b"] { line-height: 1 }'), ['MT-LH-TIGHT']);
  // Each alternative of :is() and :where() is judged with the selector around it, in any order.
  for (const sel of ['.content p:is(.icon, .body)', '.content p:is(.body, .icon)', '.content p:where(:is(.icon, .btn), .body)', '.content p:is(.icon, [class="a):is(b, c"])']) assert.deepEqual(rules('css', `${sel} { font-size: 12px; line-height: 1 }`).sort(), ['MT-FONT-PX', 'MT-LH-TIGHT'], sel);
  for (const sel of ['.content p:is(.icon, .btn)', '.content :is(.icon, .btn)', '.content sup:is(.a, .b)', '.content:is(.a, .b) .icon']) assert.deepEqual(rules('css', `${sel} { line-height: 0 }`), [], sel);
  assert.deepEqual(rules('css', ':root { --title-top: 20vw; --text-measure: 60vw }'), []);
  const ranges = (t) => textFindings(t).filter((f) => f.rule === 'MT-RANGE').length;
  assert.equal(ranges('Call us on 555-1234.'), 0);
  assert.equal(ranges('See pages 950-1020.'), 1);
});

test('FR13 a column, a layer behind a label and an inset shadow are grounds', async () => {
  const body = (c) => `<table style="color:${c}"><col style="background:#111"><tr><td>Cell</td></tr></table><p><a class="b">Label</a></p><p class="s">Shadow</p>`;
  const css = (c) => `.b { position: relative; z-index: 0; display: inline-block; padding: 12px; color: ${c} } .b::before { content: ""; position: absolute; inset: 3px; background: #111; z-index: -1 } .s { color: ${c}; box-shadow: inset 0 0 0 99px #111 }`;
  const fine = await pale(body('#fff'), css('#fff'));
  assert.deepEqual(fine.at, [], JSON.stringify(fine.r.findings));
  assert.equal((await pale(body('#222'), css('#222'))).at.length, 3);
  // Without a stacking context of its own, the label's white is over the layer; with one it is under it.
  const own = (c, more) => `.b { position: relative; display: inline-block; padding: 12px; background: #fff; color: ${c}; ${more} } .b::before { content: ""; position: absolute; inset: 3px; z-index: -1; background: #111 }`;
  const label = '<p><a class="b">Label</a></p>';
  assert.deepEqual((await pale(label, own('#222', ''))).at, []);
  assert.equal((await pale(label, own('#fff', ''))).at.length, 1);
  assert.deepEqual((await pale(label, own('#fff', 'isolation: isolate'))).at, []);
  // A ground that lets the layer through hides nothing: the mixture is measured.
  const veil = (c) => `.a { isolation: isolate; background: #fff; padding: 1rem } .b { position: relative; padding: 12px; background: rgba(255, 255, 255, .1); color: ${c} } .b::before { content: ""; position: absolute; inset: 0; z-index: -1; background: #000 }`;
  assert.equal((await pale('<div class="a"><p class="b">Label</p></div>', veil('#444'))).at.length, 1);
  assert.deepEqual((await pale('<div class="a"><p class="b">Label</p></div>', veil('#fff'))).at, []);
});

test('FR14 a script that never lets go of the page ends the audit', async () => {
  const own = await chromium.launch();
  try {
    const f = write('html', doc('<p>x</p>', '', '<script>addEventListener("load", () => setTimeout(() => { for (;;); }, 0))</script>'));
    await assert.rejects(audit(f, { browser: own, patience: 1 }), /never lets go of the page/);
    const g = write('html', doc('<button onclick="for (;;);">x</button>'));
    await assert.rejects(audit(g, { browser: own, patience: 1, click: ['button'] }), /never lets go of the page/);
    assert.equal(own.contexts().length, 0, 'the page that failed is closed');
    // Loops only once the audit is at work on the page: at the first style the audit adds for a check.
    const late = write('html', doc('<h1>Title</h1><p>Some text to read.</p>', '', '<script>new MutationObserver((l) => { if (l.some((m) => [...m.addedNodes].some((x) => x.tagName === "SCRIPT"))) setTimeout(() => { for (;;); }, 0); }).observe(document.documentElement, { childList: true, subtree: true })</script>'));
    await assert.rejects(audit(late, { browser: own, patience: 1, answer: 4 }), /never lets go of the page/);
    assert.equal(own.contexts().length, 0, 'every page is closed after a late loop');
  } finally { await own.close(); }
});

test('FR15 lite mode reads a stylesheet whose address has no quotes, and keeps what the linter could not check', async () => {
  const css = write('css', 'h1 { font-size: 5vw } h2 { font-size: 5cqi }');
  const r = await audit(write('html', doc('<h1>x</h1>', '', `<link rel=stylesheet href=${path.basename(css)}>`)), { lite: true });
  assert.deepEqual(r.findings.map((f) => f.rule), ['MT-ZOOM-VW']);
  assert.match(r.notVerified.join(), /container units/);
});
