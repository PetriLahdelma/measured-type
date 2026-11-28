// Spec 0036: every file under a named license. Test names carry the spec IDs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const SKILL = 'skills/measured-typography';
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
const top = (files, depth) => [...new Set(files.map((f) => f.split('/').slice(0, depth + 1).join('/')))];
// A folder is named as "docs/", a file by its name, and a name stands alone (README.md is not CONTRIBUTING.md).
const names = (text, entry, isDir) => new RegExp(`(^|[\\s(,/])${entry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${isDir ? '/' : '(?![\\w.-])'}`).test(text);
const isDir = (prefix, entry) => tracked.some((f) => f.startsWith(`${prefix}${entry}/`));
const LICENSE_FILES = /^LICENSE(-.*)?(\.txt)?$/;

test('LC1 LICENSE names every top-level folder and file the repository tracks', () => {
  const license = read('LICENSE');
  // The README files are named together; the brand folder is named as .github/brand/.
  const missing = top(tracked, 0)
    .filter((e) => !LICENSE_FILES.test(e) && e !== '.gitignore' && e !== 'README.md')
    .filter((e) => (e === '.github' ? !/\.github\/brand\//.test(license) : !names(license, e, isDir('', e))));
  assert.deepEqual(missing, []);
  assert.match(license, /README files/);
});

test('LC2 the opening of LICENSE counts the licenses its numbered sections grant', () => {
  const license = read('LICENSE');
  const granted = [...license.matchAll(/^\d+\. [^\n]*?(CC BY|MIT|SIL Open Font License)/gm)].length;
  const words = ['zero', 'one', 'two', 'three', 'four', 'five'];
  const opening = license.split('\n\n')[0];
  assert.match(opening, new RegExp(`\\b${words[granted]} licenses\\b`), `${granted} licenses granted; opening: ${opening}`);
});

test('LC3 the skill folder LICENSE names every top-level entry an install copies', () => {
  const license = read(`${SKILL}/LICENSE`);
  const entries = top(tracked.filter((f) => f.startsWith(`${SKILL}/`)).map((f) => f.slice(SKILL.length + 1)), 0);
  const missing = entries.filter((e) => e !== 'LICENSE' && !names(license, e, isDir(`${SKILL}/`, e)));
  assert.deepEqual(missing, []);
});

test('LC4 CONTRIBUTING.md names the same folders under text and code as LICENSE', () => {
  const contributing = read('CONTRIBUTING.md').split('## Licensing of contributions')[1].split('\n## ')[0];
  for (const folder of ['references', 'docs', 'specs', 'scripts', 'tools', 'evals', 'examples']) {
    assert.match(contributing, new RegExp(`\`${folder}/\``), folder);
  }
});
