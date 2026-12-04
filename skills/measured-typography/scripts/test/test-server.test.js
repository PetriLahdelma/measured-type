// Spec 0037: test servers stay inside their folder. Test names carry the spec IDs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { serveFolder } = require('./helpers.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-server-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

// The request path is sent exactly as written: the client does not tidy away ../ or decode it.
const get = (port, raw) => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port, path: raw }, (res) => {
    let body = '';
    res.on('data', (c) => { body += c; });
    res.on('end', () => resolve({ status: res.statusCode, body }));
  }).on('error', reject);
});

test('TS1 serveFolder serves its folder and nothing outside it, however the path is written', async () => {
  const dir = path.join(tmp, 'site');
  fs.mkdirSync(path.join(dir, 'css'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'page.html'), '<p>inside</p>');
  fs.writeFileSync(path.join(dir, 'css', 'a.css'), 'p { color: red }');
  fs.writeFileSync(path.join(tmp, 'secret.txt'), 'SECRET');
  const server = await serveFolder(dir);
  assert.equal(server.address().address, '127.0.0.1');
  const { port } = server.address();
  try {
    assert.deepEqual(await get(port, '/'), { status: 200, body: '<p>inside</p>' });
    assert.equal((await get(port, '/css/a.css')).body, 'p { color: red }');
    for (const raw of ['/../secret.txt', '/..%2Fsecret.txt', '/..%2fsecret.txt', '/css/..%2F..%2Fsecret.txt', '/%2e%2e/secret.txt', '/..\\secret.txt', '/%E0%A4%A']) {
      const r = await get(port, raw);
      assert.equal(r.status, 404, raw);
      assert.doesNotMatch(r.body, /SECRET/, raw);
    }
  } finally {
    server.close();
  }
});

test('TS2 no test builds a file path from a request URL itself', () => {
  const offenders = fs.readdirSync(__dirname)
    .filter((f) => f.endsWith('.js') && f !== 'helpers.js')
    .filter((f) => /path\.(join|resolve)\([^)]*req\.url/.test(fs.readFileSync(path.join(__dirname, f), 'utf8')));
  assert.deepEqual(offenders, []);
});
