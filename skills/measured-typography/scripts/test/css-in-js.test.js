// Spec 0034: styles written in script, values behind tokens. Test names carry the spec IDs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SCRIPTS = path.join(__dirname, '..');
const LINT = path.join(SCRIPTS, 'lint-css.js');
const { lint } = require(LINT);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mt-cssinjs-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const write = (name, text) => { const p = path.join(tmp, name); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
const hit = (r, rule, line) => r.findings.some((f) => f.rule === rule && (line === undefined || f.line === line));
const show = (r) => JSON.stringify(r.findings.map((f) => [f.rule, f.line, f.measured]));

test('CJ1 a run that read no source is never an approval and exits 2', () => {
  const file = write('cj1/notes.txt', 'font-size: 5vw\n');
  const r = lint([file]);
  assert.equal(r.verdict, 'Nothing checked');
  assert.match(r.notVerified.join(' '), /notes\.txt/);
  const run = spawnSync(process.execPath, [LINT, file], { encoding: 'utf8' });
  assert.equal(run.status, 2, run.stdout + run.stderr);
  assert.doesNotMatch(run.stdout, /Approve/);
  const empty = path.join(tmp, 'cj1-empty');
  fs.mkdirSync(empty);
  assert.equal(lint([empty]).verdict, 'Nothing checked');
  assert.equal(spawnSync(process.execPath, [LINT, empty], { encoding: 'utf8' }).status, 2);
});

test('CJ1 a file type the linter does not read is named beside the files it did read', () => {
  const r = lint([write('cj1b/a.css', 'p { line-height: 1.5; }\n'), write('cj1b/b.styl', 'p\n  font-size 5vw\n')]);
  assert.equal(r.verdict, 'Approve');
  assert.match(r.notVerified.join(' '), /b\.styl/);
});

test('CJ2 a styled-components template is linted as CSS with its own line numbers', () => {
  const r = lint([write('cj2/Title.tsx', [
    "import styled from 'styled-components';",
    'export const Title = styled.h1`',
    '  font-size: 5vw;',
    '  text-align: justify;',
    '`;',
    'export const Body = styled.p`',
    '  line-height: 20px;',
    '`;',
    '',
  ].join('\n'))]);
  assert.ok(hit(r, 'MT-ZOOM-VW', 3), show(r));
  assert.ok(hit(r, 'MT-JUSTIFY', 4), show(r));
  assert.ok(hit(r, 'MT-LH-LENGTH', 7), show(r));
  assert.match(r.verdict, /^Block/);
});

test('CJ2 plain script files are searched, and styled(), attrs(), css and createGlobalStyle are read', () => {
  const dir = path.join(tmp, 'cj2b');
  write('cj2b/a.ts', "import styled, { css } from 'styled-components';\nexport const A = styled(Link).attrs({ role: 'link' })`\n  text-align: justify;\n`;\nexport const mix = css`\n  font-size: 6vw;\n`;\n");
  write('cj2b/global.js', "export const G = createGlobalStyle`\n  html { font-size: 14px; }\n`;\n");
  write('cj2b/types.d.ts', 'export const x = css`\n  font-size: 6vw;\n`;\n');
  write('cj2b/app.min.js', 'export const x = css`font-size: 6vw;`;\n');
  const r = lint([dir]);
  assert.ok(hit(r, 'MT-JUSTIFY', 3), show(r));
  assert.ok(hit(r, 'MT-ZOOM-VW', 6), show(r));
  assert.ok(r.findings.some((f) => f.rule === 'MT-ROOT-PX' && /global\.js$/.test(f.file) && f.line === 2), show(r));
  assert.ok(!r.findings.some((f) => /types\.d\.ts$|app\.min\.js$/.test(f.file)), show(r));
});

test('CJ2 a heading set in a styled template keeps the heading exemptions', () => {
  const r = lint([write('cj2c/H.ts', 'export const H = styled.h2`\n  line-height: 2.5rem;\n`;\n')]);
  assert.ok(!hit(r, 'MT-LH-LENGTH'), show(r));
});

test('CJ3 an interpolation is not evaluated, the declarations around it are, and the file says so', () => {
  const r = lint([write('cj3/Card.tsx', [
    'export const Card = styled.div`',
    '  font-size: ${(p) => p.size};',
    '  ${mixin};',
    '  color: ${({ theme }) => theme.ink};',
    '  text-align: justify;',
    '`;',
    '',
  ].join('\n'))]);
  assert.ok(hit(r, 'MT-JUSTIFY', 5), show(r));
  assert.equal(r.findings.length, 1, show(r));
  const notes = r.notVerified.filter((n) => /Card\.tsx/.test(n) && /interpolat/.test(n));
  assert.equal(notes.length, 1, r.notVerified.join(' | '));
});

test('CJ4 a vanilla-extract style object is read', () => {
  const r = lint([write('cj4/styles.css.ts', "import { style } from '@vanilla-extract/css';\nexport const hero = style({\n  fontSize: '6vw',\n  lineHeight: '20px',\n});\nexport const copy = style({\n  lineHeight: '20px',\n  textAlign: 'justify',\n});\n")]);
  assert.ok(hit(r, 'MT-ZOOM-VW', 3), show(r));
  assert.ok(hit(r, 'MT-LH-LENGTH', 7), show(r));
  assert.ok(hit(r, 'MT-JUSTIFY', 8), show(r));
  assert.ok(!hit(r, 'MT-LH-LENGTH', 4), 'hero is a heading name: ' + show(r));
  assert.match(r.findings.find((f) => f.rule === 'MT-ZOOM-VW').measured, /hero/);
});

test('CJ4 keys of one object form one rule, numbers follow React, and non-literals are left alone', () => {
  const r = lint([write('cj4b/View.jsx', [
    'const copy = { textAlign: "justify", hyphens: "auto" };',
    'const tight = { lineHeight: 1.5 };',
    'const caps = { textTransform: "uppercase", letterSpacing: "0.06em" };',
    'const dynamic = { fontSize: size, lineHeight: `${n}px`, textAlign: align };',
    'type Props = { fontSize: string; lineHeight: number };',
    'export const V = () => <p style={{ letterSpacing: 2, marginLeft: 8 }}>x</p>;',
    '',
  ].join('\n'))]);
  assert.ok(!hit(r, 'MT-JUSTIFY'), show(r));
  assert.ok(!hit(r, 'MT-LH-LENGTH'), show(r));
  assert.ok(!hit(r, 'MT-CAPS-TRACKING'), show(r));
  assert.ok(hit(r, 'MT-LS-PX', 6), show(r));
  assert.ok(hit(r, 'MT-PHYSICAL', 6), show(r));
  assert.ok(r.findings.every((f) => f.line === 6), show(r));
});

test('CJ4 a body size in pixels and a tight multiplier are found in an object', () => {
  const r = lint([write('cj4c/theme.ts', 'export const body = { fontSize: 14, lineHeight: 1.1 };\n')]);
  assert.ok(hit(r, 'MT-FONT-PX', 1), show(r));
  assert.ok(hit(r, 'MT-LH-TIGHT', 1), show(r));
});

test('CJ5 a value behind a token is checked where it is used, and the finding names the token', () => {
  const r = lint([
    write('cj5/tokens.css', ':root { --body: 14px; --lh: 20px; --h: 5vw; }\n'),
    write('cj5/site.css', 'body { font-size: var(--body); line-height: var(--lh); }\n.promo { font-size: var(--h); }\n'),
  ]);
  const px = r.findings.find((f) => f.rule === 'MT-FONT-PX');
  assert.ok(px && /site\.css$/.test(px.file) && px.line === 1, show(r));
  assert.match(px.measured, /--body: 14px/);
  assert.ok(r.findings.some((f) => f.rule === 'MT-LH-LENGTH' && /site\.css$/.test(f.file) && /--lh: 20px/.test(f.measured)), show(r));
  assert.ok(r.findings.some((f) => f.rule === 'MT-ZOOM-VW' && /site\.css$/.test(f.file) && f.line === 2), show(r));
});

test('CJ5 a fluid size token is reported once, at its definition', () => {
  const r = lint([write('cj5b/a.css', ':root { --font-size-hero: 5vw; }\nh1 { font-size: var(--font-size-hero); }\n')]);
  const zoom = r.findings.filter((f) => f.rule === 'MT-ZOOM-VW');
  assert.equal(zoom.length, 1, show(r));
  assert.equal(zoom[0].line, 1);
});

test('CJ5 a token with several values is not resolved, and the report counts what was left', () => {
  const r = lint([write('cj5c/a.css', ':root { --lh: 1.5; }\n@media (min-width: 60em) { :root { --lh: 24px; } }\nbody { line-height: var(--lh); }\np { line-height: var(--unknown); }\n')]);
  assert.ok(!hit(r, 'MT-LH-LENGTH'), show(r));
  assert.match(r.notVerified.join(' | '), /2 declarations? .*custom propert/);
});

test('CJ5 a fallback is used when the token is defined nowhere, and tokens resolve through tokens', () => {
  const r = lint([write('cj5d/a.css', ':root { --base: 20px; --lh: var(--base); }\nbody { line-height: var(--lh); }\np { line-height: var(--missing, 18px); }\n')]);
  assert.ok(hit(r, 'MT-LH-LENGTH', 2), show(r));
  assert.ok(hit(r, 'MT-LH-LENGTH', 3), show(r));
});

test('CJ6 Tailwind arbitrary leading and text sizes are read', () => {
  const r = lint([write('cj6/P.tsx', 'export const P = () => (\n  <div>\n    <p className="leading-[14px] text-[14px]">x</p>\n    <h2 className="leading-[2.5rem] text-[32px]">y</h2>\n    <p className="leading-[1.5] text-[0.875rem]">z</p>\n  </div>\n);\n')]);
  assert.ok(hit(r, 'MT-LH-LENGTH', 3), show(r));
  assert.ok(hit(r, 'MT-FONT-PX', 3), show(r));
  assert.ok(r.findings.every((f) => f.line === 3), show(r));
});
