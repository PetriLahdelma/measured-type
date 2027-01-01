// Spec 0047: loads prepared ahead, the faster ground lookup, and pages that never settle.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const { audit, pageHelpers } = require('../page-audit.js');

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser.close(); });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-speed-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const LONG = 'A paragraph that is long enough to count as running text, because it holds well over one hundred characters in its two short sentences.';
const page = (body, css = '', head = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title><meta name="viewport" content="width=device-width, initial-scale=1">${head}<style>body { margin: 1.5rem; font: 1.125rem/1.5 serif; color: #222; background: #fff } p { max-width: 30em } ${css}</style></head><body>${body}</body></html>`;
const write = (name, text) => { const p = path.join(tmp, name); fs.writeFileSync(p, text); return p; };

// A browser that counts the pages an audit opens, and how many are open at once.
function counted() {
  const seen = { opened: 0, open: 0, most: 0 };
  const newPage = async (options) => {
    seen.opened++;
    seen.most = Math.max(seen.most, ++seen.open);
    const p = await browser.newPage(options);
    p.on('close', () => seen.open--);
    return p;
  };
  return { seen, browser: { newPage } };
}

test('SP1 loads prepared ahead give the findings that loads one by one give, and every page is closed', async () => {
  const file = write('sp1.html', page(`<h1 style="font-size:5vw">A heading in view width</h1><p style="color:#aaa">${LONG}</p>
<p style="width:60rem;max-width:none;line-height:1.1">${LONG} ${LONG} ${LONG}</p><p>It costs <span style="display:inline-block;width:3ch">12 kg</span>.</p><input placeholder="Name" style="font-size:12px">`, '@media (prefers-color-scheme: dark) { body { background: #111 } }'));
  const [one, many] = [counted(), counted()];
  const a = await audit(file, { browser: one.browser, lanes: 0 });
  const b = await audit(file, { browser: many.browser, lanes: 3 });
  assert.ok(a.findings.length >= 5, JSON.stringify(a.findings));
  assert.deepEqual(b, a);
  assert.equal(one.seen.most, 2, 'the page under test and one more');
  assert.ok(many.seen.most > 2 && many.seen.most <= 5, `${many.seen.most} pages open at once`);
  assert.deepEqual([one.seen.open, many.seen.open], [0, 0]);
  assert.equal(one.seen.opened, many.seen.opened);
});

test('SP1 a failed audit closes the pages it had prepared', async () => {
  const c = counted();
  await assert.rejects(audit(write('sp1-bad.html', page(`<p>${LONG}</p>`)), { browser: c.browser, lanes: 3, baseline: '8px', baselineScope: ':::' }), /not a selector/);
  assert.equal(c.seen.open, 0);
});

test('SP2 a page without web fonts is loaded eight times, and no window twice for the same reason', async () => {
  const c = counted();
  await audit(write('sp2.html', page(`<p>${LONG}</p>`)), { browser: c.browser });
  assert.equal(c.seen.opened, 8);
});

test('SP3 grounds read from the ancestors are the ones the hit test finds', async () => {
  const p = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  const html = page(`<header style="position:sticky;top:0;background:#123;color:#fff">Sticky <a href="#">link</a></header>
<section style="background:#eef"><p>Plain <span style="background:#ff0">marked</span></p></section>
<div style="position:relative;height:3rem"><div style="position:absolute;inset:0;background:#000"></div><p id="over" style="position:relative;color:#fff;margin:0">Over a sibling</p></div>
<div style="background:#a00;width:4rem;height:1rem;white-space:nowrap"><span style="margin-left:6rem">Outside its box</span></div>
<div style="background:#0a0"><p style="position:relative;z-index:-1">Under its parent</p></div>
<div style="height:1500px"></div><table><tr style="background:#111;color:#fff"><td>Cell</td></tr></table>
<div style="margin-top:-1.2rem;background:#00a;color:#fff">Pulled up over the table</div>
<svg width="200" height="40"><rect width="200" height="40" fill="#222"/><text x="5" y="25">Drawn</text></svg><p>Last</p>
<div style="position:fixed;bottom:0;left:0;background:#333;color:#fff">Fixed</div>`);
  for (const without of ['', 'Under its parent']) {
    await p.setContent(html.replace(without && '<div style="background:#0a0"><p style="position:relative;z-index:-1">Under its parent</p></div>', ''));
    await p.evaluate(pageHelpers);
    const r = await p.evaluate(() => {
      const mt = window.__mt;
      const quick = mt.plainStack;
      let used = 0;
      mt.plainStack = (...a) => { const s = quick.apply(mt, a); if (s) used++; return s; };
      const fast = mt.colorSamples();
      mt.plainStack = () => null;
      return { used, fast, slow: mt.colorSamples() };
    });
    assert.deepEqual(r.fast, r.slow);
    if (without) assert.ok(r.used >= 3, `the quick way was used ${r.used} times`);
    else assert.equal(r.used, 0, 'a negative z-index needs the hit test');
  }
  await p.close();
});

test('SP4 a ground set on a table row is the ground of its cells, with and without the hit test', async () => {
  const table = (head, over = '') => page(`<table><thead><tr><th>Name</th><th>Town</th></tr></thead><tbody><tr><td>Aino</td><td>Vaasa</td></tr></tbody></table>${over}`, `thead tr { background: #111; color: ${head} } tbody { background: #eee }`);
  const contrast = async (name, html) => (await audit(write(name, html), { browser })).findings.filter((f) => f.rule === 'MT-CONTRAST');
  const layer = '<div style="position:relative;z-index:-1">Under</div>';
  for (const [name, over] of [['quick', ''], ['hit', layer]]) {
    assert.deepEqual(await contrast(`sp4-${name}.html`, table('#fff', over)), []);
    const dim = await contrast(`sp4-${name}-dim.html`, table('#555', over));
    assert.equal(dim.length, 1, JSON.stringify(dim));
    assert.match(dim[0].measured, /on rgb\(17, 17, 17\)/);
  }
});

// A server whose /never answers nothing, and whose other addresses are given by `routes`.
async function serve(routes) {
  const server = http.createServer((req, res) => {
    if (req.url === '/never') return;
    const [status, body] = routes[req.url] || [404, ''];
    res.writeHead(status, { 'content-type': 'text/html' });
    res.end(body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } };
}

test('RB1 a page that waits for a file that never arrives is checked as it stands, and the report says so', async () => {
  const s = await serve({
    '/': [200, page(`<p style="color:#aaa">${LONG}</p><img src="/never" alt="">`)],
    '/font': [200, page(`<p>${LONG}</p>`, '@font-face { font-family: Late; src: url(/never); font-display: swap } body { font-family: Late, serif }')],
  });
  try {
    const r = await audit(`${s.url}/`, { browser, patience: 0.3 });
    assert.ok(r.findings.some((f) => f.rule === 'MT-CONTRAST'), JSON.stringify(r.findings));
    assert.ok(r.notVerified.some((n) => /^files the page was still waiting for/.test(n)), r.notVerified.join('; '));
    const f = await audit(`${s.url}/font`, { browser, patience: 0.3 });
    assert.ok(f.notVerified.some((n) => /still loading when the audit stopped waiting/.test(n)), f.notVerified.join('; '));
    await assert.rejects(audit(`${s.url}/`, { browser, patience: 'soon' }), /--patience needs a number of seconds/);
  } finally { s.close(); }
});

test('RB2 a page that sends the reader on is followed; an error at the end and a page that never rests are named', async () => {
  const go = (to, ms) => page(`<p>Wait</p><script>setTimeout(() => { location.replace('${to}'); }, ${ms})</script>`);
  const s = await serve({
    '/': [200, go('/en', 30)],
    '/en': [200, page(`<p style="color:#aaa">${LONG}</p>`)],
    '/wall': [200, go('/no', 30)],
    '/no': [403, page('<p>No</p>')],
    '/loop': [200, go('/loop', 30)],
    '/late': [200, go('/no', 450)],
  });
  try {
    const r = await audit(`${s.url}/`, { browser });
    assert.deepEqual(r.findings.map((f) => f.rule).filter((x) => x === 'MT-CONTRAST'), ['MT-CONTRAST']);
    await assert.rejects(audit(`${s.url}/wall`, { browser }), /answered 403: nothing was audited/);
    await assert.rejects(audit(`${s.url}/late`, { browser }), /answered 403|reloaded or went to another address/);
    await assert.rejects(audit(`${s.url}/loop`, { browser }), /reloaded or went to another address while it was being checked: nothing was audited/);
  } finally { s.close(); }
});
