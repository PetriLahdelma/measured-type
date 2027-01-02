// Spec 0043: the measured-type command, its report and the guide by hand. Test names carry the spec IDs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');

const ROOT = path.join(__dirname, '..', '..');
const SKILL = path.join(ROOT, 'skills', 'measured-typography');
const CLI = path.join(ROOT, 'tools', 'cli.js');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const PLAIN = require('../plain.js');
const { html, summary } = require('../report.js');
const { target, launch, pictures } = require('../cli.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-cli-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
// The repository keeps Playwright in the skill folder; an npx install has it beside the package.
const env = { ...process.env, NODE_PATH: [path.join(SKILL, 'node_modules'), process.env.NODE_PATH].filter(Boolean).join(path.delimiter) };
const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: tmp, env, encoding: 'utf8' });
const PAGE = path.join(tmp, 'page.html');
fs.writeFileSync(PAGE, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>A &lt;b&gt;small&lt;/b&gt; page</title><style>body { font: 1rem/1.5 serif; color: #222; background: #fff } .pale { color: #ccc }</style></head><body><main><h1>Title</h1><p class="pale">It's pale text.</p></main></body></html>`);

test('CL1 the command writes a readable report, prints a summary and exits 0', () => {
  const r = run('page.html');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Start here\n {2}- Some text is too pale to read comfortably/);
  const report = fs.readFileSync(path.join(tmp, 'measured-type-report.html'), 'utf8');
  assert.match(report, /<h3>Some text is too pale to read comfortably<\/h3>/);
  assert.match(report, /<dt>Measured<\/dt>\n<dd>1\.61:1/);
  assert.match(report, /<dt>Try<\/dt>\n<dd>color: /);
  assert.match(report, /data:image\/jpeg;base64,/);
  assert.match(report, /<h2>Not checked<\/h2>/);
  assert.doesNotMatch(r.stdout + report.replace(/base64,[^"]+/g, ''), /Verdict|\bBlock\b|\bHIGH\b/);
  assert.equal(run('page.html').status, 0, 'a report replaces an earlier report');
});

test('CL1 the report passes the skill\'s own audit with nothing above LOW, with a long address in it', async () => {
  // A stylesheet the page cannot read is named in full under "Not checked".
  const folder = fs.mkdtempSync(path.join(tmp, 'afolder-'));
  const sheet = `${'astylesheetwithalongname'.repeat(4)}.css`;
  fs.writeFileSync(path.join(folder, sheet), 'body { color: #222 }');
  fs.writeFileSync(path.join(folder, 'page.html'), fs.readFileSync(PAGE, 'utf8').replace('<style>', `<link rel="stylesheet" href="${sheet}"><style>`));
  run(path.join(folder, 'page.html'), '--out', 'own.html');
  const written = fs.readFileSync(path.join(tmp, 'own.html'), 'utf8');
  assert.match(written, /astylesheetwithalongname[^<]*\.css/);
  assert.doesNotMatch(written, /afolder-/);
  const r = spawnSync(process.execPath, [path.join(SKILL, 'scripts', 'page-audit.js'), 'own.html', '--json'], { cwd: tmp, env, encoding: 'utf8', maxBuffer: 1e8 });
  const own = JSON.parse(r.stdout);
  assert.equal(own.mode, 'rendered', 'the report was not opened in a browser');
  const above = own.findings.filter((f) => f.severity !== 'LOW' && f.rule !== 'MT-FONT-FALLBACK');
  assert.deepEqual(above, []);
});

test('CL2 page text and titles are escaped in the report', () => {
  const out = html({ findings: [{ rule: 'MT-CONTRAST', severity: 'HIGH', location: 'p', measured: '<img src=x onerror=alert(1)>', fix: '"&' }], notVerified: ['<i>'] }, { name: '<script>1</script>' });
  assert.doesNotMatch(out, /<img src=x|<script>|<i>/);
});

test('CL3 every rule in the catalogue has plain words, and no rule that is gone has', () => {
  const ids = [...read('skills/measured-typography/references/audit.md').matchAll(/^\| (MT-[A-Z0-9-]+) \|/gm)].map((m) => m[1]).sort();
  assert.deepEqual(Object.keys(PLAIN).sort(), ids);
  for (const [id, [title, why]] of Object.entries(PLAIN)) {
    assert.ok(title.length > 10 && title.length <= 70 && /[.]$/.test(why), id);
    assert.doesNotMatch(title + why, /WCAG|CSS px|MT-/, id);
  }
});

test('CL4 an address needs no https, a file wins over an address, and a mistake is named with exit 2', () => {
  assert.equal(target('example.com/post'), 'https://example.com/post');
  for (const a of ['example.com/post.html', 'example.com?lang=en', 'example.com#section', 'example.com:8080/a?b=c']) assert.equal(target(a), `https://${a}`);
  assert.equal(target('localhost:3000'), 'http://localhost:3000');
  assert.match(target(PAGE), /^file:/);
  for (const [args, re] of [[[], /usage/], [['missing.html'], /not a file here/], [['pages/missing.html'], /not a file here/], [['.'], /is a folder/], [['page.html', '--nope'], /unknown option/]]) {
    const r = run(...args);
    assert.equal(r.status, 2, args.join());
    assert.match(r.stderr, re);
  }
});

test('CL4 a file that is not a report is never replaced', () => {
  const mine = path.join(tmp, 'mine.html');
  fs.writeFileSync(mine, 'mine');
  const r = run('page.html', '--out', 'mine.html');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /choose another name/);
  assert.equal(fs.readFileSync(mine, 'utf8'), 'mine');
  // Nor is one that only mentions the mark of a report, such as the program's own source.
  const source = read('tools/report.js');
  fs.writeFileSync(mine, source);
  assert.equal(run('page.html', '--out', 'mine.html').status, 2);
  assert.equal(fs.readFileSync(mine, 'utf8'), source);
});

test('CL1 every place keeps its measurement and its fix, those past the fourth in a list that opens', () => {
  const findings = Array.from({ length: 7 }, (_, k) => ({ rule: 'MT-CONTRAST', severity: 'HIGH', location: `p.n${k}`, measured: `m${k}`, fix: `f${k}` }));
  const out = html({ findings, notVerified: [] }, { name: 'x' });
  for (const { location, measured, fix } of findings) for (const part of [location, `<dt>Measured</dt>\n<dd>${measured}</dd>`, `<dt>Try</dt>\n<dd>${fix}</dd>`]) assert.ok(out.includes(part), part);
  assert.match(out, /<details>\n<summary>3 more places<\/summary>/);
});

test('CL5 without Playwright\'s Chromium the command uses Chrome or Edge, and says what to do when there is neither', async () => {
  const tried = [];
  const only = (channel) => ({ launch: async (o) => { tried.push(o.channel); if (o.channel !== channel) throw new Error('missing'); return 'browser'; } });
  assert.equal(await launch(only('chrome')), 'browser');
  assert.deepEqual([...new Set(tried)], [undefined, 'chrome']); // each is tried in its sandbox first, except by the root account
  await assert.rejects(launch(only('none')), /install Chrome/);
});

test('CL6 the package holds the command, the scripts it needs and no references, and stays unpublished until the owner says so', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.private, true);
  assert.deepEqual(pkg.bin, { 'measured-type': 'tools/cli.js' });
  assert.equal(pkg.dependencies.playwright, JSON.parse(read('skills/measured-typography/package.json')).dependencies.playwright);
  const packed = JSON.parse(spawnSync('npm', ['pack', '--dry-run', '--json'], { cwd: ROOT, encoding: 'utf8', shell: process.platform === 'win32' }).stdout);
  const files = (Array.isArray(packed) ? packed[0] : Object.values(packed)[0]).files.map((f) => f.path);
  const scripts = 'skills/measured-typography/scripts';
  for (const f of ['tools/cli.js', 'tools/report.js', 'tools/plain.js', `${scripts}/page-audit.js`, `${scripts}/measure-line.js`, `${scripts}/lint-css.js`, `${scripts}/apca.js`, `${scripts}/contrast-fix.js`, `${scripts}/estimate-measure.js`, 'LICENSE-MIT.txt']) assert.ok(files.includes(f), `${f} missing: ${files}`);
  assert.ok(!files.some((f) => /references|SKILL\.md|evals|\/test\//.test(f)), files.join());
  // Every local file the packed scripts load is packed too.
  for (const f of files.filter((x) => x.endsWith('.js'))) {
    for (const m of read(f).matchAll(/require\('(\.[^']+)'\)/g)) {
      const needed = path.relative(ROOT, createRequire(path.join(ROOT, f)).resolve(m[1])).split(path.sep).join('/');
      assert.ok(files.includes(needed), `${f} loads ${needed}, which is not packed`);
    }
  }
});

test('BH1 docs/by-hand.md has the seven passes of fine-tune.md in the same order, each with what to look for and CSS or characters to use', () => {
  const passes = (t) => [...t.matchAll(/^#{2,3} (\d)\. /gm)].map((m) => m[1]).join('');
  const hand = read('docs/by-hand.md');
  assert.equal(passes(hand), '1234567');
  assert.equal(passes(read('skills/measured-typography/references/fine-tune.md')), '1234567');
  for (const part of hand.split(/^## \d\. /m).slice(1)) {
    assert.match(part, /\*\*Look for\*\*/);
    assert.match(part, /```(css|html)|^\| /m);
  }
});

test('BH1 the README has a way in for people without an agent', () => {
  const readme = read('README.md');
  assert.match(readme, /^## Without an agent$/m);
  assert.match(readme, /npx github:PetriLahdelma\/measured-type https?:\/\//);
  assert.match(readme, /docs\/by-hand\.md/);
});

test('CL1 the summary counts places and says when there is nothing', () => {
  const f = { rule: 'MT-QUOTES', severity: 'LOW', location: 'p', measured: 'm', fix: 'f' };
  assert.match(summary({ findings: [f, f] }), /1 thing to refine:\n\nFinishing touches\n {2}- Some quotation marks or apostrophes are not the right ones \(2 places\)/);
  assert.match(summary({ findings: [] }), /nothing to refine/);
});

test('FR16 a report that has no folder to go to is refused before the page is read', () => {
  const r = run('page.html', '--out', 'none/report.html');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /there is no folder none/);
  assert.match(run('page.html', '--out', 'page.html/report.html').stderr, /there is no folder page\.html/);
});

test('EO1 an empty report name is refused before the page is read', () => {
  for (const out of [['--out='], ['--out', ''], ['--out']]) {
    const r = run('page.html', ...out);
    assert.equal(r.status, 2, out.join(' '));
    assert.match(r.stderr, /^usage: measured-type/, out.join(' '));
    assert.equal(r.stdout, '', out.join(' '));
  }
});

test('RB3 a page with a file that never arrives still gets its report and its pictures', async () => {
  const server = require('node:http').createServer((req, res) => {
    if (req.url !== '/') return; // /never is left waiting
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(fs.readFileSync(PAGE, 'utf8').replace('</main>', '<img src="/never" alt=""></main>'));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const child = require('node:child_process').spawn(process.execPath, [CLI, `http://127.0.0.1:${server.address().port}/`, '--out', 'late.html', '--patience', '0.5'], { cwd: tmp, env });
  let said = '';
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { said += d; });
  const status = await new Promise((r) => child.on('exit', r));
  server.closeAllConnections();
  server.close();
  assert.equal(status, 0, said);
  const report = fs.readFileSync(path.join(tmp, 'late.html'), 'utf8');
  assert.match(report, /still waiting for/);
  assert.equal(report.match(/data:image\/jpeg;base64,/g).length, 2);
  assert.match(run('page.html', '--patience', 'soon').stderr, /--patience needs a number of seconds/);
});

test('FR14 a page that never answers ends the wait for its pictures', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-loop-'));
  const file = path.join(dir, 'a.html');
  fs.writeFileSync(file, '<!doctype html><html lang="en"><title>t</title><p>x</p><script>addEventListener("load", () => setTimeout(() => { for (;;); }, 0))</script></html>');
  const browser = await launch(require(require.resolve('playwright', { paths: [SKILL] })).chromium);
  try {
    await assert.rejects(pictures(browser, target(file), 1, 4), /never lets go of the page/);
  } finally { await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
