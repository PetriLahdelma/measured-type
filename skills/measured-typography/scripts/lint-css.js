#!/usr/bin/env node
/**
 * Static typography lint for CSS and HTML, with the rule IDs and severities of
 * references/audit.md. No dependencies, no browser.
 *
 *   node scripts/lint-css.js styles/ page.html
 *   node scripts/lint-css.js src --diff origin/main     only lines changed since that ref
 *   node scripts/lint-css.js site.css --rtl             physical sides become HIGH
 *   node scripts/lint-css.js site.css --json
 *
 * Directories are searched for .css, .scss, .less, .html, .vue, .svelte,
 * .astro, .jsx, .tsx, .js, .ts, .mjs, .cjs, .mts and .cts files (node_modules,
 * dist, build, coverage, vendor and dot folders skipped, with .d.ts and .min.js
 * files). Script files contribute the CSS in styled, css and createGlobalStyle
 * templates and their style objects (fontSize: '5vw'); a value written as
 * var(--token) is checked with the token's value when the linted files give it
 * exactly one. Sass and Less `//` comments are blanked; components
 * contribute their <style> blocks; Tailwind classes in class and className
 * attributes, in cn(), clsx() and similar calls, Vue :class, Astro class:list
 * and Svelte class: directives are checked for justify, vw sizes, physical sides, untracked
 * capitals, px tracking, ch measures and thin or tight reading text. Template
 * text in components and JSX is code and is not checked for quotes or dashes.
 * Fluid sizes are evaluated, not pattern-matched: each
 * font-size or size token that uses vw/vi is computed at 200% and 500% zoom on
 * windows from 320 to 2560px.
 *
 * Exit code 1 when a HIGH finding remains (verdict Block), 0 otherwise, 2 on a
 * usage error or when no source was read (verdict Nothing checked). Rendered checks need scripts/page-audit.js.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { estimate, describe } = require('./estimate-measure.js');

const ROOT_PX = 16;
const VIEW_ASPECT = 900 / 1280; // vh and vb are read against a 1280x900 window
const ORDER = { HIGH: 0, MEDIUM: 1, LOW: 2 };

// ---------- CSS ----------

// Spec 0030 X1: string-aware, so a comment opener inside a string or url() is not a comment.
function stripComments(text) {
  return stripLineComments(text, { slashSlash: false });
}

// Blocks in source order: { prelude, line, decls: [{ prop, value, line }] }
function parseCss(source, lineOffset = 0) {
  const text = stripComments(source);
  const blocks = [];
  const stack = [];
  let buf = '';
  let bufLine = null;
  let line = 1 + lineOffset;
  let quote = null;
  const reset = () => { buf = ''; bufLine = null; };
  const flush = () => {
    const raw = buf.trim();
    const i = raw.indexOf(':');
    if (stack.length && i > 0) {
      const name = raw.slice(0, i).trim();
      const prop = name.startsWith('--') ? name : name.toLowerCase(); // custom properties keep their case
      if (/^(--[\w-]+|[-a-z]+)$/.test(prop)) {
        const value = raw.slice(i + 1).trim().replace(/!important$/i, '').trimEnd();
        stack[stack.length - 1].decls.push({ prop, value, line: bufLine, endLine: line });
      }
    }
    reset();
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      // Spec 0051 FR4: a backslash takes the next character with it, and a line end closes a string left open.
      if (c === '\\' && i + 1 < text.length) {
        const next = text[i + 1] === '\r' && text[i + 2] === '\n' ? '\r\n' : text[i + 1];
        buf += c + next;
        i += next.length;
        if (next.endsWith('\n')) line++;
        continue;
      }
      if (c === '\n') line++;
      buf += c;
      if (c === quote || c === '\n') quote = null;
      continue;
    }
    if (c === '"' || c === "'") { quote = c; buf += c; continue; }
    if (c === '{') {
      const block = { prelude: buf.trim(), line: bufLine ?? line, decls: [] };
      stack.push(block);
      blocks.push(block);
      reset();
    } else if (c === '}') {
      flush();
      stack.pop();
    } else if (c === ';') {
      if (stack.length) flush();
      else reset(); // @import, @charset
    } else {
      if (bufLine === null && !/\s/.test(c)) bufLine = line;
      buf += c;
    }
    if (c === '\n') line++;
  }
  return blocks;
}

// ---------- length expressions: value -> f(W) in CSS px ----------

function evaluator(value) {
  const src = value.toLowerCase();
  let pos = 0;
  const ws = () => { while (/\s/.test(src[pos] || '')) pos++; };
  const fail = () => { throw new Error(`cannot evaluate ${value}`); };
  function factor() {
    ws();
    if (src[pos] === '(') { pos++; const e = expr(); ws(); if (src[pos++] !== ')') fail(); return e; }
    const fn = /^(clamp|min|max|calc)\(/.exec(src.slice(pos));
    if (fn) {
      pos += fn[0].length;
      const args = [];
      for (;;) {
        args.push(expr());
        ws();
        if (src[pos] === ',') { pos++; continue; }
        if (src[pos] === ')') { pos++; break; }
        fail();
      }
      if (fn[1] === 'calc') return args[0];
      if (fn[1] === 'clamp') return (W) => Math.max(args[0](W), Math.min(args[1](W), args[2](W)));
      if (fn[1] === 'min') return (W) => Math.min(...args.map((a) => a(W)));
      return (W) => Math.max(...args.map((a) => a(W)));
    }
    const num = /^([+-]?(?:\d+\.?\d*|\.\d+))(rem|em|px|[dsl]?v[wihb]|vmin|vmax|%)?/.exec(src.slice(pos));
    if (!num) fail();
    pos += num[0].length;
    const n = parseFloat(num[1]);
    if (num[2] === 'rem' || num[2] === 'em') return () => n * ROOT_PX;
    if (num[2] === 'px') return () => n;
    if (num[2] === '%') return () => (n / 100) * ROOT_PX;
    // Spec 0030 X3: vmin is the shorter side of the 1280 by 900 model (the height), vmax the longer.
    if (num[2] && (/v[hb]$/.test(num[2]) || num[2] === 'vmin')) return (W) => (n * W * VIEW_ASPECT) / 100;
    if (num[2]) return (W) => (n * W) / 100;
    return () => n;
  }
  function binary(next, ops) {
    return () => {
      let left = next();
      for (;;) {
        ws();
        const op = src[pos];
        if (!ops.includes(op)) return left;
        pos++;
        const right = next();
        const l = left;
        left = op === '+' ? (W) => l(W) + right(W)
          : op === '-' ? (W) => l(W) - right(W)
          : op === '*' ? (W) => l(W) * right(W)
          : (W) => l(W) / right(W);
      }
    };
  }
  const term = binary(factor, '*/');
  const expr = binary(term, '+-');
  const f = expr();
  ws();
  if (pos !== src.length) fail();
  return f;
}

// Zoom z on a window w: the CSS viewport is w / z and 1rem stays 16 CSS px,
// so the size in device px is z * f(w / z).
function zoomProfile(f) {
  let min = Infinity;
  let max = -Infinity;
  let worst500 = Infinity;
  for (let w = 320; w <= 2560; w += 10) {
    const base = f(w);
    min = Math.min(min, base);
    max = Math.max(max, base);
    worst500 = Math.min(worst500, (5 * f(w / 5)) / base);
  }
  return { range: max / min, worst500, at1280: (2 * f(640)) / f(1280) };
}

// ---------- rules ----------

