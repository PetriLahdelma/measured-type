#!/usr/bin/env node
/**
 * Fluid type scale with the zoom and step checks of rules.md §3.1.1.
 *
 *   node scripts/type-scale.js --base 1rem:1.125rem --ratio 1.2:1.25 --steps 5
 *   node scripts/type-scale.js --base 16:18 --ratio 1.2:1.25 --steps 5 --viewports 360:1440 --json
 *
 * --base     body size at the smallest and largest viewport (rem or px)
 * --ratio    scale ratio at the smallest and largest viewport
 * --steps    number of steps above the body (step 0)
 * --viewports  where the fluid ramp starts and ends, in px (default 360:1440)
 * --fluid-from N  keep steps below N fixed in rem at their large-viewport size (default: all but the
 *                top two steps; rules.md §3.1.1: body and small headings stay fixed)
 * --prefix NAME  token name prefix (default step: --step-0); font-size gives --font-size-0,
 *                which Rhythmguard's typography scale "auto" reads
 *
 * Each step is `clamp(min-rem, rem + vi, max-rem)`, fixed `rem` when min equals
 * max. Every step is checked: fluid range at most 1.4×, 2× reachable by 500%
 * zoom on any window from 320 to 2560px, at least 1.6× at 200% zoom on a
 * 1280px window (this project's bar, not WCAG's), and at least 1.15× above the
 * step below at both ends of the ramp. Exit code 1 names the failing steps.
 */

const ROOT_PX = 16;
const round = (n, d = 4) => Math.round(n * 10 ** d) / 10 ** d;

function px(value) {
  const m = /^([\d.]+)(rem|px)?$/.exec(String(value).trim());
  if (!m) throw new Error(`not a size: ${value}`);
  return m[2] === 'rem' ? parseFloat(m[1]) * ROOT_PX : parseFloat(m[1]);
}
const pair = (s, f = Number) => {
  const [a, b] = String(s).split(':');
  return [f(a), f(b === undefined ? a : b)];
};

function buildStep(step, minPx, maxPx, [w0, w1]) {
  if (Math.abs(maxPx - minPx) < 0.01) {
    const rem = round(minPx / ROOT_PX);
    return { css: `${rem}rem`, f: () => rem * ROOT_PX };
  }
  const slope = (maxPx - minPx) / (w1 - w0);
  const vi = round(slope * 100);
  const intercept = round((minPx - slope * w0) / ROOT_PX);
  const lo = round(minPx / ROOT_PX);
  const hi = round(maxPx / ROOT_PX);
  const css = `clamp(${lo}rem, ${intercept}rem + ${vi}vi, ${hi}rem)`;
  return { css, f: (W) => Math.max(lo * ROOT_PX, Math.min(intercept * ROOT_PX + (vi * W) / 100, hi * ROOT_PX)) };
}

function scale({ base, ratio, steps, viewports, fluidFrom = 0, prefix: tokenPrefix = 'step' }) {
  const [b0, b1] = base;
  const [r0, r1] = ratio;
  const out = [];
  for (let i = 0; i <= steps; i++) {
    // Below fluidFrom a step is fixed at its large-viewport size; a fluid step's
    // small end is lifted so it stays at least one ratio above the step under it.
    const max = b1 * r1 ** i;
    const min = i < fluidFrom ? max : Math.max(b0 * r0 ** i, i > 0 ? out[i - 1].min * r0 : 0);
    const { css, f } = buildStep(i, min, max, viewports);
    let reach500 = Infinity;
    for (let w = 320; w <= 2560; w += 10) reach500 = Math.min(reach500, (5 * f(w / 5)) / f(w));
    const s = {
      step: i,
      min: round(f(viewports[0]), 2),
      max: round(f(viewports[1]), 2),
      css,
      range: round(f(viewports[1]) / f(viewports[0]), 3),
      growth200: round((2 * f(640)) / f(1280), 3),
      reach500: round(reach500, 3),
      at: { 360: round(f(360), 3), 640: round(f(640), 3), 1280: round(f(1280), 3), 1440: round(f(1440), 3) },
      failures: [],
    };
    if (i > 0) {
      const prev = out[i - 1];
      s.stepRatioMin = round(s.min / prev.min, 3);
      s.stepRatioMax = round(s.max / prev.max, 3);
    }
    if (s.range > 1.4 + 1e-9) s.failures.push(`range ${s.range}× (keep it at 1.4× or less)`);
    if (s.reach500 < 2) s.failures.push(`reaches only ${s.reach500}× at 500% zoom (WCAG 1.4.4 needs 2×)`);
    if (s.growth200 < 1.6) s.failures.push(`${s.growth200}× at 200% zoom on 1280px (house bar 1.6×)`);
    if (i > 0 && (s.stepRatioMin < 1.15 || s.stepRatioMax < 1.15)) s.failures.push(`only ${Math.min(s.stepRatioMin, s.stepRatioMax)}× above step ${i - 1} (keep steps at 1.15× or more)`);
    s.f = f;
    out.push(s);
  }
  const prefix = String(tokenPrefix).replace(/^-+/, '');
  const css = `:root {\n${out.map((s) => `  --${prefix}-${s.step}: ${s.css};`).join('\n')}\n}`;
  return { css, steps: out.map(({ f, ...rest }) => rest), ok: out.every((s) => !s.failures.length) };
}

