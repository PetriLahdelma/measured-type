// Spec 0035: text the page hides at load. Test names carry the spec IDs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { chromium } = require('playwright');

const SCRIPT = path.join(__dirname, '..', 'page-audit.js');
const { audit } = require(SCRIPT);

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser.close(); });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-hidden-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const write = (name, text) => { const p = path.join(tmp, name); fs.writeFileSync(p, text); return p; };

// Pale text at 1.9:1 in each state the reader opens later, and once more where it is always shown.
const PALE = 'color: #bbb';
const page = (body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>t</title>
<style>body { font: 1rem/1.5 Georgia, serif; color: #222; background: #fff; margin: 2rem; } .pale { ${PALE} }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } .css-hidden { display: none; }</style>
</head><body><main><h1>Settings</h1><p>Plain text that the page always shows, set in a dark ink on white.</p>${body}</main></body></html>`;
const STATES = `
<button class="tab" onclick="document.querySelector('#panel').hidden = false">Billing</button>
<div id="panel" hidden><p class="pale in-panel">Billing text in a tab panel the page hides until the tab is chosen.</p></div>
<details><summary>More</summary><p class="pale in-details">Text in a closed details element below its summary line.</p></details>
<dialog><p class="pale in-dialog">Text in a dialog that is not open when the page loads.</p></dialog>
<div popover id="pop"><p class="pale in-popover">Text in a popover that is not showing.</p></div>
<div hidden="until-found"><p class="pale in-found">Text the browser shows when find in page reaches it.</p></div>
<p class="css-hidden pale in-css">Text a stylesheet hides with display none.</p>
<span class="sr">Text for screen readers only, never meant to be seen.</span>
<select><option>An option label</option></select>`;

const contrastAt = (r, cls) => r.findings.some((f) => f.rule === 'MT-CONTRAST' && f.location.includes(cls));
const show = (r) => JSON.stringify(r.findings.map((f) => [f.rule, f.location]));

test('HS1 the content of a closed details element and of hidden=until-found is not on screen', async () => {
  const r = await audit(write('hs1.html', page(STATES)), { browser });
  assert.ok(!contrastAt(r, 'in-details'), show(r));
  assert.ok(!contrastAt(r, 'in-found'), show(r));
});

test('HS2 text hidden at load is counted by kind under Not verified, with how to open it', async () => {
  const r = await audit(write('hs2.html', page(STATES)), { browser });
  for (const cls of ['in-panel', 'in-details', 'in-dialog', 'in-popover', 'in-css']) assert.ok(!contrastAt(r, cls), show(r));
  const note = r.notVerified.find((n) => /hidden at load/.test(n));
  assert.ok(note, r.notVerified.join(' | '));
  assert.match(note, /closed details/);
  assert.match(note, /closed dialog/);
  assert.match(note, /popover/);
  assert.match(note, /hidden attribute/);
  assert.match(note, /display: none/);
  assert.match(note, /--open/);
  assert.match(note, /--click/);
  assert.doesNotMatch(note, /screen reader|option/i);
});

test('HS2 a page with nothing hidden says nothing about hidden text', async () => {
  const r = await audit(write('hs2b.html', page('<p>Nothing is hidden here at all, the page shows every line.</p>')), { browser });
  assert.ok(!r.notVerified.some((n) => /hidden at load/.test(n)), r.notVerified.join(' | '));
});

test('HS3 --open opens details, dialogs, popovers and until-found, and leaves a plain hidden attribute alone', async () => {
  const r = await audit(write('hs3.html', page(STATES)), { browser, open: true });
  for (const cls of ['in-details', 'in-dialog', 'in-popover', 'in-found']) assert.ok(contrastAt(r, cls), `${cls}: ${show(r)}`);
  assert.ok(!contrastAt(r, 'in-panel'), show(r));
  const note = r.notVerified.find((n) => /hidden at load/.test(n)) || '';
  assert.match(note, /in hidden attribute/);
  assert.doesNotMatch(note, /in (closed details|closed dialog|popover not showing)/);
});

test('HS4 --click opens a state the page controls, in order, and waits for what it fetches', async () => {
  const server = http.createServer((req, res) => {
    if (req.url === '/part') {
      setTimeout(() => res.end('<p class="pale in-fetched">Text the second tab fetches from the server after the click.</p>'), 300);
      return;
    }
    res.setHeader('content-type', 'text/html');
    res.end(page(`${STATES}<button class="second" onclick="fetch('/part').then((r) => r.text()).then((t) => { document.querySelector('#more').innerHTML = t; })">More</button><div id="more"></div>`));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const r = await audit(`http://127.0.0.1:${server.address().port}/`, { browser, click: ['button.tab', 'button.second'] });
    assert.ok(contrastAt(r, 'in-panel'), show(r));
    assert.ok(contrastAt(r, 'in-fetched'), show(r));
  } finally {
    server.close();
  }
});

test('HS4 a click selector that matches nothing, or is not a selector, is an error that names it', async () => {
  const file = write('hs4.html', page(STATES));
  await assert.rejects(audit(file, { browser, click: ['.no-such-tab'] }), /--click \.no-such-tab/);
  await assert.rejects(audit(file, { browser, click: ['button[['] }), /--click button\[\[/);
  const run = spawnSync(process.execPath, [SCRIPT, file, '--click', '.no-such-tab'], { encoding: 'utf8' });
  assert.equal(run.status, 2, run.stdout + run.stderr);
  assert.match(run.stderr, /\.no-such-tab/);
});

test('HS4 --click is read from the command line, and may be given more than once', () => {
  const file = write('hs4b.html', page(STATES));
  const run = spawnSync(process.execPath, [SCRIPT, file, '--json', '--click', 'button.tab', '--click=summary', '--open'], { encoding: 'utf8' });
  const r = JSON.parse(run.stdout);
  assert.ok(contrastAt(r, 'in-panel'), show(r));
  assert.ok(contrastAt(r, 'in-dialog'), show(r));
});

test('HS5 --storage-state loads cookies, so a signed-in page is audited as signed in', async () => {
  const server = http.createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    const signedIn = /(^|;\s*)session=ok/.test(req.headers.cookie || '');
    res.end(page(signedIn ? '<p class="pale in-account">Account text a reader sees only after signing in.</p>' : '<p>Please sign in to see your account.</p>'));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const url = `http://127.0.0.1:${server.address().port}/`;
    const state = write('state.json', JSON.stringify({ cookies: [{ name: 'session', value: 'ok', domain: '127.0.0.1', path: '/', expires: -1, httpOnly: false, secure: false, sameSite: 'Lax' }], origins: [] }));
    assert.ok(!contrastAt(await audit(url, { browser }), 'in-account'));
    const r = await audit(url, { browser, storageState: state });
    assert.ok(contrastAt(r, 'in-account'), show(r));
  } finally {
    server.close();
  }
});

test('HS5 a storage state that is missing or not JSON is an error that names it', async () => {
  const file = write('hs5.html', page(''));
  await assert.rejects(audit(file, { browser, storageState: path.join(tmp, 'nope.json') }), /--storage-state .*nope\.json/);
  await assert.rejects(audit(file, { browser, storageState: write('bad.json', 'not json') }), /--storage-state .*bad\.json/);
});