const HEADING = /(^|[\s,>+~(.#])h[1-6]\b|heading|title|display|hero|headline/i;
const READING_ELEMENT = /(^|[\s,>+~(])(body|p|li|dd|blockquote|article|main)\b/i;
// Spec 0048 LA2: names are read word by word, so .copyright, .postcode and .docked are not reading text,
// and neither is a control or a mark named after the text it serves (.copy-button, .post-icon).
const READING_WORD = /^(prose|contents?|posts?|blogpost|entry|entries|docs?|document|copy|reading)$/;
const CONTROL_WORD = /^(button|btn|icon|badge|toggle|trigger|tooltip)$/;
const nameWords = (name) => name.replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase().split(/[^a-z\d]+/).filter(Boolean);
// A selector without what :not(), :has() and the :nth- pseudo-classes hold, which is not what is styled, and with
// the spaces, commas and combinators of its attributes as _, so that it can be split at the others (spec 0051 FR12).
function plain(sel) {
  if (!/\[|:(?:not|has|nth-)/i.test(sel)) return sel;
  let out = '';
  let quote = '';
  let attribute = false;
  let depth = 0; // of the brackets left out
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i];
    if (c === '\\') { if (!depth) out += sel.slice(i, i + 2); i++; continue; }
    if (quote) { if (c === quote) quote = ''; }
    else if (c === '"' || c === "'") quote = c;
    else if (c === '[') attribute = true;
    else if (c === ']') attribute = false;
    else if (c === '(' && !attribute && (depth || /:(?:not|has|nth-[a-z-]+)$/i.test(out.slice(-20)))) depth++;
    else if (c === ')' && !attribute && depth) { depth--; continue; }
    if (!depth) out += (quote ? /[\s,>+~[\]()]/ : attribute ? /[\s,>+~]/ : /$^/).test(c) ? '_' : c;
  }
  return out;
}
// The selectors a list stands for, one for each alternative of its :is() and :where(): p:is(.icon, .body) is
// p:is(.icon) and p:is(.body). A list that stands for too many is split at every comma (spec 0051 FR12).
function alternatives(sel) {
  const s = plain(sel);
  const groups = s.match(/:(?:is|where)\(/gi);
  if (!groups || groups.length > 8) return s.split(',');
  let i = 0;
  let many = false;
  const read = (inside) => {
    const all = [];
    let now = [''];
    let depth = 0; // of the other brackets
    while (i < s.length && !many) {
      const group = /^:(?:is|where)\(/i.exec(s.slice(i, i + 7));
      if (group) {
        i += group[0].length;
        const inner = read(true);
        i++;
        many ||= now.length * inner.length > 200;
        if (!many) now = now.flatMap((n) => inner.map((a) => `${n}${group[0]}${a.trim()})`));
        continue;
      }
      const c = s[i];
      if (c === ')' && inside && !depth) break;
      if (c === ',' && !depth) { all.push(...now); now = ['']; i++; continue; }
      if (c === '(') depth++;
      else if (c === ')' && depth) depth--;
      let to = i + (c === '\\' ? 2 : 1);
      while (to < s.length && !/[:(),\\]/.test(s[to])) to++;
      const text = s.slice(i, to);
      now = now.map((n) => n + text);
      i = to;
    }
    return [...all, ...now];
  };
  const all = read(false);
  return many ? s.split(',') : all;
}
const subjectOf = (part) => part.trim().split(/[\s>+~]+/).pop();
// What is styled is the last name of each part: .content .icon is a mark, whatever it sits in (spec 0051 FR12).
// A class, a role or a slot names a mark; another attribute, such as data-icon or aria-label, only mentions one.
// In what plain() returns, [class ~= "icon"] is [class__=_"icon"].
const isControl = (name) => nameWords(name.replace(/\[(?!_*(?:class|id|role|data-slot|data-part|data-component)_*[|^$*]?=)[^\][]*\]/gi, ' ')).some((w) => CONTROL_WORD.test(w));
const isReading = (sel) => alternatives(sel).some((part) => !isControl(subjectOf(part))
  && (READING_ELEMENT.test(part) || part.split(/[\s>+~]+/).some((name) => nameWords(name).some((w) => READING_WORD.test(w)) && !isControl(name))));
// Every part ends in a note marker, whose line height is 0 so that it does not push lines apart.
const isRaised = (sel) => alternatives(sel).every((part) => /^(?::(?:is|where)\()?(?:sup|sub)(?:[.:#[)]|$)/i.test(subjectOf(part)));
// A selector whose subject (the last compound of any of its parts) is a paragraph-level reading element.
const READING_LEAF = /(^|[\s>+~,])(p|li|dd|blockquote)([.:#[][^\s>+~,]*)?\s*(,|$)/i;
const CONTAINER = /prose|article|main|content|container|wrap|page|body|doc|post|entry|column|(^|[\s,>+~(])p\b/i;
// Spec 0048 LA1: whether a custom property holds a text size, by the words of its name. A word for a box
// settles it, and a word that fits boxes as well as text counts unless the property is used for boxes only.
// A property left out here is still checked wherever a font size is set from it.
const TYPE_WORD = /^(fonts?|text|fs|fz|heading|headline|title|type|typography|h[1-6])$/;
const EITHER_WORD = /^(sizes?|steps?|scale|display|hero)$/;
const BOX_WORD = /^(width|height|w|h|gap|space|spacing|margin|padding|inset|offset|gutter|columns?|radius|images?|img|icons?|avatar|logo|container|grid|viewport|context|section|block|inline|breakpoint|screen|top|right|bottom|left|measure|border|shadow|indent|leading|tracking|weight|family|color|colour)$/;
function isSizeToken(name, uses) {
  const words = nameWords(name).flatMap((w) => (/^(fontsize|textsize)$/.test(w) ? ['font', 'size'] : w));
  if (words.some((w) => BOX_WORD.test(w))) return false;
  return words.some((w) => TYPE_WORD.test(w)) || (words.some((w) => EITHER_WORD.test(w)) && (uses?.text.has(name) || !uses?.other.has(name)));
}
const PHYSICAL = /^(margin|padding|border)-(left|right)(-|$)|^(left|right)$|^border-(top|bottom)-(left|right)-radius$/;

// A font size that uses vw/vi, evaluated at zoom: [rule, severity, measured, fix] or null.
function fluid(v, label, skip) {
  if (!/\d([dsl]?v[wihb]|vmin|vmax)\b/.test(v) || /var\(/.test(v)) return null;
  let f = null;
  try { f = evaluator(v); } catch {
    // Spec 0030 X2: say what was not evaluated instead of passing it in silence.
    const unit = /\d(r?lh|r?cap|ch|r?ex|r?ic|cq[wihb]|cqmin|cqmax)\b/.exec(v);
    if (skip && !(unit && /^cq/.test(unit[1]))) skip(unit ? `a fluid size with ${unit[1]}, which the linter cannot evaluate under zoom` : 'a fluid size the linter cannot evaluate under zoom');
    return null;
  }
  const z = zoomProfile(f);
  if (z.worst500 < 2) {
    return ['MT-ZOOM-VW', 'HIGH', `${label} never reaches 2× zoom, even at 500% (${z.worst500.toFixed(2)}×)`, 'clamp(min-rem, rem + vi, max-rem) with a range near 1.4×'];
  }
  // A size that already grows 1.6x at 200% and reaches 2x at 500% passes the bar type-scale.js --fit
  // uses; its range is then the design's choice.
  if (z.range > 1.4 && !(z.at1280 >= 1.6 && z.worst500 >= 2)) {
    return ['MT-ZOOM-RANGE', z.range > 2.5 ? 'MEDIUM' : 'LOW', `${label}: range ${z.range.toFixed(2)}×, ${z.at1280.toFixed(2)}× at 200% zoom on 1280px`, 'narrow the range to about 1.4×; if the request fixed both sizes, keep them and run type-scale.js --fit MIN:MAX for an early max or two slopes'];
  }
  return null;
}

// ---------- custom properties (spec 0034 CJ5) ----------

const INTERP = 'var(--mt-interp)'; // stands in for ${...} in a styled template
const TOKEN_CHECKED = /^(font-size|line-height|letter-spacing)$/;

// The declarations of a source, roughly: the text between one of ; { } and the next, with what ended it.
function segments(source) {
  const text = stripLineComments(source, { slashSlash: false });
  const out = [];
  let from = 0;
  for (const m of text.matchAll(/[;{}]/g)) {
    out.push([text.slice(from, m.index), m[0]]);
    from = m.index + 1;
  }
  return out;
}

// Every value each custom property is given in a source, by name, and what each is used for.
function collectVars(source, vars, uses) {
  const users = (text) => [...text.matchAll(/var\(\s*(--[a-zA-Z_][\w-]*)/g)].map((m) => m[1]);
  for (const [text, end] of segments(source)) {
    const m = end === '{' ? null : /(?<![\w-])(--[a-zA-Z_][\w-]*)\s*:/.exec(text);
    const value = m ? text.slice(m.index + m[0].length).trim().replace(/!important$/i, '').trim() : '';
    if (value) {
      if (!vars.has(m[1])) vars.set(m[1], new Set());
      vars.get(m[1]).add(value.toLowerCase());
    }
    if (!text.includes('var(')) continue;
    if (m) for (const u of users(text)) uses.links.push([m[1], u]);
    else for (const u of users(text)) uses[/(?<![\w-])font(-size)?\s*:/.test(text) ? 'text' : 'other'].add(u);
  }
  for (const m of source.matchAll(/(?<![\w$])fontSize['"]?\s*:\s*[^,;{}\n]{0,200}?var\(\s*(--[\w-]+)|(?<![\w-])text-(?:\[[^\]\s]{0,200}?var\(|\((?:length:)?)(--[\w-]+)/g)) uses.text.add(m[1] ?? m[2]);
}

// A property used in the value of a text size is one too, however long the chain.
function settleUses(uses) {
  for (let grew = true; grew;) {
    grew = false;
    for (const [holder, used] of uses.links) {
      for (const kind of ['text', 'other']) if (uses[kind].has(holder) && !uses[kind].has(used)) { uses[kind].add(used); grew = true; }
    }
  }
  return uses;
}

// Spec 0048 LA3: the size and line height a font shorthand sets, or null when it sets none that can be read.
function fontShorthand(value) {
  for (let i = 0; i < value.length;) {
    if (/\s/.test(value[i])) { i++; continue; }
    if (/["',]/.test(value[i])) return null; // a family came first
    const fn = /^(?:clamp|min|max|calc)\(/.exec(value.slice(i, i + 6));
    let end = fn ? closing(value, i + fn[0].length - 1) + 1 : i;
    if (fn && !end) return null;
    if (!fn) while (end < value.length && !/[\s/,]/.test(value[end])) end++;
    const token = value.slice(i, end);
    if (fn || (/^[\d.]+(?:[a-z]+|%)$/.test(token) && !/(?:deg|grad|rad|turn)$/.test(token))) { // oblique 10deg is no size
      const rest = value.slice(end);
      const lh = /^\s*\/\s*([^\s/]+)\s/.exec(rest);
      return { size: token, lineHeight: lh && !lh[1].includes('(') ? lh[1] : null };
    }
    i = Math.max(end, i + 1);
  }
  return null;
}

// value with each var() replaced by the one value its property has, or by its fallback when the
// property is defined nowhere: { value, names: [[name, value]] }, or null when one cannot be resolved.
function resolveVars(value, vars, depth = 0) {
  if (depth > 6 || !vars) return null;
  // Spec 0051 FR5: each value is worked out once, and one that grows past any real declaration is left unresolved.
  const memo = (vars.memo ||= new Map());
  const key = `${depth} ${value}`;
  if (memo.has(key)) return memo.get(key);
  memo.set(key, null);
  const names = [];
  let out = '';
  let i = 0;
  for (;;) {
    const at = value.indexOf('var(', i);
    if (at < 0) break;
    const end = closing(value, at + 3);
    if (end < 0) return null;
    const inner = value.slice(at + 4, end);
    const comma = inner.indexOf(',');
    const name = (comma < 0 ? inner : inner.slice(0, comma)).trim();
    const defs = vars.get(name);
    let got = null;
    if (defs && defs.size === 1) got = [...defs][0];
    else if (!defs && comma >= 0) got = inner.slice(comma + 1).trim();
    if (got === null) return null;
    if (/var\(/.test(got)) {
      const deeper = resolveVars(got, vars, depth + 1);
      if (!deeper) return null;
      got = deeper.value;
    }
    if (defs) names.push([name, got]);
    out += value.slice(i, at) + got;
    if (out.length > 10000) return null;
    i = end + 1;
  }
  const resolved = { value: out + value.slice(i), names };
  memo.set(key, resolved);
  return resolved;
}

// Lexicon and Rubicon are text faces: "icon" counts as a word of its own, as Icon inside a name, or as "icons".
const ICON_FONT = { test: (name) => /icons\b|(?<![a-z])icon(?![a-z])|\b(?:octicon|codicon|iconfont)\b|icomoon|awesome|glyph|fontello|material symbols|\bfeather\b/i.test(name) || /[a-z]Icon(?![a-z])/.test(name) };

function lintCss(blocks, file, opts, out) {
  const decls = blocks.flatMap((b) => b.decls);
  const smallCapsSynthOff = decls.some((d) =>
    (d.prop === 'font-synthesis' && !/small-caps/.test(d.value)) ||
    (d.prop === 'font-synthesis-small-caps' && /none/.test(d.value)));
  // Selectors that get letter-spacing in any rule of this file, so tracking split across rules counts.
  const tracked = new Set(blocks.filter((b) => b.decls.some((x) => x.prop === 'letter-spacing')).map((b) => b.prelude.trim()));
  const add = (rule, severity, d, measured, fix) =>
    out.push({ rule, severity, file, line: d.line, endLine: d.endLine, measured, fix });

  for (const b of blocks) {
    const sel = b.prelude;
    // font-display decides when a downloaded face may be used; a face with only local() sources downloads nothing.
    const localOnly = b.decls.some((d) => d.prop === 'src' && !/url\(/i.test(d.value) && /local\(/i.test(d.value));
    const display = b.decls.find((d) => d.prop === 'font-display');
    // Spec 0048 LA4: until an icon font arrives its fallback is a stray letter or an empty box, so hiding it is right.
    const family = b.decls.find((d) => d.prop === 'font-family');
    const icons = Boolean(family) && ICON_FONT.test(family.value);
    if (/^@font-face/i.test(sel) && !localOnly && !icons && !display) {
      add('MT-FONT-DISPLAY', 'LOW', b, '@font-face without font-display', 'font-display: swap (or optional)');
    } else if (/^@font-face/i.test(sel) && !localOnly && !icons && /^(block|auto)$/i.test(display.value.trim())) {
      add('MT-FONT-DISPLAY', 'LOW', display, `font-display: ${display.value.trim()} hides the text for up to 3 seconds while the font loads`, 'font-display: swap (or optional)');
    }
    const isRoot = /^(html|:root)$/i.test(sel);
    const hyphenated = b.decls.some((d) => /^(-webkit-)?hyphens$/.test(d.prop) && /auto/.test(d.value));
    // The same value on both physical sides reads the same in either direction.
    const symmetric = new Set();
    const sides = new Map();
    for (const d of b.decls) if (!sides.has(d.prop)) sides.set(d.prop, d);
    for (const d of b.decls) {
      const m = /^(.*?)(left|right)(.*)$/.exec(d.prop);
      if (!m || !PHYSICAL.test(d.prop)) continue;
      const twin = sides.get(`${m[1]}${m[2] === 'left' ? 'right' : 'left'}${m[3]}`);
      if (twin && twin.value.trim().toLowerCase() === d.value.trim().toLowerCase()) symmetric.add(d);
    }
    const decls = b.decls.flatMap((d) => {
      if (d.prop !== 'font' || d.value.includes(INTERP)) return d;
      let value = d.value.toLowerCase();
      let names = [];
      if (/var\(/.test(value)) {
        const got = resolveVars(value, opts.vars);
        if (!got) { if (opts.skipped) opts.unresolved = (opts.unresolved || 0) + 1; return d; }
        ({ value, names } = got);
      }
      const set = fontShorthand(value);
      if (!set) return d;
      const part = (prop, v) => ({ ...d, prop, value: v, font: { value: d.value, names } });
      return [d, part('font-size', set.size), ...(set.lineHeight ? [part('line-height', set.lineHeight)] : [])];
    });
    for (const d of decls) {
      let v = d.value.toLowerCase();
      let rule = d.font ? `${sel} { font: ${d.font.value} }` : `${sel} { ${d.prop}: ${d.value} }`;
      // Spec 0034 CJ5: a value behind a token is checked with the token's value.
      let via = null;
      if (d.font?.names.length) {
        via = { value: v, names: d.font.names.filter(([, val]) => /\d/.test(val)) };
        rule += ` (${d.font.names.map(([n, val]) => `${n}: ${val}`).join(', ')})`;
      } else if (!d.prop.startsWith('--') && /var\(/.test(v) && !v.includes(INTERP)) {
        via = resolveVars(v, opts.vars);
        if (via) {
          v = via.value;
          if (via.names.length) rule += ` (${via.names.map(([n, val]) => `${n}: ${val}`).join(', ')})`;
        } else if (TOKEN_CHECKED.test(d.prop) && opts.skipped) opts.unresolved = (opts.unresolved || 0) + 1;
      }
      // A fluid size token is reported at its definition, not again where it is used.
      // Spec 0051 FR6: unless the declaration adds a viewport length of its own.
      const reported = via && via.names.length && via.names.every(([n]) => isSizeToken(n, opts.uses))
        && !/\d([dsl]?v[wihb]|vmin|vmax)\b/i.test(withoutVars(d.font ? d.font.value : d.value, via.names));

      const sizeish = d.prop === 'font-size' || (d.prop.startsWith('--') && isSizeToken(d.prop, opts.uses));
      const fluidHit = sizeish && !reported && fluid(v, rule, (why) => opts.skipped?.push(`${path.basename(file)}:${d.line} (${d.prop}: ${d.value}): ${why}; measure with page-audit.js`));
      if (sizeish && /\d(cq[wihb]|cqmin|cqmax)\b/.test(v)) opts.skipped?.push(`container units in ${path.basename(file)}:${d.line} (${d.prop}: ${d.value}) need the container's size; measure with page-audit.js`);
      if (fluidHit) add(fluidHit[0], fluidHit[1], d, fluidHit[2], fluidHit[3]);
      if (d.prop === 'font-size' && isRoot) {
        if (/^[\d.]+px$/.test(v)) add('MT-ROOT-PX', 'MEDIUM', d, `${rule} overrides the reader's default size`, 'font-size: 100% (or leave it unset)');
        else if (/^[\d.]+%$/.test(v) && parseFloat(v) < 100) add('MT-ROOT-PX', 'LOW', d, `${rule} makes 1rem ${(parseFloat(v) * 0.16).toFixed(1)}px`, 'font-size: 100% with rem tokens');
      }
      if (d.prop === 'font-size' && !isRoot && /^[\d.]+px$/.test(v) && isReading(sel) && !HEADING.test(sel)) {
        const whole = via && !d.font && via.names.length === 1 && /^var\(\s*--[\w-]+\s*\)$/.test(d.value.trim());
        add('MT-FONT-PX', 'MEDIUM', d, rule, `${whole ? via.names[0][0] : 'font-size'}: ${+(parseFloat(v) / 16).toFixed(4)}rem`);
      }
      if (d.prop === 'line-height' && !HEADING.test(sel) && !/var\(/.test(v)) {
        if (/\d(px|em|rem|%)$/.test(v)) {
          add('MT-LH-LENGTH', 'MEDIUM', d, `${rule} is inherited as a fixed length`, 'a unitless value, for example 1.5');
        } else if (/^[\d.]+$/.test(v) && parseFloat(v) < 1.3 && ((isReading(sel) && !isRaised(sel)) || isRoot)) {
          add('MT-LH-TIGHT', 'MEDIUM', d, `${rule} on reading text`, 'about 1.4 to 1.6 for body text');
        }
      }
      if (d.prop === 'text-align' && v === 'justify' && !hyphenated) {
        add('MT-JUSTIFY', 'MEDIUM', d, `${rule} without hyphens: auto`, 'text-align: start, or hyphens: auto with limits on a wide measure');
      }
      if (d.prop === 'width' && /^\d+px$/.test(v) && parseInt(v, 10) >= 480 && CONTAINER.test(sel)) {
        add('MT-WIDTH-PX', 'MEDIUM', d, `${rule} cannot shrink at 320 CSS px`, 'max-inline-size in em, counted with measure-line.js');
      }
      if (/^(max-)?(width|inline-size)$/.test(d.prop) && /^[\d.]+ch$/.test(v) && parseFloat(v) >= 30) {
        const family = b.decls.find((x) => x.prop === 'font-family');
        const est = family && estimate({ family: family.value, width: v });
        const guess = est && est.known ? `; ${describe(est)} (estimate)` : '';
        add('MT-MEASURE-CH', 'LOW', d, `${rule}: 1ch is the width of the zero, not the average letter${guess}`, 'count it: node scripts/measure-line.js page.html "selector"');
      }
      if (/^font-variant(-caps)?$/.test(d.prop) && /small-caps|petite-caps|unicase/.test(v) && !smallCapsSynthOff) {
        add('MT-SMALLCAPS-SYNTH', 'MEDIUM', d, `${rule} with small-caps synthesis allowed`, 'font-synthesis-small-caps: none, after checking smcp/c2sc with font-features.py');
      }
      if (d.prop === 'font-feature-settings' && /["'](tnum|onum|lnum|pnum|smcp|c2sc|zero|frac|sups|subs|ordn)["']/.test(v)) {
        add('MT-FFS', 'LOW', d, rule, 'font-variant-numeric or font-variant-caps, which combine instead of replacing each other');
      }
      if ((d.prop === 'font-kerning' && v === 'none') || (d.prop === 'font-feature-settings' && /["']kern["']\s+(0|off)\b/.test(v))) {
        add('MT-KERN-OFF', 'LOW', d, `${rule} switches the font's kerning off`, 'font-kerning: normal (auto already kerns at every size in Chromium and WebKit)');
      }
      if (d.prop === 'text-transform' && v === 'uppercase' && READING_LEAF.test(sel)) {
        add('MT-CAPS-TEXT', 'MEDIUM', d, `${rule} sets running text in capitals`, 'lower case: capitals are for labels of a few words, not sentences');
      } else if (d.prop === 'text-transform' && v === 'uppercase' && !b.decls.some((x) => x.prop === 'letter-spacing') && !tracked.has(sel.trim())) {
        add('MT-CAPS-TRACKING', 'LOW', d, `${rule} without letter-spacing`, 'letter-spacing: 0.06em (5 to 10% of the size, Bringhurst §2.1.6)');
      }
      if (d.prop === 'letter-spacing' && /^-?[\d.]+px$/.test(v) && parseFloat(v) !== 0) {
        add('MT-LS-PX', 'LOW', d, rule, 'the same value in em');
      }
      // left/right: 50% pulled back by translate(-50%) centres the box, which
      // reads the same in either direction.
      const centred = /^(left|right)$/.test(d.prop) && v === '50%' && b.decls.some((t) =>
        (t.prop === 'transform' && /translate(x)?\(\s*-50%/i.test(t.value)) || (t.prop === 'translate' && /^-50%/.test(t.value)));
      if (!centred && !symmetric.has(d) && (PHYSICAL.test(d.prop) || (/^(text-align|float)$/.test(d.prop) && /^(left|right)$/.test(v)))) {
        add('MT-PHYSICAL', opts.rtl ? 'HIGH' : 'LOW', d, rule, 'the logical property (margin-inline-start, text-align: start, float: inline-start...)');
      }
      if (/^(widows|orphans)$/.test(d.prop) && v === '1') {
        add('MT-WIDOWS', 'LOW', d, `${d.prop}: 1 leaves a single line stranded (2 is the initial value)`, `${d.prop}: 2 or more`);
      }
    }
  }
}

// ---------- HTML ----------

const SIGNS = {
  lsquo: '‘', '#8216': '‘', '#x2018': '‘', rsquo: '’', '#8217': '’', '#x2019': '’',
  ordm: 'º', '#186': 'º', '#xba': 'º', '#730': '˚', '#x2da': '˚', nbsp: '\u00A0', '#160': '\u00A0', '#xa0': '\u00A0',
};

// Spec 0049 SL1: a search for the end of a tag, a comment or an element runs once to the end of the file
// when there is none, not once from every opening.
const blank = (s) => s.replace(/[^\n]/g, ' ');
const upTo = (source, mark) => source.slice(0, source.lastIndexOf(mark) + mark.length);

function pairs(source, opening, closer) {
  const lower = source.replace(/[A-Z]+/g, (s) => s.toLowerCase()); // a Turkish İ grows in toLowerCase, which would shift every place after it
  const found = [];
  const missing = new Set();
  opening.lastIndex = 0;
  for (let m; (m = opening.exec(source));) {
    const end = closer(m);
    if (!end) continue;
    if (missing.has(end)) continue;
    const at = lower.indexOf(end, m.index + m[0].length);
    if (at < 0) { missing.add(end); continue; }
    found.push({ open: m, from: m.index, inner: m.index + m[0].length, close: at, to: at + end.length });
    opening.lastIndex = at + end.length;
  }
  return found;
}

function blankPairs(source, found) {
  let out = '';
  let from = 0;
  for (const p of found) { out += source.slice(from, p.from) + blank(source.slice(p.from, p.to)); from = p.to; }
  return out + source.slice(from);
}
// An attribute value is passed over, because a "<!--" in one opens no comment.
const VALUE = '=\\s{0,9}(?:"(?:[^"<]|<(?!/?(?:script|style)))*"|\'(?:[^\'<]|<(?!/?(?:script|style)))*\')';
const opens = (tags) => new RegExp(`${VALUE}|<!--|${tags}`, 'gi');
const closerOf = (m) => (m[0][0] === '=' ? null : m[1] ? `</${m[1].toLowerCase()}>` : '-->');
// What opens first wins: a comment that names a tag opens no element, and a script that holds "<!--" no comment.
const blankCode = (source) => blankPairs(source, pairs(source, opens('<(script|style|code|pre|kbd|samp|tt|textarea)\\b'), closerOf));
// Spec 0051 FR3: the tags a browser sees, without those in comments and scripts.
const shownTags = (source) => [...upTo(blankPairs(source, pairs(source, opens('<(script|style)\\b'), closerOf)
  .map((p) => (p.open[1] ? { ...p, from: source.indexOf('>', p.inner) + 1 } : p))), '>').matchAll(/<([a-z][\w-]*)(?![\w-])[^>]*>/gi)];
const attribute = (tag, name) => { const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag); return m && (m[1] ?? m[2] ?? m[3]); };
const linkedSheets = (source) => shownTags(source).filter((m) => m[1].toLowerCase() === 'link' && /\bstylesheet\b/i.test(attribute(m[0], 'rel') || ''))
  .map((m) => attribute(m[0], 'href')).filter(Boolean);
// A value a template fills in later ({{ lang }}, <?= $lang ?>, ${lang}).
const TEMPLATED = /\{\{|\{%|<[%?]|\$\{|^\{/;

// The <style> elements of a page or component: their attributes, CSS and where the CSS starts.
const styleBlocks = (source) => pairs(upTo(source, '>'), opens('<script\\b|<style\\b([^>]*)>'), (m) => (m[0][0] === '=' ? null : m[0] === '<!--' ? '-->' : m[1] === undefined ? '</script>' : '</style>'))
  .filter((p) => p.open[1] !== undefined).map((p) => ({ attrs: p.open[1], css: source.slice(p.inner, p.close), at: p.inner }));

function lintHtml(source, file, opts, out) {
  const lineAt = lineIndex(source);
  for (const b of styleBlocks(source)) lintCss(parseCss(b.css, lineAt(b.at) - 1), file, opts, out);
  const tags = shownTags(source);
  const named = (name) => tags.filter((m) => m[1].toLowerCase() === name);
  // Spec 0025 R15: the linter reads what is in the file; the stylesheets it links are named, not followed.
  const links = linkedSheets(source);
  if (links.length) opts.skipped.push(`stylesheets linked from ${path.basename(file)} (${links.join(', ')}): lint them directly, or run page-audit.js --lite, which follows local ones`);
  // Spec 0046 AX1: the attributes come in any order, quoted or not; the last viewport meta is in force.
  const meta = named('meta').filter((m) => /\sname\s*=\s*["']?viewport\b/i.test(m[0])).pop();
  if (meta) {
    const c = /\scontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(meta[0]);
    const content = (c && (c[1] ?? c[2] ?? c[3])) || '';
    if (blocksZoom(content)) out.push({ rule: 'MT-VIEWPORT-ZOOM', severity: 'HIGH', file, line: lineAt(meta.index), measured: `viewport ${content}`, fix: 'width=device-width, initial-scale=1' });
  }
  // Spec 0022 L1, L2: a document needs a lang, and a lang must be a language tag. lang on script,
  // style and template names a source language (ts, scss, pug), not a human one.
  const [htmlTag] = named('html');
  if (htmlTag && !/\slang\s*=\s*["']?[^"'\s>]/i.test(htmlTag[0])) {
    out.push({ rule: 'MT-LANG', severity: 'HIGH', file, line: lineAt(htmlTag.index), measured: '<html> has no lang: no hyphenation dictionary, quotes, locl forms or screen-reader voice', fix: '<html lang="en"> (the language of the page), and lang on every passage in another language' });
  }
  for (const m of tags) {
    const lang = /\slang\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[0]);
    if (!lang) continue;
    const value = (lang[1] ?? lang[2] ?? lang[3]).trim();
    // An empty lang means "unknown language", valid on any element but <html>, which L1 reports.
    if (/^(script|style|template)$/i.test(m[1]) || !value || isLanguageTag(value)) continue;
    if (TEMPLATED.test(value)) { opts.skipped?.push(`lang in ${path.basename(file)}: a template fills it in (${value}); check the finished page`); continue; }
    out.push({ rule: 'MT-LANG', severity: /^html$/i.test(m[1]) ? 'HIGH' : 'MEDIUM', file, line: lineAt(m.index), measured: `lang="${value}" on <${m[1].toLowerCase()}> is not a language tag`, fix: languageTagFix(value) });
  }
  const words = blankCode(source);
  const closed = upTo(words, '>');
  const text = (closed
    // Spec 0041 I3: a block's tag leaves a paragraph separator, so each block is read on its own.
    .replace(/<[^>]*>/g, (tag) => (BLOCK_TAG.test(tag) ? BLOCK_END + blank(tag.slice(1)) : blank(tag))) + words.slice(closed.length))
    // Spec 0030 X4: character references for straight quotes are straight quotes to the reader.
    .replace(/&(quot|#34|#x22|apos|#39|#x27);/gi, (m, n) => (/quot|34|22/i.test(n) ? '"' : "'"))
    // Spec 0044: so are the signs its two checks read.
    .replace(/&(lsquo|#8216|#x2018|rsquo|#8217|#x2019|ordm|#186|#xba|#730|#x2da|nbsp|#160|#xa0);/gi, (m, n) => SIGNS[n.toLowerCase()]);
  const textLineAt = lineIndex(text);
  for (const f of textFindings(text)) out.push({ rule: f.rule, severity: 'LOW', file, line: textLineAt(f.index), measured: f.measured, fix: f.fix });
}

// Spec 0046 AX1: does a viewport meta keep the reader from zooming to 200% (WCAG 1.4.4)?
function blocksZoom(content) {
  const max = /maximum-scale\s*=\s*([\d.]+)/i.exec(content);
  return /user-scalable\s*=\s*(no|0)/i.test(content) || Boolean(max && parseFloat(max[1]) < 2);
}

// A BCP 47 tag the platform can canonicalize, whose language subtag is a real code (two or three
// letters; the five-to-eight-letter form is reserved and unused, so "english" is a word, not a tag).
function isLanguageTag(value) {
  try {
    const [tag] = Intl.getCanonicalLocales(value);
    return /^[a-z]{2,3}$/.test(new Intl.Locale(tag).language);
  } catch {
    return false;
  }
}
const languageTagFix = (value) => (/^[a-z]{2,3}_[a-z]{2}$/i.test(value)
  ? `lang="${value.replace('_', '-')}" (a hyphen, not an underscore)`
  : 'a BCP 47 tag such as en, fi or sv-FI');

const BLOCK_END = '\u2029';
const BLOCK_TAG = /^<\/?(?:address|article|aside|blockquote|body|button|caption|dd|details|dialog|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|legend|li|main|nav|ol|option|p|section|select|summary|table|tbody|td|tfoot|th|thead|title|tr|ul)\b/i;

// Plain-text punctuation, shared by the HTML lint and the rendered pass in page-audit.js (spec 0022
// P1, P2). Primes go first and are masked, so the double prime of 5'11" cannot open a quote pair.
const PRIMES = 'straight quotes for primes';
const PRIMES_FIX = 'prime ′ (U+2032) for feet and minutes, double prime ″ (U+2033) for inches and seconds';
// Spec 0041: a number closed up to a straight double quote. inchMarks says which of them are inches.
const INCHES = /(?<![\p{L}\d.,/$€£¥])(?:(?:\d+[\s-])?\d+\/\d+|\d+(?:[.,]\d+)?\s?[¼½¾⅐-⅞]?|[¼½¾⅐-⅞])(?<!\s)"/gu;
const BACKWARDS = /(?<![\p{L}\d‘’])‘(?:\d\ds?(?![\p{L}\d])|(?:tis|twas|til|em)(?![\p{L}\d])|(?<=\brock[^\S\u2029]+‘)n’(?=[^\S\u2029]+roll\b))/giu;
// The mark opens a real quotation when one closes after it in the same block. A plural possessive
// (artists’) looks the same as a closing quote, so it counts as one: a missed slip, not a false one.
const quotationAt = (text, m) => !m[0].endsWith('’') && /’(?![\p{L}\d])/u.test(text.slice(m.index + m[0].length).split(BLOCK_END)[0]);
const ENDS_QUOTE = /^"[ \t]*(?:[.,;:!?)\]](?!\S{0,200}")|\u2029|$)/;
// Spec 0048 LA6: one hyphen with a space on each side, between words of a sentence. A list bullet has no
// word before it on its line, a title (Name - Site) goes on with a capital or ends without a full stop, and
// a subtraction has single letters, figures or one word on a side.
const SPACED_HYPHEN = /(?<=[\p{L}\d.,;:!?)\]"'’”])[ \u00A0]-(?:[ \u00A0]|\r?\n)[ \t]*(?=["'‘“(]?\p{Ll})/gu;
function dashAt(text, m) {
  const end = m.index + m[0].length;
  const before = text.slice(Math.max(0, m.index - 200), m.index).split(BLOCK_END).pop();
  const after = text.slice(end, end + 400).split(BLOCK_END)[0];
  const stop = /[.!?…](?=["'’”)\]]*(?:\s|$))/.exec(after);
  const words = (s) => (s.match(/\p{L}[\p{L}'’-]+/gu) || []).length;
  return Boolean(stop) && !/[=<>{}$|\\]/.test(before.slice(-40) + after.slice(0, 40))
    && words(before.split(/[.!?]\s/).pop()) >= 2 && words(after.slice(0, stop.index)) >= 2;
}
const TEXT_CHECKS = [
  ['MT-PUNCT', /\b\d+'\s?\d+(?:\.\d+)?"|(?<!\d)\d+°\s?\d+'(?:\s?\d+(?:\.\d+)?")?|(?<![\d'])\b\d+'(?=[\s,.;:)]|$)/g, PRIMES, PRIMES_FIX],
  ['MT-PUNCT', INCHES, PRIMES, PRIMES_FIX],
  ['MT-MINUS', /(^|[\s( ])-\d/g, 'hyphen-minus before a number', 'U+2212 minus (&minus;)'],
  // Spec 0048 LA5: a decimal is one number, and figures after a hyphen or an underscore are part of a name.
  ['MT-RANGE', /(?<![-\w.])\d{1,4}(?:[.,]\d+)*-\d{1,4}(?:[.,]\d+)*(?![-\w])/g, 'hyphen in a number range', 'en dash, U+2013 (&ndash;)'],
  // A pair of straight double quotes, or a straight single quote inside a word (it's), after one
  // (readers', a closing quote) or before one (an opening quote).
  ['MT-QUOTES', /"[^"\n\u2029]{1,200}"|\p{L}'(?=\p{L})|\p{L}'(?=[\s.,;:!?)\]]|$)|(?<=^|[\s(\[])'(?=\p{L})/gu, 'straight quotes', 'typographic quotes and apostrophes for the language'],
  // Spec 0044 NP1: an opening quote where letters or figures are left out, as smart quotes set it.
  ['MT-QUOTES', BACKWARDS, 'opening quote for an apostrophe', 'apostrophe ’ (U+2019), the closing single quote'],
  // Two hyphens between words, spaced or closed up; a flag (--verbose) starts a word instead.
  ['MT-PUNCT', /(?<=\s)--(?=\s)|(?<=\p{L})--(?=\p{L})/gu, 'two hyphens for a dash', 'em dash — (U+2014) closed up, or a spaced en dash – (U+2013)'],
  ['MT-PUNCT', SPACED_HYPHEN, 'a spaced hyphen for a dash', 'spaced en dash – (U+2013), or an em dash — (U+2014) closed up'],
  ['MT-PUNCT', /(?<!\.)\.\.\.(?!\.)/g, 'three full stops for an ellipsis', 'ellipsis … (U+2026)'],
  // x between two numbers; 0x1F is a hex number, not a product.
  ['MT-PUNCT', /(?<![\w.,])\d+(?:[.,]\d+)?\s?[xX]\s?\d+(?:[.,]\d+)?(?![\w.])/g, 'x for a multiplication sign', 'multiplication sign × (U+00D7)'],
  // Spec 0032 N1: typewriter stand-ins for the symbols. (c) only before a year or a name, so a list
  // label, "(c) the third item", is not one.
  ['MT-PUNCT', /\([cC]\)(?=\s?(?:\d{4}|\p{Lu}))/gu, '(c) for the copyright sign', 'copyright sign © (U+00A9), with a no-break space before the year'],
  ['MT-PUNCT', /(?<=\p{L})\s?\((?:tm|TM)\)/gu, '(TM) for the trade mark sign', 'trade mark sign ™ (U+2122), closed up'],
  ['MT-PUNCT', /(?<=\p{L})\((?:r|R)\)/gu, '(R) for the registered sign', 'registered sign ® (U+00AE), closed up'],
  // Spec 0044 NP2: º closed up to a short number may be a floor and a door (3ºC), so only a space before
  // it, a decimal or three figures make it a temperature. The ring ˚ is never an ordinal.
  ['MT-PUNCT', /(?<![\p{L}\d.,])(?:\d+(?:[.,]\d+)?[^\S\u2029]*˚|\d+(?:[.,]\d+)?[^\S\u2029]+º|(?:\d+[.,]\d+|\d{3,})º)[^\S\u2029]*[CF](?![\p{L}\d])/gu, 'an ordinal sign for the degree sign', 'degree sign ° (U+00B0), after a no-break space: 225 °C'],
  // Spec 0032 N2: a section or paragraph mark and its number stay on one line.
  ['MT-PUNCT', /[¶§]{1,2} (?=\d)/g, 'a breaking space after ¶ or §', 'a no-break space (U+00A0, &nbsp;) after ¶ and §'],
];

// Spec 0041 I1, I2: a double quote after a number is an inch mark or the end of a quotation. The marks
// of a block are read in order: with no quotation open it is an inch mark; with one open it closes the
// quotation, unless a later mark does. Straight and curly marks nest, so each pair is tracked on its
// own: the ” of an outer quotation says nothing about a straight one inside it. Returns the index of
// each inch match.
function inchMarks(text) {
  const numbers = new Map([...text.matchAll(INCHES)].map((m) => [m.index + m[0].length - 1, m.index]));
  const inches = new Set();
  if (!numbers.size) return inches;
  const marks = [...text.matchAll(/["“”„«»\u2029]/g)].map(({ 0: mark, index }) => {
    if (mark === BLOCK_END) return { index, kind: 'end' };
    if (numbers.has(index)) return { index, kind: 'number' };
    const before = text[index - 1] ?? ' ';
    const spaced = /\s/.test(text[index + 1] ?? ' ');
    // “ opens in English and closes in German, ” also opens in Finnish and Swedish: the side the text is
    // on decides, and the English direction only when both sides are alike.
    if (mark !== '"') {
      const opens = /[\s(\[]/.test(before) === spaced ? /[“„«]/.test(mark) : !spaced;
      return { index, kind: opens ? 'curly-open' : 'curly-close' };
    }
    // Nothing left in the block to quote, or punctuation that follows a quotation. An inline tag may
    // have left space in front of the mark.
    if (ENDS_QUOTE.test(text.slice(index))) return { index, kind: 'close' };
    if (/[,:]/.test(before)) return { index, kind: spaced ? 'close' : 'open' };
    if (!/[\s(\[{=<>/\-\u2013\u2014]/.test(before)) return { index, kind: 'close' };
    // Space on both sides is where an inline tag stood, and says nothing about the direction.
    return { index, kind: spaced ? 'either' : 'open' };
  });
  let straight = false;
  let curly = false;
  marks.forEach(({ index, kind }, i) => {
    if (kind === 'end') straight = curly = false;
    else if (kind === 'number') {
      const closer = straight ? /^close$/ : /close$/;
      const passed = straight ? /^(number|curly-)/ : /^number$/;
      const later = straight || curly ? marks.slice(i + 1).find((m) => !passed.test(m.kind)) : null;
      if (!(straight || curly) || (later && closer.test(later.kind))) inches.add(numbers.get(index));
      else if (straight) straight = false;
      else curly = false;
    } else if (kind === 'curly-open') curly = true;
    else if (kind === 'curly-close') { if (curly) curly = false; else straight = false; }
    else if (kind === 'close') { if (straight) straight = false; else curly = false; }
    else straight = kind === 'open' || !straight;
  });
  return inches;
}

function textFindings(source) {
  let text = source;
  const found = [];
  const words = new Set();
  for (const [rule, re, what, fix] of TEXT_CHECKS) {
    const inches = re === INCHES ? inchMarks(text) : null;
    for (const m of text.matchAll(re)) {
      if (inches && !inches.has(m.index)) continue;
      if (re === BACKWARDS && quotationAt(text, m)) continue;
      if (rule === 'MT-RANGE' && /\d{4}-\d{2}-\d{2}/.test(text.slice(Math.max(0, m.index - 5), m.index + 12))) continue;
      // A leading zero (040-123) is a phone or code fragment, and a numbered standard (ISO 8601-1) is a name.
      if (rule === 'MT-RANGE' && (/^0\d|-0\d|^\d+\.\d+-(?:19|20)\d\d$/.test(m[0]) || /\b(?:[A-Z]{2,5}|iso|iec|ieee)\s?$/.test(text.slice(Math.max(0, m.index - 8), m.index)))) continue;
      if (rule === 'MT-RANGE' && /^\d{3}-\d{4}$/.test(m[0]) && /\b(?:call|dial|ring|tel|telephone|phone|fax)\b[^.\n]{0,20}$/i.test(text.slice(Math.max(0, m.index - 32), m.index))) continue; // spec 0051 FR12
      // 0x1F is a hex number, 680x0 and 80x86 are families of processors.
      if (what.startsWith('x for') && /^0[xX]|[xX]0$|^80[xX]8[67]$/.test(m[0])) continue;
      if (re === SPACED_HYPHEN && !dashAt(text, m)) continue;
      const index = m.index + (rule === 'MT-MINUS' ? m[1].length : 0); // the prefix may be the newline before the sign
      // A single quote is reported once, with the word around it, so "it's" reads as it's and not t's
      // and 'yes' is one finding, not two. A dash or an ellipsis shows the words around it.
      let shown = m[0].trim();
      if (rule === 'MT-MINUS') shown = /^-[\d.,]+%?/.exec(text.slice(index))[0];
      else if (rule === 'MT-QUOTES' && !m[0].startsWith('"')) {
        let s0 = m.index;
        while (s0 > 0 && !/\s/.test(text[s0 - 1])) s0--;
        let e0 = m.index + 1;
        while (e0 < text.length && !/\s/.test(text[e0])) e0++;
        if (words.has(s0)) continue;
        words.add(s0);
        shown = text.slice(s0, e0).replace(/^[(\[]+|[.,;:!?)\]]+$/g, '');
      } else if (/^(two hyphens|a spaced hyphen|three full stops)/.test(what)) {
        const end = m.index + m[0].length;
        const before = text.slice(Math.max(0, m.index - 60), m.index);
        const after = text.slice(end, end + 60);
        shown = `${before.trimEnd().split(/\s+/).slice(-2).join(' ')}${/\s$/.test(before) ? ' ' : ''}${m[0]}${/^\s/.test(after) ? ' ' : ''}${after.trimStart().split(/\s+/).slice(0, 2).join(' ')}`.trim();
      }
      found.push({ rule, index, measured: `${what}: ${shown}`, fix });
    }
    if (what === PRIMES) text = text.replace(re, (s, ...rest) => (inches && !inches.has(rest[0]) ? s : s.replace(/['"]/g, '′')));
  }
  return found.sort((a, b) => a.index - b.index);
}

// ---------- Sass, Less and single-file components ----------

// Sass and Less comments, blanked so line numbers stay. One pass handles block comments (which may
// hold apostrophes or //), line comments, strings and unquoted url(...) together.
function stripLineComments(text, { slashSlash = true } = {}) {
  let out = '';
  let quote = null;
  let inUrl = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      out += c;
      if (c === '\\' && i + 1 < text.length) { out += text[++i]; if (text[i] === '\r' && text[i + 1] === '\n') out += text[++i]; }
      else if (c === quote || c === '\n') quote = null;
      continue;
    }
    if (inUrl) {
      out += c;
      if (c === ')') inUrl = false;
      continue;
    }
    if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end === -1 ? text.length : end + 2;
      out += text.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop - 1;
      continue;
    }
    if (slashSlash && c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') { out += ' '; i++; }
      if (i < text.length) out += '\n';
      continue;
    }
    if (c === '"' || c === "'") { quote = c; out += c; continue; }
    if (/^url\(\s*[^\s"')]/i.test(text.slice(i, i + 6))) {
      inUrl = true;
      out += text.slice(i, i + 4);
      i += 3;
      continue;
    }
    out += c;
  }
  return out;
}

// .vue, .svelte and .astro: style blocks and classes only; template text is code, not prose.
function lintComponent(source, file, opts, out) {
  const lineAt = lineIndex(source);
  for (const b of styleBlocks(source)) {
    if (/lang=["']?(sass|stylus|styl)\b/i.test(b.attrs)) {
      opts.skipped?.push(`${path.basename(file)}: <style${b.attrs}> is indented syntax this linter does not read`);
      continue;
    }
    const css = /lang=["']?(scss|less)/i.test(b.attrs) ? stripLineComments(b.css) : b.css;
    lintCss(parseCss(css, lineAt(b.at) - 1), file, opts, out);
  }
  lintTailwind(source, file, opts, out);
}

// ---------- Tailwind classes ----------

const READING_TAG = /^(p|li|dd|blockquote|figcaption)$/;
const CORNER = { tl: 'ss', tr: 'se', bl: 'es', br: 'ee' };

function logicalClass(base) {
  let m = /^(-?)(m|p|scroll-m|scroll-p)([lr])-(.+)$/.exec(base);
  if (m) return `${m[1]}${m[2]}${m[3] === 'l' ? 's' : 'e'}-${m[4]}`;
  if ((m = /^(-?)(left|right)-(.+)$/.exec(base))) return `${m[1]}${m[2] === 'left' ? 'start' : 'end'}-${m[3]}`;
  if ((m = /^(text|float|clear)-(left|right)$/.exec(base))) return `${m[1]}-${m[2] === 'left' ? 'start' : 'end'}`;
  if ((m = /^(border|rounded)-([lr])(-.+)?$/.exec(base))) return `${m[1]}-${m[2] === 'l' ? 's' : 'e'}${m[3] || ''}`;
  if ((m = /^rounded-(tl|tr|bl|br)(-.+)?$/.exec(base))) return `rounded-${CORNER[m[1]]}${m[2] || ''}`;
  return null;
}

// Line numbers from a precomputed index of line starts, so large files stay linear.
function lineIndex(source) {
  const starts = [0];
  for (let i = 0; i < source.length; i++) if (source.charCodeAt(i) === 10) starts.push(i + 1);
  return (index) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= index) lo = mid; else hi = mid - 1;
    }
    return lo + 1;
  };
}

// The index of the bracket that closes the one at `open`, skipping strings and template literals.
// Spec 0049 SL2: brackets that never close cost a scan to the end of the file each. After UNCLOSED_LIMIT
// characters of such scans in one file the rest are not looked for, and Not verified says so.
const UNCLOSED_LIMIT = 2e7;
let unclosed = 0;
function closing(source, open) {
  if (unclosed > UNCLOSED_LIMIT) return -1;
  const pair = { '{': '}', '(': ')', '[': ']' };
  const stack = [pair[source[open]]];
  for (let i = open + 1; i < source.length; i++) {
    const c = source[i];
    if (c === '"' || c === "'" || c === '`') {
      for (i++; i < source.length && source[i] !== c; i++) if (source[i] === '\\') i++;
      continue;
    }
    if (pair[c]) stack.push(pair[c]);
    else if (c === stack[stack.length - 1]) {
      stack.pop();
      if (!stack.length) return i;
    }
  }
  unclosed += source.length - open;
  return -1;
}

// A value without the var() of these names, [[name, value]]. Their fallbacks are not used; that of another name is kept.
function withoutVars(value, names) {
  let out = '';
  let from = 0;
  for (const m of value.matchAll(/var\(\s*(--[\w-]+)/g)) {
    if (m.index < from || !names.some(([n]) => n === m[1])) continue;
    const end = closing(value, m.index + 3);
    if (end < 0) break;
    out += value.slice(from, m.index);
    from = end + 1;
  }
  return out + value.slice(from);
}

// An expression with its comments as spaces, so that every place in it stays the same. A / after an operator or an
// opening bracket starts a regular expression, in which // is no comment.
const withoutComments = (expr) => (/\/[/*]/.test(expr)
  ? expr.replace(/"[^"\\]*(?:\\[^][^"\\]*)*"?|'[^'\\]*(?:\\[^][^'\\]*)*'?|`[^`\\]*(?:\\[^][^`\\]*)*`?|(?<=(?:^|[(,=:[!&|?{};+])\s*)\/(?![/*])(?:[^\\/[\n]|\\.|\[(?:[^\]\\\n]|\\.){0,200}\]){1,500}\/|\/\/[^\n]*|\/\*[^]*?(?:\*\/|$)/g, (m) => (/^\/[/*]/.test(m) ? m.replace(/[^\n]/g, ' ') : m))
  : expr);

// The part of a class call's arguments whose classes stand on their own when text stands against the call on the
// left, the right or both: [from, to]. Only an argument that is a plain string is sure to be there, so what follows
// the first word of the first one is clear of the left, and what precedes the last word of the last one of the right.
function clearOf(args, left, right) {
  const text = withoutComments(args);
  const sure = []; // the words of the plain strings
  for (let i = 0, from = 0; i <= text.length; i++) {
    if (i === text.length || text[i] === ',') {
      const m = /^\s*(["'`])([^"'`$\\]*)\1\s*$/.exec(text.slice(from, i));
      if (m) sure.push(...wordsAt(m[2], from + text.slice(from, i).indexOf(m[1]) + 1));
      from = i + 1;
    } else if (/["'`]/.test(text[i])) {
      const quote = text[i];
      for (i++; i < text.length && text[i] !== quote; i++) if (text[i] === '\\') i++;
    } else if (/[({[]/.test(text[i])) {
      const end = closing(text, i);
      if (end < 0) break;
      i = end;
    }
  }
  if (!sure.length) return [0, 0];
  const last = sure[sure.length - 1];
  return [left ? sure[0][1] + sure[0][0].length : 0, right ? last[1] : args.length];
}

// Class names inside an expression: string literals, quoted and bare object keys, and the static parts
// of template literals, each with its place in the expression. A token that touches an interpolation is partial
// and left out.
const wordsAt = (text, at) => Array.from(text.matchAll(/\S+/g), (w) => [w[0], at + w.index]);
function classTokens(source) {
  const expr = withoutComments(source);
  const tokens = [];
  const unread = []; // where the ${...} parts are, and whether text stands against its left and its right
  let dynamic = false;
  for (const m of expr.matchAll(/"([^"\\]*)"|'([^'\\]*)'|`([^`\\]*)`|[{,]\s*([a-zA-Z][\w-]*)\s*:/g)) {
    if (m[4]) { tokens.push([m[4], m.index + m[0].indexOf(m[4])]); continue; }
    const text = m[1] ?? m[2] ?? m[3] ?? '';
    if (m[3] !== undefined && text.includes('${')) {
      dynamic = true;
      const parts = [];
      let from = 0;
      for (let at = text.indexOf('${'); at >= 0; at = text.indexOf('${', from)) {
        // An object in the part has braces of its own; a part whose end is not found goes on to the end of the text.
        const end = closing(text, at + 1);
        parts.push([text.slice(from, at), from]);
        from = end < 0 ? text.length : end + 1;
        unread.push([m.index + 1 + at, m.index + 1 + from, /\S/.test(text[at - 1] ?? ''), /\S/.test(text[from] ?? '')]);
      }
      parts.push([text.slice(from), from]);
      parts.forEach(([part, at], i) => {
        const words = wordsAt(part, m.index + 1 + at);
        if (i > 0 && !/^\s/.test(part)) words.shift();
        if (i < parts.length - 1 && !/\s$/.test(part)) words.pop();
        tokens.push(...words);
      });
    } else tokens.push(...wordsAt(text, m.index + 1));
  }
  return { tokens: tokens.filter(([t]) => /^[!-]?[\w[\]().:/%#-]+$/.test(t)), dynamic, unread };
}

const CLASS_CALL = /\b(?:cn|clsx|classnames|classNames|cva|twMerge|twJoin)\(/g;

function lintTailwind(source, file, opts, out) {
  const lineAt = lineIndex(source);
  const tagBefore = (index) => {
    const open = source.lastIndexOf('<', index);
    const m = open >= 0 && /^<([a-zA-Z][\w.-]*)/.exec(source.slice(open, open + 40));
    return m ? m[1].toLowerCase() : '?';
  };
  const placed = (tokens, from) => tokens.map(([t, at]) => [t, from + at]);
  let dynamic = false;
  const handled = [];
  const lists = [];
  // 1. Literal attributes: class="...", className="...", className={"..."}, className={`...`} without ${}.
  const ATTR = /<([a-zA-Z][\w.-]*)(?![\w.-])[^<]*?(?<![:\w-])class(?:Name)?\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*(?:"([^"]*)"|'([^']*)'|`([^`$]*)`)\s*\})/g;
  for (const m of source.matchAll(ATTR)) {
    const text = m[2] ?? m[3] ?? m[4] ?? m[5] ?? m[6] ?? '';
    lists.push({ tag: m[1].toLowerCase(), raw: wordsAt(text, m.index + m[0].lastIndexOf(text)), at: m.index + m[0].search(/class(Name)?\s*=/), end: m.index + m[0].length });
  }
  // 2. Expression attributes: className={...}, class={...}, class:list={...}, Vue :class="..." and v-bind:class="...".
  for (const m of source.matchAll(/(?<![\w-])(className|class|class:list|:class|v-bind:class)\s*=\s*([{"])/g)) {
    const open = m.index + m[0].length - 1;
    let end;
    let expr;
    if (m[2] === '"') {
      if (!/:class$/.test(m[1])) continue; // a plain class="..." is a literal, read above
      end = source.indexOf('"', open + 1);
      expr = source.slice(open + 1, end);
    } else {
      end = closing(source, open);
      if (end < 0) continue;
      expr = source.slice(open + 1, end);
      if (/^\s*(["'])[^"'`]*\1\s*$/.test(expr) || /^\s*`[^`$]*`\s*$/.test(expr)) continue; // literal, read above
    }
    const t = classTokens(expr);
    const tag = tagBefore(m.index);
    const list = { tag, raw: placed(t.tokens, open + 1), at: m.index, end };
    handled.push({ open, end, list, unread: t.unread.map(([a, b, ...joined]) => [open + 1 + a, open + 1 + b, ...joined]) });
    dynamic ||= t.dynamic;
    lists.push(list);
  }
  // 3. Svelte class:name={...} directives.
  for (const m of source.matchAll(/(?<![\w-])class:(?!list\b)([\w[\]().:/%#-]+?)(?==|\s|\/?>)/g)) {
    lists.push({ tag: tagBefore(m.index), raw: [[m[1], m.index]], at: m.index });
  }
  // 4. cn(), clsx() and friends anywhere else, such as a constant built before the JSX.
  // A call inside another is read with it, unless it is in a ${...} part; there, one of up to 2,000 characters is read,
  // as part of the list around it. Where text stands against the part, as in card--${...}, a class that may join it is left out.
  let read = 0;
  let inner = 0;
  let unread = [];
  let around; // the list of the call that `read` ends
  for (const m of source.matchAll(CLASS_CALL)) {
    const open = m.index + m[0].length - 1;
    if (open < inner) continue;
    let part; // the ${...} part that the call is in
    if (open < read) {
      while (unread.length && unread[0][1] <= open) unread.shift();
      if (!unread.length || unread[0][0] > open) continue;
      part = unread[0];
    }
    const attribute = handled.find((h) => open > h.open && open < h.end);
    if (attribute) {
      part = attribute.unread.find(([a, b]) => open > a && open < b);
      if (!part) continue;
    }
    const nested = attribute || open < read;
    if (nested) { // what the part holds without its comments, and where its first and last + or ` are
      part.code ??= withoutComments(source.slice(part[0], part[1]));
      if (part.code[open - part[0]] !== '(') continue;
      part.first ??= part.code.search(/[+`]/);
      part.last ??= Math.max(part.code.lastIndexOf('+'), part.code.lastIndexOf('`'));
    }
    const end = nested ? open + closing(source.slice(open, open + 2000), 0) : closing(source, open);
    if (end <= open) continue;
    const t = classTokens(source.slice(open + 1, end));
    dynamic ||= t.dynamic;
    if (nested) {
      inner = end;
      // In clsx("b") + "--on" and clsx("b").concat("--on") what the call gives is joined inside the part.
      const inside = part.last > end - part[0] || (part.first >= 0 && part.first < open - part[0]) || /^\s*\??\./.test(source.slice(end + 1, end + 40));
      const left = part[2] || inside;
      const right = part[3] || inside;
      const [from, to] = left || right ? clearOf(source.slice(open + 1, end), left, right) : [0, Infinity];
      (attribute ? attribute.list : around).raw.push(...placed(t.tokens.filter(([, at]) => at >= from && at < to), open + 1));
    } else {
      read = end;
      unread = t.unread.map(([a, b, ...joined]) => [open + 1 + a, open + 1 + b, ...joined]);
      around = { tag: '?', raw: placed(t.tokens, open + 1), at: m.index, end };
      lists.push(around);
    }
  }
  if (dynamic) opts.skipped?.push(`${path.basename(file)}: interpolated parts of class expressions (\${...} in template literals) are not read`);
  for (const l of lists) checkClasses(l, lineAt, file, opts, out);
}

// A list is { tag, raw: [[class, index]], at, end }. A finding is on the line of its class. One that also depends
// on the other classes of the list is kept by --diff when any line of the list changed (spec 0051 FR17).
function checkClasses({ tag, raw: placed, at, end = at }, lineAt, file, opts, out) {
  const raw = placed.map(([c]) => c);
  const start = lineAt(at);
  const all = Array.from({ length: lineAt(end) - start + 1 }, (_, i) => start + i);
  // Spec 0030 X5: variants end at the last colon outside square brackets (text-[length:5vw] keeps its colon).
  const utility = (c) => { let depth = 0; let cut = -1; for (let i = 0; i < c.length; i++) { if (c[i] === '[') depth++; else if (c[i] === ']') depth--; else if (c[i] === ':' && depth === 0) cut = i; } return c.slice(cut + 1); };
  const base = raw.map((c) => utility(c).replace(/^!/, ''));
  const has = (c) => base.includes(c);
  let line = start; // of the class that is looked at
  const lineOf = (c) => lineAt(placed[base.indexOf(c)][1]);
  const add = (rule, severity, measured, fix, on) => out.push({ rule, severity, file, line, ...(on ? { on } : {}), measured, fix });
  const reading = READING_TAG.test(tag);
  const label = tag === '?' ? 'class list' : `<${tag}> class`;
  // Physical utilities on both sides with the same value, or left-1/2 pulled back by -translate-x-1/2, read the same in either direction.
  const twinOf = (b) => b.replace(/(^-?(?:m|p|scroll-m|scroll-p))([lr])(-)/, (x, a, side, dash) => `${a}${side === 'l' ? 'r' : 'l'}${dash}`)
    .replace(/^(-?)(left|right)-/, (x, neg, side) => `${neg}${side === 'left' ? 'right' : 'left'}-`)
    .replace(/^(border|rounded)-([lr])(-|$)/, (x, a, side, rest) => `${a}-${side === 'l' ? 'r' : 'l'}${rest}`);
  const neutral = (b) => (twinOf(b) !== b && base.includes(twinOf(b))) || (/^(left|right)-1\/2$/.test(b) && base.some((t) => /^-translate-x-1\/2$/.test(t)));

  if (has('text-justify') && !has('hyphens-auto')) {
    line = lineOf('text-justify');
    add('MT-JUSTIFY', 'MEDIUM', `${label} text-justify without hyphens-auto`, 'text-start, or hyphens-auto on a wide measure', all);
  }
  base.forEach((b, i) => {
    line = lineAt(placed[i][1]);
    const size = /^text-\[(.+)\]$/.exec(b);
    const hit = size && fluid(size[1].replace(/_/g, ' ').replace(/^length:/, ''), `${label} ${raw[i]}`, (why) => opts.skipped?.push(`${path.basename(file)}:${start} (${raw[i]}): ${why}`));
    if (hit) add(...hit);
    const logical = logicalClass(b);
    if (logical && !neutral(b)) add('MT-PHYSICAL', opts.rtl ? 'HIGH' : 'LOW', `${label} ${raw[i]}`, `${raw[i].replace(b, logical)} (the logical utility)`, all);
    const ls = /^tracking-\[(-?[\d.]+)px\]$/.exec(b);
    if (ls && parseFloat(ls[1]) !== 0) add('MT-LS-PX', 'LOW', `${label} ${raw[i]}`, `tracking-[${+(parseFloat(ls[1]) / 16).toFixed(3)}em]`);
    const ch = /^max-w-\[([\d.]+)ch\]$/.exec(b);
    if (b === 'max-w-prose' || (ch && parseFloat(ch[1]) >= 30)) {
      add('MT-MEASURE-CH', 'LOW', `${label} ${raw[i]}${b === 'max-w-prose' ? ' (65ch)' : ''}: 1ch is the width of the zero, not the average letter`, 'count it: node scripts/measure-line.js page.html "selector"');
    }
    // Spec 0034 CJ6: arbitrary values where the named utilities are already read.
    if (/^leading-\[[\d.]+(px|em|rem|%)\]$/.test(b) && tag !== '?' && !/^h[1-6]$/.test(tag)) add('MT-LH-LENGTH', 'MEDIUM', `${label} ${raw[i]} is inherited as a fixed length`, 'a unitless value, for example leading-[1.5]');
    const px = /^text-\[([\d.]+)px\]$/.exec(b);
    if (px && reading) add('MT-FONT-PX', 'MEDIUM', `${label} ${raw[i]}`, `text-[${+(parseFloat(px[1]) / 16).toFixed(4)}rem]`);
    if (reading && /^font-(thin|extralight|light)$/.test(b)) add('MT-WEIGHT-THIN', 'MEDIUM', `${label} ${raw[i]} on reading text`, 'font-normal or heavier for reading text');
    if (reading && /^leading-(none|tight)$/.test(b)) add('MT-LH-TIGHT', 'MEDIUM', `${label} ${raw[i]} on reading text`, 'leading-relaxed (1.625) or leading-normal (1.5) for body text');
  });
  if (has('uppercase') && !base.some((b) => /^tracking-(wider|widest|\[|\()/.test(b))) {
    line = lineOf('uppercase');
    add('MT-CAPS-TRACKING', 'LOW', `${label} uppercase without enough tracking (tracking-wide is 0.025em, under 5%)`, 'tracking-wider (0.05em) or tracking-[0.06em]', all);
  }
}

// ---------- styles written in script (spec 0034) ----------

// CSS in tagged templates: styled.h1`...`, styled(Link)`...`, a chained .attrs() or .withConfig(),
// css`...` and createGlobalStyle`...`: [{ name, start, end }], start and end around the template text.
function styledTemplates(source) {
  const found = [];
  for (const m of source.matchAll(/(?<![\w$.])(styled|css|createGlobalStyle|injectGlobal)\b/g)) {
    let i = m.index + m[0].length;
    let name = '&';
    if (m[1] === 'styled') {
      if (source[i] === '.') {
        const id = /^\.([a-zA-Z][\w]*)/.exec(source.slice(i, i + 60));
        if (!id) continue;
        name = id[1];
        i += id[0].length;
      } else if (source[i] === '(') {
        const end = closing(source, i);
        if (end < 0) continue;
        name = (/[\w$.-]+/.exec(source.slice(i + 1, end)) || ['&'])[0];
        i = end + 1;
      } else continue;
    }
    for (;;) {
      const call = /^\s*\.[a-zA-Z]+\(/.exec(source.slice(i, i + 40));
      if (call) {
        const end = closing(source, i + call[0].length - 1);
        if (end < 0) break;
        i = end + 1;
      } else if (source[i] === '<') { // a TypeScript type argument
        let depth = 0;
        let j = i;
        for (; j < source.length && j < i + 400; j++) {
          if (source[j] === '<') depth++;
          else if (source[j] === '>' && source[j - 1] !== '=' && --depth === 0) break;
        }
        if (depth) break;
        i = j + 1;
      } else break;
    }
    if (source[i] !== '`') continue;
    let css = '';
    let interpolated = false;
    let j = i + 1;
    for (; j < source.length && source[j] !== '`'; j++) {
      if (source[j] === '\\') { css += source.slice(j, j + 2); j++; continue; }
      if (source[j] === '$' && source[j + 1] === '{') {
        const end = closing(source, j + 1);
        if (end < 0) break;
        // The lines an interpolation spans are kept, so the lines after it keep their numbers.
        css += INTERP + source.slice(j, end).replace(/[^\n]/g, '');
        interpolated = true;
        j = end;
        continue;
      }
      css += source[j];
    }
    if (source[j] !== '`') continue;
    found.push({ name, css, at: i + 1, interpolated });
  }
  return found;
}

// Style objects: the typographic keys the CSS rules read, when the value is a literal.
const STYLE_KEYS = {
  fontSize: 'font-size', lineHeight: 'line-height', textAlign: 'text-align', letterSpacing: 'letter-spacing',
  textTransform: 'text-transform', hyphens: 'hyphens', fontKerning: 'font-kerning',
  fontFeatureSettings: 'font-feature-settings', fontVariant: 'font-variant', fontVariantCaps: 'font-variant-caps',
  fontSynthesis: 'font-synthesis', marginLeft: 'margin-left', marginRight: 'margin-right',
  paddingLeft: 'padding-left', paddingRight: 'padding-right', borderLeft: 'border-left', borderRight: 'border-right',
};
const STYLE_DECL = new RegExp(`(?<![\\w$.'"-])(${Object.keys(STYLE_KEYS).join('|')})\\s*:\\s*(?:"([^"\\\\\\n]*)"|'([^'\\\\\\n]*)'|\`([^\`$\\\\]*)\`|(-?\\d+(?:\\.\\d+)?)(?![\\w.%]))(?=\\s*(?:as\\s+const\\s*)?(?:[,})\\n]|$))`, 'g');
const BARE_PX = /^(font-size|letter-spacing|margin-|padding-)/;

// One block per object literal, named after what holds it: `const hero = style({`, `title: {`, <p style={{.
function styleObjects(source, lineAt) {
  const blocks = new Map();
  for (const m of source.matchAll(STYLE_DECL)) {
    if ((m[2] ?? m[3] ?? m[4]) === STYLE_KEYS[m[1]]) continue; // a table of property names, not a style
    let open = -1;
    for (let j = m.index - 1, depth = 0; j >= 0 && j > m.index - 20000; j--) {
      if (source[j] === '}') depth++;
      else if (source[j] === '{' && depth-- === 0) { open = j; break; }
    }
    if (open < 0) continue;
    if (!blocks.has(open)) {
      const before = source.slice(Math.max(0, open - 120), open);
      let name = 'style object';
      if (/\b(style|sx|css)\s*=\s*\{\s*$/.test(before)) {
        const tag = /^<([a-zA-Z][\w.-]*)/.exec(source.slice(source.lastIndexOf('<', open)));
        if (tag) name = tag[1].toLowerCase();
      } else {
        const holder = /([A-Za-z_$][\w$]*)['"]?\s*[:=]\s*(?:[\w$.]+\(\s*)?$/.exec(before);
        if (holder) name = holder[1];
      }
      blocks.set(open, { prelude: name, line: lineAt(open), decls: [] });
    }
    const prop = STYLE_KEYS[m[1]];
    const value = m[5] !== undefined ? (BARE_PX.test(prop) ? `${m[5]}px` : m[5]) : (m[2] ?? m[3] ?? m[4]).trim();
    const line = lineAt(m.index);
    blocks.get(open).decls.push({ prop, value, line, endLine: line });
  }
  return [...blocks.values()];
}

function lintScript(source, file, opts, out) {
  const lineAt = lineIndex(source);
  let interpolated = false;
  for (const t of styledTemplates(source)) {
    interpolated ||= t.interpolated;
    lintCss(parseCss(`${t.name} {${t.css}}`, lineAt(t.at) - 1), file, opts, out);
  }
  if (interpolated) opts.skipped?.push(`${path.basename(file)}: interpolated values (\${...}) in styled templates are not evaluated`);
  lintCss(styleObjects(source, lineAt), file, opts, out);
  lintTailwind(source, file, opts, out);
}

// ---------- files, diff, report ----------

const SOURCES = /\.(css|scss|sass|less|html?|vue|svelte|astro|jsx|tsx|js|ts|mjs|cjs|mts|cts)$/i;
const NOT_SOURCES = /\.d\.[mc]?ts$|\.min\.js$/i;
const SCRIPT = /\.([mc]?[jt]s|jsx|tsx)$/i;
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'coverage', 'vendor']);

function collect(target, files, seen = new Set(), skipped = null, named = true) {
  if (fs.statSync(target).isDirectory()) {
    // Spec 0030 X6: a link back into a folder already walked is skipped, not followed until ELOOP.
    const real = fs.realpathSync(target);
    if (seen.has(real)) { skipped?.push(`${target}: a symbolic link to a folder already linted, not followed`); return; }
    seen.add(real);
    for (const e of fs.readdirSync(target)) {
      if (!SKIP_DIRS.has(e) && !e.startsWith('.')) collect(path.join(target, e), files, seen, skipped, false);
    }
  } else if (SOURCES.test(target) && !NOT_SOURCES.test(target)) files.push(target);
  // Spec 0034 CJ1: a file named on the command line that the linter cannot read is said, not dropped.
  else if (named) skipped?.push(`${target}: not a file type this linter reads`);
}

function lintFile(file, src, opts, out) {
  unclosed = 0;
  readFile(file, src, opts, out);
  if (unclosed > UNCLOSED_LIMIT) opts.skipped?.push(`${path.basename(file)}: too many brackets that never close, so some class expressions and styled templates were not read`);
}

function readFile(file, src, opts, out) {
  if (/\.sass$/i.test(file)) opts.skipped?.push(`${path.basename(file)}: indented Sass syntax is not read`);
  else if (/\.html?$/i.test(file)) {
    lintHtml(src, file, opts, out);
    lintTailwind(src, file, opts, out);
  } else if (/\.(vue|svelte|astro)$/i.test(file)) lintComponent(src, file, opts, out);
  else if (SCRIPT.test(file)) lintScript(src, file, opts, out);
  else if (/\.(scss|less)$/i.test(file)) lintCss(parseCss(stripLineComments(src)), file, opts, out);
  else lintCss(parseCss(src), file, opts, out);
}

// Lines changed since ref, or null when git does not track the file (then all of it is new).
function changedLines(file, ref) {
  try {
    execFileSync('git', ['ls-files', '--error-unmatch', '--', file], { stdio: 'ignore' });
  } catch {
    return null;
  }
  // Spec 0049 SD1: colour or an outside diff tool set in the reader's git settings would leave no line to read,
  // and every finding would be dropped as unchanged.
  // Spec 0051 FR1: --text, because git shows no lines of a file it takes for binary or is told not to diff.
  const diff = execFileSync('git', ['diff', '--text', '--no-color', '--no-ext-diff', '--no-textconv', '-U0', ref, '--', file], { encoding: 'utf8', maxBuffer: 2 ** 30 });
  const lines = new Set();
  for (const m of diff.matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)) {
    const count = m[2] === undefined ? 1 : Number(m[2]);
    for (let i = 0; i < count; i++) lines.add(Number(m[1]) + i);
  }
  return lines;
}

function lint(targets, options = {}) {
  const opts = { ...options, skipped: [] };
  // Spec 0049 SD2: a ref that starts with a hyphen would reach git as an option.
  if (opts.diff && String(opts.diff).startsWith('-')) throw new Error('--diff needs a git ref, for example --diff origin/main');
  const files = [];
  const seen = new Set();
  for (const t of targets) collect(t, files, seen, opts.skipped);
  let findings = [];
  const sources = new Map(files.map((file) => [file, fs.readFileSync(file, 'utf8')]));
  opts.vars = new Map();
  opts.uses = { text: new Set(), other: new Set(), links: [] };
  for (const src of sources.values()) collectVars(src, opts.vars, opts.uses);
  settleUses(opts.uses);
  for (const file of files) {
    const src = sources.get(file);
    const out = [];
    lintFile(file, src, opts, out);
    if (opts.diff) {
      const changed = changedLines(file, opts.diff);
      const lists = new Map(); // whether a list of classes changed, looked up once for all its findings
      const touched = (f) => {
        if (f.on) {
          if (!lists.has(f.on)) lists.set(f.on, f.on.some((l) => changed.has(l)));
          return lists.get(f.on);
        }
        for (let l = f.line; l <= (f.endLine || f.line); l++) if (changed.has(l)) return true;
        return false;
      };
      for (const f of changed ? out.filter(touched) : out) findings.push(f);
    } else for (const f of out) findings.push(f);
  }
  findings = findings.sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || a.rule.localeCompare(b.rule) || a.file.localeCompare(b.file) || a.line - b.line);
  // Spec 0030 X7: a file outside the working directory is named by its absolute path, not a chain of ../.
  const shown = (file) => { const rel = path.relative(process.cwd(), file); return !rel || rel.startsWith('..') ? path.resolve(file) : rel; };
  for (const f of findings) { f.location = `${shown(f.file)}:${f.line}`; delete f.on; }
  if (opts.unresolved) opts.skipped.push(`${opts.unresolved} declaration${opts.unresolved === 1 ? '' : 's'} of font-size, line-height or letter-spacing whose custom property has several values or none in the linted files`);
  // Spec 0034 CJ1: a run that read nothing has checked nothing, and says so.
  const read = files.filter((file) => !/\.sass$/i.test(file)).length;
  return {
    mode: 'lint',
    files,
    findings,
    verdict: read ? verdictOf(findings) : 'Nothing checked',
    notVerified: ['rendered measure, contrast, reflow and text spacing (run scripts/page-audit.js)', ...opts.skipped],
  };
}

// Spec 0022 V1: open MEDIUM rows (one per rule and measured value, as the table groups them) are
// counted in the verdict, so an audit with work left never reads as a sign-off.
function verdictOf(findings) {
  const high = findings.filter((f) => f.severity === 'HIGH').length;
  if (high) return `Block (${high} HIGH)`;
  const medium = new Set(findings.filter((f) => f.severity === 'MEDIUM').map((f) => `${f.rule}|${f.measured}`)).size;
  return medium ? `Approve, ${medium} to fix` : 'Approve';
}

function toMarkdown(report) {
  const tail = `\nVerdict: ${report.verdict}\nNot verified: ${report.notVerified.join('; ')}\n`;
  if (report.verdict === 'Nothing checked') return `No source read: the linter reads CSS, SCSS, Less, HTML, Vue, Svelte, Astro and script files.\n${tail}`;
  if (!report.findings.length) return `No typography findings in ${report.files.length} file(s).\n${tail}`;
  const rows = new Map();
  for (const f of report.findings) {
    const key = `${f.severity}|${f.rule}|${f.measured}`;
    if (!rows.has(key)) rows.set(key, { ...f, locations: [] });
    rows.get(key).locations.push(f.location ? `\`${f.location}\`` : `\`${path.relative(process.cwd(), f.file)}:${f.line}\``);
  }
  const cell = (s) => String(s).replace(/\s+/g, ' ').replace(/\|/g, '\\|');
  let md = '| Severity | Rule | Location | Measured | Fix |\n|---|---|---|---|---|\n';
  for (const r of rows.values()) {
    const loc = r.locations.length > 5 ? `${r.locations.slice(0, 5).join(', ')} and ${r.locations.length - 5} more` : r.locations.join(', ');
    md += `| ${r.severity} | ${r.rule} | ${loc} | ${cell(r.measured)} | ${cell(r.fix)} |\n`;
  }
  return md + tail;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const usage = 'usage: lint-css.js <file|dir>... [--diff <git-ref>] [--rtl] [--json]';
  const opts = { json: false, rtl: false, diff: null };
  const targets = [];
  for (let i = 0; i < args.length; i++) {
    // Spec 0025 R14: --help is a request, not a path, and an unknown flag is an error that names it.
    if (args[i] === '--help' || args[i] === '-h') {
      console.log(usage);
      process.exit(0);
    } else if (args[i] === '--json') opts.json = true;
    else if (args[i] === '--rtl') opts.rtl = true;
    else if (args[i] === '--diff') {
      opts.diff = args[++i];
      if (!opts.diff || opts.diff.startsWith('-')) {
        console.error('--diff needs a git ref, for example --diff origin/main');
        process.exit(2);
      }
    } else if (args[i].startsWith('--')) {
      console.error(`unknown option ${args[i]}; ${usage}`);
      process.exit(2);
    } else targets.push(args[i]);
  }
  if (!targets.length) {
    console.error(usage);
    process.exit(2);
  }
  let report;
  try {
    report = lint(targets, opts);
  } catch (err) {
    console.error(err.message);
    process.exit(2);
  }
  // Spec 0029 U2: exit only once the report has drained, or a piped report larger than the buffer is cut.
  process.stdout.write(`${opts.json ? JSON.stringify(report, null, 2) : toMarkdown(report)}\n`, () => process.exit(report.verdict === 'Nothing checked' ? 2 : report.findings.some((f) => f.severity === 'HIGH') ? 1 : 0));
}

module.exports = { parseCss, evaluator, zoomProfile, lint, toMarkdown, verdictOf, textFindings, isLanguageTag, languageTagFix, blocksZoom, linkedSheets, ICON_FONT };