// Zoom z on a window w: the CSS viewport is w / z and 1rem stays 16 CSS px,
// so the size in device px is z * f(w / z).
const growthAt = (f, w, z = 2) => round((z * f(w / z)) / f(w), 3);
const linePx = (x0, y0, x1, y1) => {
  const slope = (y1 - y0) / (x1 - x0);
  return { vi: round(slope * 100), rem: round((y0 - slope * x0) / ROOT_PX) };
};
const lineF = ({ vi, rem }) => (W) => rem * ROOT_PX + (vi * W) / 100;
const lineCss = ({ vi, rem }) => `${rem}rem + ${vi}vi`;

/**
 * --fit MIN:MAX (spec 0009): the sizes the request fixed, at the two viewports.
 * A single ramp across a wide range loses growth under zoom. Two forms keep the
 * requested sizes and can still pass the 1.6× bar on a 1280px window:
 *   early-max  the same ramp, reaching MAX sooner (every wider screen gets MAX);
 *   two-slope  clamp(MIN, min(steep, gentle), MAX) with the knee at 640px, the
 *              CSS viewport of a 1280px window at 200% zoom.
 * Each candidate is checked like a scale step, apart from the range rule: the
 * range is the request's.
 */
function fitRange({ min, max, viewports: [w0, w1], bar = 1.6 }) {
  const lo = round(min / ROOT_PX);
  const hi = round(max / ROOT_PX);
  const clampF = (inner) => (W) => Math.max(lo * ROOT_PX, Math.min(inner(W), hi * ROOT_PX));
  const describe = (form, css, f, extra = {}) => {
    let reach500 = Infinity;
    for (let w = 320; w <= 2560; w += 10) reach500 = Math.min(reach500, (5 * f(w / 5)) / f(w));
    const c = {
      form,
      css,
      at: Object.fromEntries([w0, 640, 768, 1280, w1, 1920].map((w) => [w, round(f(w), 3)])),
      growth200: growthAt(f, 1280),
      growthByWindow: Object.fromEntries([1024, 1280, 1440, 1920].map((w) => [w, growthAt(f, w)])),
      reach500: round(reach500, 3),
      keepsRequested: Math.abs(f(w0) - min) <= 0.5 && Math.abs(f(w1) - max) <= 0.5,
      ...extra,
      failures: [],
    };
    if (c.growth200 < bar) c.failures.push(`${c.growth200}× at 200% zoom on 1280px (house bar ${bar}×)`);
    if (c.reach500 < 2) c.failures.push(`reaches only ${c.reach500}× at 500% zoom (WCAG 1.4.4 needs 2×)`);
    if (!c.keepsRequested) c.failures.push(`does not keep the requested ${round(min, 2)}px at ${w0}px and ${round(max, 2)}px at ${w1}px`);
    return c;
  };
  const ramp = (end) => {
    const l = linePx(w0, min, end, max);
    return describe(end === w1 ? 'ramp' : 'early-max', `clamp(${lo}rem, ${lineCss(l)}, ${hi}rem)`, clampF(lineF(l)), { maxFrom: end });
  };
  // Aim slightly above the bar so the rounded coefficients cannot drop below it.
  const aim = bar + 0.01;
  const candidates = [ramp(w1)];
  if (candidates[0].failures.length) {
    for (let end = Math.floor((w1 - 10) / 10) * 10; end > w0 + 20; end -= 10) {
      const c = ramp(end);
      if (c.growth200 >= aim && c.reach500 >= 2) { candidates.push(c); break; }
    }
    const knee = 640;
    if (knee > w0 && knee < w1) {
      // The gentle slope runs from the knee to MAX at w1; the steep one from MIN at w0 to the knee.
      // Take the gentlest change from the plain ramp: the largest gentle slope that passes.
      const plainSlope = (max - min) / (w1 - w0);
      for (let s = plainSlope; s > 0; s -= plainSlope / 400) {
        const atKnee = max - s * (w1 - knee);
        if (atKnee <= min) break;
        const steep = linePx(w0, min, knee, atKnee);
        const gentle = linePx(knee, atKnee, w1, max);
        const f = clampF((W) => Math.min(lineF(steep)(W), lineF(gentle)(W)));
        const c = describe('two-slope', `clamp(${lo}rem, min(${lineCss(steep)}, ${lineCss(gentle)}), ${hi}rem)`, f, { knee });
        if (c.growth200 >= aim && c.reach500 >= 2 && c.keepsRequested) { candidates.push(c); break; }
      }
    }
  }
  const passing = candidates.filter((c) => !c.failures.length);
  // Two slopes keep the requested ramp closest at every width; early max is the simpler CSS.
  const recommended = (passing.find((c) => c.form === 'ramp') || passing.find((c) => c.form === 'two-slope') || passing[0] || {}).form || null;
  return { min: round(min, 2), max: round(max, 2), viewports: [w0, w1], candidates, recommended, ok: passing.length > 0 };
}

