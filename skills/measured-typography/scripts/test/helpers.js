// Shared test helpers (spec 0025 R9). Probes and paths the test files used to copy.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const PY = process.env.MT_PYTHON || 'python3';

// The OFL test fonts and the examples live in the repository, four directories up from here;
// an installed copy of the skill has neither, so tests that need them skip.
const FONTS = path.join(__dirname, '..', '..', '..', '..', 'evals', 'ofl-feature-check', 'files', 'fonts');
const EXAMPLES = path.join(__dirname, '..', '..', '..', '..', 'examples');
const GEORGIA = ['/System/Library/Fonts/Supplemental/Georgia.ttf', '/usr/share/fonts/truetype/msttcorefonts/Georgia.ttf'].find((f) => fs.existsSync(f));

// Probe what the scripts import, not the package name: an empty `fontTools/` directory in
// site-packages is a namespace package, so `import fontTools` succeeds while
// `from fontTools.ttLib import TTFont` fails, and the scripts fail with it.
function fontToolsReady(py = PY, env = process.env) {
  return spawnSync(py, ['-c', 'from fontTools.ttLib import TTFont'], { encoding: 'utf8', env }).status === 0;
}

// Spec 0037 TS1: a folder served on 127.0.0.1 for a test. The path is decoded first and then
// checked, so neither /../ nor /..%2F reaches a file outside the folder.
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' };
function serveFolder(dir, index = 'page.html') {
  const root = path.resolve(dir);
  const server = require('node:http').createServer((req, res) => {
    const missing = () => { res.writeHead(404); res.end(); };
    let rel;
    try {
      rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
      return missing();
    }
    const file = path.resolve(root, `.${path.sep}${rel === '/' ? index : rel}`);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return missing();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const NO_FONTTOOLS = `fontTools missing for ${PY} (set MT_PYTHON)`;
const NO_TEST_FONTS = 'test fonts missing';

module.exports = { PY, FONTS, EXAMPLES, GEORGIA, fontToolsReady, serveFolder, NO_FONTTOOLS, NO_TEST_FONTS };
