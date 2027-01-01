// Spec 0040: inches on their own. Test names carry the spec IDs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const SCRIPTS = path.join(__dirname, '..');
const { lint } = require(path.join(SCRIPTS, 'lint-css.js'));
const { audit } = require(path.join(SCRIPTS, 'page-audit.js'));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-inch-'));
const write = (name, body) => {
  const p = path.join(tmp, name);
  fs.writeFileSync(p, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title></head><body>${body}</body></html>`);
  return p;
};
const PRIMES = 'straight quotes for primes: ';
let n = 0;
const lintBody = (body) => lint([write(`i${n++}.html`, body)]).findings;
const inches = (body) => lintBody(body).filter((f) => f.measured.startsWith(PRIMES)).map((f) => f.measured.slice(PRIMES.length));

test('I1 a straight double quote after a number is a double prime, and not a quotation', () => {
  for (const [body, want] of [
    ['<p>A 27" screen.</p>', ['27"']],
    ['<p>A 13.3" or 13,3" laptop</p>', ['13.3"', '13,3"']],
    ['<p>A 1/2" bolt, a 5 1/2" pipe and a 5½" nail</p>', ['1/2"', '5 1/2"', '5½"']],
    ['<p>A 27&quot; screen</p>', ['27"']],
    ['<p>From 24" to 32"</p>', ['24"', '32"']],
    ['<p>She is 5\'11" tall with a 27" screen</p>', ['5\'11"', '27"']],
  ]) {
    assert.deepEqual(inches(body), want, body);
    const all = lintBody(body);
    assert.equal(all.filter((f) => f.rule === 'MT-QUOTES').length, 0, `${body}: ${JSON.stringify(all)}`);
    assert.ok(all.filter((f) => f.measured.startsWith(PRIMES)).every((f) => f.rule === 'MT-PUNCT' && f.severity === 'LOW' && /U\+2033/.test(f.fix)));
  }
});

test('I2 a quote that closes a quotation after a number is not an inch mark', () => {
  for (const body of [
    '<p>He was "born in 1990" and "raised in 1991", he said.</p>',
    '<p>"Born\nin 1990", he said.</p>',
    '<p>"<em>Born</em> in 1990", he said.</p>',
    '<p>"<em>Born</em>" and ("the class of 1990").</p>',
    '<p>“Born in 1990", he said.</p>',
    '<p>“He called it "1990", then.”</p>',
    '<p>"<label>Born</label> in 1990", he said.</p>',
    '<p lang="de">„Geboren im Jahr 1990", sagte er.</p>',
    '<p lang="de">„Geboren“ und „im Jahr 1990"</p>',
    '<p lang="fi">”Syntynyt vuonna 1990", hän sanoi.</p>',
    '<p lang="fr">«Né en 1990", dit-il.</p>',
    '<p>"Born in <label>1990"</label>, he said.</p>',
    `<p>"<a class="${'x '.repeat(200)}">Born</a> in 1990", he said.</p>`,
    '<p>"27" is a number and "the new 27" a name.</p>',
    '<p>sizes = ["24","27"] and {"size":"27"}</p>',
    '<p>The model A4" and the price "$27"</p>',
    '<p><code>27"</code></p><img alt="27" src="a.png">',
  ]) assert.deepEqual(inches(body), [], body);
  assert.deepEqual(inches('<p>"A 27" screen", he said, "from 1990".</p>'), ['27"']);
  assert.deepEqual(inches('<p>“The "class of 1990" met a 27" screen.”</p>'), ['27"']);
  assert.deepEqual(inches('<p>"A 27" “big” screen", he said.</p>'), ['27"']);
  assert.ok(lintBody('<p>It is "<label>large</label>" today.</p>').some((f) => f.rule === 'MT-QUOTES'), 'an inline label does not split a quotation');
  assert.deepEqual(inches('<p>"A 27" <em>screen</em>"</p>'), ['27"']);
  assert.deepEqual(inches('<p>"A 27" <em>screen</em>", he said.</p>'), ['27"']);
  assert.deepEqual(inches('<p lang="de">Ein „Bild“ auf 27" und ein „27" Monitor“</p>'), ['27"', '27"']);
  assert.deepEqual(inches('<p>"The best of 1990" had a 27" screen.</p>'), ['27"']);
});

test('I3 a quote left open in one block does not hide an inch mark in the next', () => {
  assert.deepEqual(inches('<p>"An open quote</p><p>A 27" screen</p>'), ['27"']);
  assert.deepEqual(inches('<table><tr><td>"Open</td><td>27"</td></tr></table>'), ['27"']);
});

test('I1 I2 the rendered audit reads inch marks the same way', async () => {
  const browser = await chromium.launch();
  try {
    const r = await audit(write('rendered.html', '<p>A 27" screen.</p><p>He was "<em>born</em> in 1990", he said.</p>'), { browser });
    const m = r.findings.filter((f) => f.rule === 'MT-PUNCT').map((f) => f.measured).join(' | ');
    assert.ok(m.includes('27"'), m);
    assert.ok(!m.includes('1990"'), m);
  } finally {
    await browser.close();
  }
});