function fitTable(result) {
  const [w0, w1] = result.viewports;
  let md = `Requested ${result.min}px at ${w0}px and ${result.max}px at ${w1}px.\n\n`;
  md += `| form | ${w0}px | 768px | 1280px | ${w1}px | max from | 200% on 1024 | 1280 | 1440 | 1920 | 500% worst | result |\n|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|---|\n`;
  for (const c of result.candidates) {
    const g = c.growthByWindow;
    md += `| ${c.form} | ${c.at[w0]} | ${c.at[768]} | ${c.at[1280]} | ${c.at[w1]} | ${c.maxFrom ?? ''} | ${g[1024]}× | ${g[1280]}× | ${g[1440]}× | ${g[1920]}× | ${c.reach500}× | ${c.failures.length ? 'fail' : 'ok'} |\n`;
  }
  md += '\n';
  for (const c of result.candidates) md += `${c.form}: font-size: ${c.css};${c.failures.length ? `  (${c.failures.join('; ')})` : ''}\n`;
  md += result.recommended
    ? `\nRecommended: ${result.recommended}. The 1.6× bar is measured on a 1280px window; the other columns show narrower and wider windows. Say which form you chose and why.\n`
    : '\nNo form keeps the requested sizes and passes the zoom checks: narrow the range, or say which size you changed.\n';
  return md;
}

