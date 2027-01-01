// Spec 0040: a fine-tune pass for a design system. Test names carry the spec IDs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SKILL = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(SKILL, p), 'utf8');
const flat = (p) => read(p).replace(/\s+/g, ' ');

test('DS1 SKILL.md has the design system workflow straight after fine-tuning a page', () => {
  const skill = read('SKILL.md');
  const heads = [...skill.matchAll(/^### (.+)$/gm)].map((m) => m[1]);
  assert.equal(heads[1], 'Tuning a design system');
  const body = skill.slice(skill.indexOf(`### ${heads[1]}`), skill.indexOf(`### ${heads[2]}`)).replace(/\s+/g, ' ');
  assert.match(body, /source.*tune.*pages that inherit/i);
  assert.match(body, /references\/design-system\.md/);
});

test('DS2 the four steps come in order and each decision has a layer', () => {
  const text = read('references/design-system.md');
  const steps = [...text.matchAll(/^## (\d)\. (.+)$/gm)].map((m) => `${m[1]} ${m[2]}`);
  assert.deepEqual(steps, ['1 Find where type is decided', '2 Choose the pages that will judge it', '3 Tune from tokens to components', '4 Compare every page']);
  const rows = text.slice(text.indexOf('## 3.'), text.indexOf('## 4.')).split('\n').filter((l) => l.startsWith('|'));
  for (const layer of ['Tokens', 'Prose container', 'Headings', 'Tables']) assert.ok(rows.some((r) => r.startsWith(`| ${layer} |`)), layer);
});

test('DS3 the lessons of the trial are in the steps', () => {
  const text = flat('references/design-system.md');
  for (const re of [/generated/i, /no page uses/i, /general text component/i, /centred/i, /line height.*together/i, /768px/]) assert.match(text, re);
});

test('DS4 the report names what bypasses the system and leaves page overrides to the owner', () => {
  const text = flat('references/design-system.md');
  const report = text.slice(text.indexOf('## The report'));
  assert.match(report, /bypass/i);
  assert.match(report, /do not rewrite/i);
});

test('DS5 fine-tune.md points to the design system pass', () => {
  assert.match(flat('references/fine-tune.md'), /project's own system\.\*\*[^*]*design-system\.md/);
});