function table(result) {
  let md = '| step | min px | max px | range | 200% on 1280 | 500% worst | ratio min | ratio max | result |\n|---|--:|--:|--:|--:|--:|--:|--:|---|\n';
  for (const s of result.steps) {
    md += `| ${s.step} | ${s.min} | ${s.max} | ${s.range}× | ${s.growth200}× | ${s.reach500}× | ${s.stepRatioMin ?? ''} | ${s.stepRatioMax ?? ''} | ${s.failures.length ? 'fail' : 'ok'} |\n`;
  }
  const failing = result.steps.filter((s) => s.failures.length);
  if (failing.length) md += `\n${failing.map((s) => `step ${s.step}: ${s.failures.join('; ')}`).join('\n')}\n`;
  return md;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log('usage: type-scale.js [--base 1rem:1.125rem] [--ratio 1.2:1.25] [--steps 5] [--viewports 360:1440] [--fluid-from N] [--prefix step] [--json]\n       type-scale.js --fit <min>:<max> [--viewports 360:1440] [--json]');
    process.exit(0);
  }
  const opt = (name, fallback) => {
    const i = args.indexOf(`--${name}`);
    return i === -1 ? fallback : args[i + 1];
  };
  // Every number is checked before use, so bad input exits 2 instead of printing NaN or Infinity.
  const number = (name, value) => {
    const n = Number(value);
    if (value === undefined || value === '' || !Number.isFinite(n)) throw new Error(`--${name} needs a number, got ${value === undefined ? 'nothing' : value}`);
    return n;
  };
  const twoNumbers = (name, value) => {
    const parts = String(value).split(':');
    if (parts.length !== 2) throw new Error(`--${name} needs two values, min:max (got ${value})`);
    return parts.map((v) => number(name, v));
  };
  if (args.includes('--fit')) {
    let result;
    try {
      const raw = String(opt('fit', '')).split(':');
      if (raw.length !== 2 || raw.some((v) => !/^\s*[\d.]+(rem|px)\s*$/.test(v))) throw new Error(`--fit needs two sizes, min:max, such as 2.5rem:4.5rem (got ${opt('fit', 'nothing')})`);
      const units = raw.map((v) => /rem\s*$/.test(v) ? 'rem' : 'px');
      if (units[0] !== units[1]) throw new Error(`--fit mixes units (${raw.join(':')}); give both sides in rem, or both in px`);
      const [min, max] = raw.map(px);
      if (!(max > min)) throw new Error(`--fit needs the smaller size first, got ${raw.join(':')}`);
      const viewports = twoNumbers('viewports', opt('viewports', '360:1440'));
      if (viewports[1] <= viewports[0]) throw new Error(`--viewports needs a smaller then a larger width, got ${viewports.join(':')}`);
      result = fitRange({ min, max, viewports });
    } catch (err) {
      console.error(err.message);
      process.exit(2);
    }
    if (args.includes('--json')) console.log(JSON.stringify(result, null, 2));
    else console.log(fitTable(result));
    process.exit(result.ok ? 0 : 1);
  }
  let result;
  try {
    const baseRaw = String(opt('base', '1rem:1.125rem')).split(':');
    const units = baseRaw.map((v) => (/rem$/.test(v.trim()) ? 'rem' : /px$/.test(v.trim()) ? 'px' : 'none'));
    if (units.length === 2 && units[0] !== units[1]) throw new Error(`--base mixes units (${baseRaw.join(':')}); give both sides in rem, or both in px`);
    const base = pair(baseRaw.join(':'), px);
    if (!base.every(Number.isFinite)) throw new Error(`--base needs sizes such as 1rem:1.125rem, got ${baseRaw.join(':')}`);
    const viewports = twoNumbers('viewports', opt('viewports', '360:1440'));
    if (viewports[1] <= viewports[0]) throw new Error(`--viewports needs a smaller then a larger width, got ${viewports.join(':')}`);
    const ratio = pair(opt('ratio', '1.2:1.25')).map((r) => number('ratio', r));
    // Spec 0030 X10: values that make no scale are refused, not printed as a table of NaN.
    if (ratio.some((r) => r <= 1)) throw new Error(`--ratio needs values above 1, such as 1.2:1.25, got ${ratio.join(':')}`);
    if (base.some((b) => b <= 0)) throw new Error(`--base needs sizes above 0, got ${baseRaw.join(':')}`);
    const steps = number('steps', opt('steps', 5));
    if (!Number.isInteger(steps) || steps < 1 || steps > 12) throw new Error(`--steps needs a whole number from 1 to 12, got ${steps}`);
    // Spec 0025 R16: unless asked, only the top two steps are fluid; the body and the lower headings
    // stay fixed rem, so they double exactly at 200% zoom (rules.md §3.1.1).
    const fluidFrom = opt('fluid-from', null) === null ? Math.max(1, steps - 1) : number('fluid-from', opt('fluid-from'));
    result = scale({
      base,
      ratio,
      steps,
      viewports,
      fluidFrom,
      prefix: opt('prefix', 'step'),
    });
  } catch (err) {
    console.error(err.message);
    process.exit(2);
  }
  if (args.includes('--json')) console.log(JSON.stringify(result, null, 2));
  else console.log(`${result.css}\n\n${table(result)}`);
  process.exit(result.ok ? 0 : 1);
}

module.exports = { scale, fitRange };
