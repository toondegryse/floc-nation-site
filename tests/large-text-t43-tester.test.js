// T43 tester checks: the brew day sheet's cards stay inside the page at
// in-between text sizes (docs/css/site.css at 693ab6a and, after review 1,
// at f7007eb, against 56d1509).
//
// 693ab6a had one query, "(width < 15em) or (width < calc(...))". f7007eb
// splits it into T41's "(width < 15em)" rule and a "(width < calc(...))"
// rule, both holding the same eight rules, so a browser that can't read the
// calc() still has T41's switch. The large-text layout is on wherever either
// rule is on; for a browser that reads both that is the same switch as
// 693ab6a's, and Chromium gave the same results on every run repeated
// (MEASURED.review2).
//
// The builder's tests (large-text-t43.test.js) pin the queries' text and
// model them with a regular expression. These tests:
//   - read the queries out of site.css and work them out with a small calc()
//     reader (calc, clamp, min, max; + - * /; em and px), so they hold for
//     any way of writing the same switch and fail for a different one;
//   - check that the model agrees with Chromium, point for point counts,
//     on every grid of the run;
//   - check that the query can only reach the two brew day pages, and that
//     the batch card's brew date row is the one the measurements are for;
//   - record an independent run in Chromium, before and after.
//
// The run: tests/large-text-t43-tester.cjs (hand-run, Playwright), 4 Dec
// 2026, Chromium 158.0.8127.88, docs/ at 56d1509 and at 693ab6a side by
// side. Network off, so the fonts were the fallbacks: Inter SemiBold for
// the English label, Loma for Thai. "wider": --font swapped for DejaVu Sans
// (wider than Manrope; no Thai letters, so Thai stays on Loma). Text size
// three ways: the root font size, the browser's own text size (CDP
// Page.setFontSizes) and page zoom at 100 % text (CSS zoom on the root).
//
// Review 2 (f7007eb), same browser: the query probe (--mode query) with
// site.css's two rules and with its calc() rule made unreadable five ways;
// the ticket's grid, the browser's own text size, the 100 % compare and the
// print grid again; and the ticket's grid with the calc() rule made
// unreadable four ways in a copy of docs/ (MEASURED.fallback).
//
// One todo recorded what was left, outside the ticket's done-when (ticket
// T45): at 100 % on 280 to 287 px (and up to 100.4 % on 281 to 288 px, or
// the same sheet width under page zoom) the English batch card still ran
// into the right gutter, as it did before T43. Met since T45
// (MEASURED.t45). The other todo of review 1 (a browser that can't read the
// calc() lost the large-text layout altogether) is met since f7007eb.
//
// Node's built-in runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const DOCS = new URL('../docs/', import.meta.url);
const CSS = readFileSync(new URL('css/site.css', DOCS), 'utf8');
const PLAIN = CSS.replace(/\/\*[\s\S]*?\*\//g, '');
const PAGES = readdirSync(DOCS, { recursive: true }).map(String).filter((f) => f.endsWith('.html')).sort();
const html = (p) => readFileSync(new URL(p, DOCS), 'utf8');

// --------------------------------------------------------------------------
// The container queries in site.css: each prelude and the rules inside.
// --------------------------------------------------------------------------
function containerRules(css) {
  const out = [];
  const re = /@container\s+([^{]+?)\s*\{/g;
  for (let m = re.exec(css); m; m = re.exec(css)) {
    let depth = 1;
    let i = re.lastIndex;
    while (depth > 0) {
      if (css[i] === '{') depth += 1;
      if (css[i] === '}') depth -= 1;
      i += 1;
    }
    const body = css.slice(re.lastIndex, i - 1);
    const found = [...body.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
    const rules = found.map((r) => r[1].trim().replace(/\s+/g, ' '));
    // Each rule whole, selector and declarations, spaces made even.
    const texts = found.map((r) => `${r[1]}{${r[2]}}`.replace(/\s+/g, ' ').replace(/\s*([{};:,])\s*/g, '$1').trim());
    out.push({ prelude: m[1].replace(/\s+/g, ' '), rules, texts });
  }
  return out;
}
const QUERIES = containerRules(PLAIN);

/** "name (a) or (b)" into the name and the parts, split at the top level. */
function splitQuery(prelude) {
  const name = /^([a-z][\w-]*)\s+\(/.exec(prelude)?.[1] ?? null;
  const rest = name ? prelude.slice(name.length).trim() : prelude;
  const parts = [];
  const joins = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < rest.length; i += 1) {
    const c = rest[i];
    if (c === '(') depth += 1;
    if (c === ')') depth -= 1;
    const join = depth === 0 && /^ (or|and) /.exec(rest.slice(i));
    if (join) {
      parts.push(cur.trim());
      joins.push(join[1]);
      cur = '';
      i += join[0].length - 1;
      continue;
    }
    cur += c;
  }
  parts.push(cur.trim());
  return { name, parts, joins };
}

/** A length in px, from calc(), clamp(), min(), max(), + - * / and em, px. */
function lengthPx(src, em) {
  const toks = src.match(/[a-z]+\(|[\d.]+(?:em|px)?|[-+*/(),]/g);
  assert.equal(toks.join(''), src.replace(/\s+/g, ''), `only calc() maths, em and px: ${src}`);
  let i = 0;
  const peek = () => toks[i];
  const next = () => toks[i++];
  const factor = () => {
    const t = next();
    if (t === '(') {
      const v = sum();
      assert.equal(next(), ')');
      return v;
    }
    if (t.endsWith('(')) {
      const a = [sum()];
      while (peek() === ',') {
        next();
        a.push(sum());
      }
      assert.equal(next(), ')');
      if (t === 'calc(') return a[0];
      if (t === 'clamp(') return Math.max(a[0], Math.min(a[1], a[2]));
      if (t === 'min(') return Math.min(...a);
      if (t === 'max(') return Math.max(...a);
      throw new Error(`unknown function ${t}`);
    }
    const m = /^([\d.]+)(em|px)?$/.exec(t);
    assert.ok(m, t);
    return m[2] === 'em' ? Number(m[1]) * em : Number(m[1]);
  };
  const product = () => {
    let v = factor();
    while (peek() === '*' || peek() === '/') v = next() === '*' ? v * factor() : v / factor();
    return v;
  };
  const sum = () => {
    let v = product();
    while (peek() === '+' || peek() === '-') v = next() === '+' ? v + product() : v - product();
    return v;
  };
  const v = sum();
  assert.equal(i, toks.length, src);
  return v;
}

/** Whether a query is on for a sheet W px wide with its text at R px. */
function queryOn(prelude, W, R) {
  const { parts, joins } = splitQuery(prelude);
  const each = parts.map((p) => {
    const m = /^\(width < (.+)\)$/.exec(p);
    assert.ok(m, `a (width < length) part: ${p}`);
    return W < lengthPx(m[1], R);
  });
  return joins.every((j) => j === 'or') ? each.some(Boolean) : each.every(Boolean);
}

// The large-text layout is on when any of the sheet's queries is (since
// f7007eb two: T41's rule and the calc() one, with the same rules inside).
const T41 = 'sheet (width < 15em)';
const on = (W, R) => QUERIES.some((q) => queryOn(q.prelude, W, R));
const onT41 = (W, R) => queryOn(T41, W, R);
/** The switch: the narrowest sheet, in px, where onAt(W) is off. */
const switchBy = (onAt, R) => {
  let lo = 0;
  let hi = 100 * R;
  for (let k = 0; k < 80; k += 1) {
    const mid = (lo + hi) / 2;
    if (onAt(mid)) lo = mid;
    else hi = mid;
  }
  return hi;
};
/** Where any of the preludes is on (Chromium's own reading of them). */
const switchOf = (preludes, R) => switchBy((W) => preludes.some((p) => queryOn(p, W, R)), R);
const switchPx = (R) => switchBy((W) => on(W, R), R);

// The sheet on a phone (below 40em): the screen less two 1.25rem gutters,
// both in Chromium's 1/64 px layout units.
const GUTTER_REM = Number(/--gutter:\s*([\d.]+)rem/.exec(PLAIN)[1]);
const lu = (x) => Math.round(x * 64) / 64;
const sheetPx = (V, R) => lu(V - 2 * lu(GUTTER_REM * R));
const steps = (a, b, s) => Array.from({ length: Math.floor((b - a) / s + 1e-9) + 1 }, (_, i) => Math.round((a + i * s) * 1000) / 1000);
const R_OF = (pct) => 16 * pct / 100;

// ==========================================================================
// What the run in Chromium found (tests/large-text-t43-tester.cjs).
// points: width and size points per language and font. past: points where
// a card (a child of .sheet) ran more than 0.01 px past the page's content
// edge, and the most, in px. on: points with the query on, per state.
// inCard: the furthest anything in a card (element or line of text) ran
// past the card's text area, px. sideways: points where the page scrolled
// sideways.
// ==========================================================================
const MEASURED = {
  browser: 'Chromium 158.0.8127.88',
  fonts: { 'en fallback': 'Inter SemiBold', 'en wider': 'DejaVu Sans', 'th fallback': 'Loma', 'th wider': 'Loma' },
  // --mode grid: 320, 360, 414 px; 100 to 200 % (root font size, 1 %
  // steps); every setup, boxes blank and filled (8 states).
  grid: {
    points: 2424,
    states: 8,
    before: { on: 211, past: { 'en fallback': [8, 0.234], 'en wider': [72, 7.953], 'th fallback': [0, 0], 'th wider': [0, 0] }, pastAt: { 'en fallback': ['320/114'], 'en wider': ['320/112', '320/113', '320/114', '360/126', '360/127', '360/128', '414/145', '414/146', '414/147'] } },
    after: { on: 232, past: { 'en fallback': [0, 0], 'en wider': [0, 0], 'th fallback': [0, 0], 'th wider': [0, 0] }, inCard: 0.029, sideways: 0 },
  },
  // --mode edge: 300 to 480 px (2 px steps), every 0.1 % that makes the
  // sheet 14.9em to 16.1em; three-vessel, filled. on: of all points (the
  // model is within 6: layout rounding right at the switch).
  edge: {
    points: 8224,
    before: { on: 727, past: { 'en fallback': [261, 1.031], 'en wider': [3127, 11.625], 'th fallback': [0, 0], 'th wider': [0, 0] } },
    after: { on: 7573, past: { 'en fallback': [0, 0], 'en wider': [0, 0], 'th fallback': [0, 0], 'th wider': [0, 0] }, inCard: 0.031, sideways: 0 },
  },
  // --mode browser: Page.setFontSizes 16 to 32 px. grid: 320, 360, 414 px,
  // 8 states (408 points); fine: 280 to 480 px (1 px), three-vessel, filled
  // (3417 points). Above 16 px nothing ran past after T43; the points past
  // are all at 16 px (100 %), the same as before (MEASURED.at100).
  browserText: {
    grid: {
      points: 408,
      before: { on: 35, past: { 'en fallback': [0, 0], 'en wider': [8, 3.438], 'th fallback': [0, 0], 'th wider': [0, 0] } },
      after: { on: 38, past: { 'en fallback': [0, 0], 'en wider': [0, 0], 'th fallback': [0, 0], 'th wider': [0, 0] } },
    },
    fine: {
      points: 3417,
      before: { on: 2163, past: { 'en fallback': [14, 1.203], 'en wider': [116, 11.297], 'th fallback': [0, 0], 'th wider': [0, 0] }, pastAbove16: { 'en fallback': 12, 'en wider': 108 } },
      after: { on: 2386, past: { 'en fallback': [2, 1.203], 'en wider': [8, 7.719], 'th fallback': [0, 0], 'th wider': [0, 0] }, pastAbove16: { 'en fallback': 0, 'en wider': 0 } },
      sideways: 0,
    },
  },
  // --mode ramp: 280 to 330 px (1 px), 99.5 to 101.5 % in 0.05 % steps;
  // three-vessel, filled. 2091 points.
  ramp: {
    points: 2091,
    before: { on: 80, past: { 'en fallback': 43, 'en wider': 312, 'th fallback': 0, 'th wider': 0 } },
    after: {
      on: 409,
      past: { 'en fallback': 10, 'en wider': 116, 'th fallback': 0, 'th wider': 0 },
      // Every point above 100 % still past after T43 (width/size: px).
      above100: {
        'en fallback': ['281/100.05:0.281'],
        'en wider': [
          '281/100.05:6.797', '282/100.05:5.797', '282/100.1:5.938', '283/100.05:4.797', '283/100.1:4.938', '283/100.15:5.063',
          '284/100.05:3.797', '284/100.1:3.938', '284/100.15:4.063', '284/100.2:4.219', '285/100.05:2.797', '285/100.1:2.938',
          '285/100.15:3.063', '285/100.2:3.219', '285/100.25:3.375', '286/100.05:1.797', '286/100.1:1.938', '286/100.15:2.063',
          '286/100.2:2.219', '286/100.25:2.375', '286/100.3:2.484', '287/100.05:0.797', '287/100.1:0.938', '287/100.15:1.063',
          '287/100.2:1.219', '287/100.25:1.375', '287/100.3:1.484', '287/100.35:1.594', '288/100.15:0.063', '288/100.2:0.219',
          '288/100.25:0.375', '288/100.3:0.484', '288/100.35:0.594', '288/100.4:0.797',
        ],
      },
    },
  },
  // At exactly 100 % (any of the runs), before and after alike.
  at100: { 'en fallback': ['280:1.203', '281:0.203'], 'en wider': ['280:7.719', '281:6.719', '282:5.719', '283:4.719', '284:3.719', '285:2.719', '286:1.719', '287:0.719'] },
  // What the T35 batch card needed across, in em of its text, less its 2px
  // of border: (sheet + overhang - 2) / em at every point it ran past.
  need: { 'en fallback': [14.9427, 14.9505], 'en wider': [15.3502, 15.358] },
  // --mode zoom: CSS zoom on the root at 100.5, 101, 110, 125, 150, 175,
  // 200 %, 100 % text, widths that make the sheet 235 to 262 CSS px;
  // three-vessel, filled; both languages and fonts. The query and every
  // card's box, 56d1509 against 693ab6a.
  zoom: { points: 1092, differ: 0, queryNotAt15em: 0, past: { before: [196, 15.438], after: [196, 15.438] }, sideways: 0 },
  // --mode normal: 100 % text, every element's box, 280 to 480 px (1 px)
  // and 488 to 1280 px (8 px), 56d1509 against 693ab6a. The brew day pages
  // in every setup, blank and filled, both fonts (16 states each); the
  // other 14 pages as they load.
  normal: { pages: 16, widths: 301, states: 46, compared: 13846, boxes: 4516806, differ: 0, sideways: 0 },
  // The T40 tester's print grid (brew-day-t40-tester-print.cjs: 2 languages,
  // 4 setups, 4 fills, A4 and Letter, 100 to 200 %) on both, compared with
  // brew-day-t44-tester-print.cjs --compare ("1248 the same"), and every
  // fact it keeps per printout (pages, heading page, run-on, ruled lines'
  // page, problems) matched case by case.
  print: { printouts: 1248, problems: { before: 0, after: 0 }, different: 0, factsDifferent: 0 },
  // --mode query (review 2, on f7007eb): the queries in a bare page, against
  // the model, at 11 text sizes (12 to 32 px) and widths around each switch
  // (175 points each). Each variant is one or more rules marking the same
  // child; kept: rules Chromium kept, of rules. wrong: points where Chromium
  // differs from the model. Where the calc() can't be read the model is
  // T41's 15em (what the site.css comment says happens).
  query: {
    // Chromium's conditionText for each @container rule in site.css.
    conditionTexts: ['sheet (width < 15em)', 'sheet (width < calc(15em + clamp(0px, 100em - 1600px, 1em)))'],
    rulesInside: [8, 8],
    // The rules inside, as Chromium serialises them, the same in both.
    insideSame: true,
    variants: {
      // site.css's rules (two since f7007eb).
      site: { rules: 2, kept: 2, wrong: 0 },
      calcOnly: { rules: 1, kept: 1, wrong: 0 },
      t41: { rules: 1, kept: 1, wrong: 0 },
      // site.css's two rules with the calc() rule unreadable: "kalc(",
      // "klamp(", "(wydth <", "(width < 15em +)", and a prelude so wrong
      // the rule is dropped. T41's switch every time.
      twoNoCalc: { rules: 2, kept: 2, wrong: 0 },
      twoNoClamp: { rules: 2, kept: 2, wrong: 0 },
      twoBadFeature: { rules: 2, kept: 2, wrong: 0 },
      twoBadTokens: { rules: 2, kept: 2, wrong: 0 },
      twoDropped: { rules: 2, kept: 1, wrong: 0 },
      // 693ab6a's one query, and review 1's variants of it (the same counts
      // as in review 1): any part it can't read and the rule never matches.
      one: { rules: 1, kept: 1, wrong: 0 },
      orTrue: { rules: 1, kept: 1, wrong: 0 },
      noCalc: { rules: 1, kept: 1, wrong: 36, onWhereModelOff: 0 },
      noClamp: { rules: 1, kept: 1, wrong: 36, onWhereModelOff: 0 },
      badFeature: { rules: 1, kept: 1, wrong: 36, onWhereModelOff: 0 },
      badTokens: { rules: 1, kept: 1, wrong: 36, onWhereModelOff: 0 },
      unknownFirst: { rules: 1, kept: 1, wrong: 36, onWhereModelOff: 0 },
      noOr: { rules: 1, kept: 0, wrong: 0 },
    },
    // Points (of 175) where T41's 15em alone is on: all 36 are off when the
    // rule has a part Chromium can't read.
    t41On: 36,
  },
  // Review 2: --mode grid on copies of f7007eb's docs/ with the calc() rule
  // made unreadable ("kalc(", "klamp(", "(wydth <", "(width < 15em +)"),
  // the ticket's whole grid (8 states). on: points with the large-text
  // layout on; past: points with a card past the content edge. All four
  // gave every number of the 56d1509 run (MEASURED.grid.before), point for
  // point: T41's layout, as it was before T43.
  fallback: Object.fromEntries(['kalc', 'klamp', 'wydth', 'badTokens'].map((k) => [k, {
    'en fallback': { on: 1688, past: 8 }, 'en wider': { on: 1688, past: 72 }, 'th fallback': { on: 1688, past: 0 }, 'th wider': { on: 1688, past: 0 },
  }])),
  // Review 2: runs repeated on f7007eb (two rules), each set beside the
  // same run on 693ab6a (one query) above. same: every number the run keeps
  // (per language and font: points, on, cards past and where, the most past,
  // inside cards, sideways, the worst points) is equal. Not repeated, as the
  // CSS is the same for a browser that reads both rules and the runs below
  // were the same: edge, ramp, zoom.
  review2: {
    commit: 'f7007eb',
    grid: { points: 2424, on: 1856, past: 0, same: true },
    browserText: { grid: { on: 304, same: true }, fine: { on: 2386, same: true } },
    normal: { pages: 16, widths: 301, states: 46, compared: 13846, boxes: 4516806, differ: 0, sideways: 0 },
    // brew-day-t40-tester-print.cjs on f7007eb; before: the 56d1509 run of
    // review 1. --compare "1248 the same"; facts matched by case key.
    print: { printouts: 1248, problems: { before: 0, after: 0 }, different: 0, factsDifferent: 0 },
  },
  // T45 (the T45 builder, 4 Dec 2026, same browser): --mode ramp again, on
  // a git archive 588c93c docs copy (before T45) and on T45's docs/. past:
  // points with a card past the content edge; above100: the points above
  // 100 % still past, as in ramp.after. samePoints: before T45 every point
  // past and how far were those of at100 and ramp.after.above100 above.
  // at100: points at exactly 100 % with a card past, in this run and in the
  // T45 builder's runs at 100 % (every setup, blank and filled; root size,
  // the browser's own text size at 16 px, and page zoom leaving 279 to 291
  // CSS px; large-text-t45.test.js).
  t45: {
    ramp: {
      points: 2091,
      before: { on: 409, past: { 'en fallback': 10, 'en wider': 116, 'th fallback': 0, 'th wider': 0 }, samePoints: true },
      on: 409,
      past: { 'en fallback': 0, 'en wider': 0, 'th fallback': 0, 'th wider': 0 },
      above100: { 'en fallback': [], 'en wider': [] },
      inCard: 0.031,
      sideways: 0,
    },
    at100: { 'en fallback': [], 'en wider': [] },
  },
};

const LANG_FONTS = ['en fallback', 'en wider', 'th fallback', 'th wider'];

// ==========================================================================
describe('T43 tester: the query, worked out from site.css', () => {
  test('every container query in site.css is on the sheet, made of (width < length) parts joined by "or", and holds the same eight rules, declaration for declaration', () => {
    assert.ok(QUERIES.length >= 1);
    for (const q of QUERIES) {
      const { name, parts, joins } = splitQuery(q.prelude);
      assert.equal(name, 'sheet', q.prelude);
      assert.ok(joins.every((j) => j === 'or'), q.prelude);
      for (const p of parts) assert.match(p, /^\(width < .+\)$/);
      assert.equal(q.rules.length, 8, q.prelude);
      assert.deepEqual(q.rules, QUERIES[0].rules);
      assert.deepEqual(q.texts, QUERIES[0].texts, q.prelude);
    }
    // The model reads T41's query too.
    assert.equal(onT41(239.98, 16), true);
    assert.equal(onT41(240, 16), false);
  });

  test('at 100 % text (16px) the switch is exactly 15em (240 px), T41\'s, so the query is on at no sheet width where it was off', () => {
    assert.equal(switchPx(16), 240);
    for (let W = 200; W <= 1600; W += 1 / 64) assert.equal(on(W, 16), onT41(W, 16), `${W} px`);
  });

  test('below 100 % text the switch is T41\'s 15em', () => {
    for (let R = 8; R < 16; R += 0.01) {
      assert.equal(on(15 * R, R), false, `${R} px`);
      assert.equal(on(15 * R - 1 / 64, R), true, `${R} px`);
    }
  });

  test('from 101.01 % text (16 x 100 / 99 px) up the switch is 16em, more than the English batch card needs with a font wider than Manrope', () => {
    for (const R of [1600 / 99, ...steps(101.5, 400, 0.5).map(R_OF)]) {
      assert.equal(on(16 * R - 1e-6, R), true, `${R} px`);
      assert.equal(on(16 * R, R), false, `${R} px`);
    }
    // At 101 % itself it is 15.99em (100 x 0.16 px = 16 px of the 16.16).
    assert.ok(Math.abs(switchPx(R_OF(101)) / R_OF(101) - 15.99) < 0.001);
    assert.ok(15.99 > MEASURED.need['en wider'][1] + 2 / R_OF(101));
  });

  test('between 100 % and 101 % the switch rises from 15em to 16em, and is never outside them', () => {
    let last = 0;
    for (let R = 16; R <= R_OF(101); R += 0.001) {
      const em = switchPx(R) / R;
      assert.ok(em >= 15 - 1e-9 && em <= 16 + 1e-9, `${R} px: ${em}em`);
      assert.ok(em >= last - 1e-9, `${R} px: ${em}em after ${last}em`);
      last = em;
    }
  });

  test('on the ticket\'s grid (320, 360, 414 px; 100 to 200 % in 1 % steps) the query is on at the same number of points as in Chromium, 21 more than T41\'s', () => {
    const points = [320, 360, 414].flatMap((V) => steps(100, 200, 1).map((pct) => [V, R_OF(pct)]));
    const count = (f) => points.filter(([V, R]) => f(sheetPx(V, R), R)).length;
    assert.equal(count(on), MEASURED.grid.after.on);
    assert.equal(count(onT41), MEASURED.grid.before.on);
    assert.equal(MEASURED.grid.after.on - MEASURED.grid.before.on, 21);
    for (const k of LANG_FONTS) assert.equal(MEASURED.grid.points, MEASURED.grid.states * points.length, k);
  });

  test('with the browser\'s own text size (16 to 32 px) the query is on at the same number of points as in Chromium, on 320, 360, 414 px and on every width 280 to 480 px', () => {
    const count = (widths, f) => widths.flatMap((V) => steps(16, 32, 1).map((R) => [V, R])).filter(([V, R]) => f(sheetPx(V, R), R)).length;
    assert.equal(count([320, 360, 414], on), MEASURED.browserText.grid.after.on);
    assert.equal(count([320, 360, 414], onT41), MEASURED.browserText.grid.before.on);
    assert.equal(count(steps(280, 480, 1), on), MEASURED.browserText.fine.after.on);
    assert.equal(count(steps(280, 480, 1), onT41), MEASURED.browserText.fine.before.on);
  });

  test('near 100 % (99.5 to 101.5 % in 0.05 % steps, 280 to 330 px) the query is on at the same number of points as in Chromium', () => {
    const points = steps(280, 330, 1).flatMap((V) => steps(99.5, 101.5, 0.05).map((pct) => [V, R_OF(pct)]));
    assert.equal(points.length, MEASURED.ramp.points);
    assert.equal(points.filter(([V, R]) => on(sheetPx(V, R), R)).length, MEASURED.ramp.after.on);
    assert.equal(points.filter(([V, R]) => onT41(sheetPx(V, R), R)).length, MEASURED.ramp.before.on);
  });

  test('around the switch in 0.1 % steps the query is on within a few points of Chromium (layout rounding right at the switch)', () => {
    const points = steps(300, 480, 2).flatMap((V) => steps(100, 200, 0.1)
      .filter((pct) => V / R_OF(pct) - 2.5 >= 14.9 && V / R_OF(pct) - 2.5 <= 16.1).map((pct) => [V, R_OF(pct)]));
    assert.equal(points.length, MEASURED.edge.points);
    const after = points.filter(([V, R]) => on(sheetPx(V, R), R)).length;
    const before = points.filter(([V, R]) => onT41(sheetPx(V, R), R)).length;
    assert.ok(Math.abs(after - MEASURED.edge.after.on) <= 10, `${after} against ${MEASURED.edge.after.on}`);
    assert.ok(Math.abs(before - MEASURED.edge.before.on) <= 10, `${before} against ${MEASURED.edge.before.on}`);
  });

  test('from 101 % to 200 % (1 % steps), on 320, 360 and 414 px, wherever the query is off the sheet is wider than the English batch card needed in Chromium, with either font', () => {
    let off = 0;
    for (const V of [320, 360, 414]) {
      for (const pct of steps(101, 200, 1)) {
        const R = R_OF(pct);
        if (on(sheetPx(V, R), R)) continue;
        off += 1;
        for (const k of ['en fallback', 'en wider']) {
          const need = MEASURED.need[k][1] * R + 2;
          assert.ok(sheetPx(V, R) >= need, `${k}, ${V} px at ${pct} %: sheet ${sheetPx(V, R)} px, needs ${need}`);
        }
      }
    }
    assert.ok(off > 0);
  });
});

// ==========================================================================
describe('T43 tester: what the query can reach', () => {
  test('only the two brew day pages have a .sheet, the container the query names, so no other page can change', () => {
    const withSheet = PAGES.filter((p) => [...html(p).matchAll(/\bclass="([^"]*)"/g)].some((m) => m[1].split(/\s+/).includes('sheet')));
    assert.deepEqual(withSheet, ['brew-day.html', 'th/brew-day.html']);
    assert.equal(PAGES.length, 16);
  });

  test('the batch card\'s brew date row is the one measured: first in the sheet, labelled "Brew date" and "วันที่ต้ม", with the 10rem date box', () => {
    for (const [p, label] of [['brew-day.html', 'Brew date'], ['th/brew-day.html', 'วันที่ต้ม']]) {
      const sheet = html(p).split('<div class="sheet" id="sheet">')[1];
      assert.ok(sheet, p);
      const first = sheet.split('</section>')[0];
      assert.match(first, /id="batch-heading"/);
      assert.equal(/<label for="brew-date">([^<]*)<\/label>/.exec(first)?.[1], label, p);
      assert.match(first, /<input type="text" id="brew-date" class="log-field__input--date"/);
    }
    assert.match(PLAIN, /\.log-field input\.log-field__input--date\s*\{\s*width:\s*10rem;\s*\}/);
  });
});

// ==========================================================================
describe('T43 tester: measured in Chromium, 56d1509 against 693ab6a and f7007eb', () => {
  test('on the ticket\'s grid no card runs past the page\'s content edge after T43, in English or Thai, with either font, in any setup, blank or filled; before, the English batch card did', () => {
    for (const k of LANG_FONTS) assert.deepEqual(MEASURED.grid.after.past[k], [0, 0], k);
    assert.ok(MEASURED.grid.before.past['en fallback'][0] > 0 && MEASURED.grid.before.past['en wider'][1] > 7);
    // Before, only at the 21 points the query now covers.
    const added = new Set([320, 360, 414].flatMap((V) => steps(100, 200, 1).filter((pct) => on(sheetPx(V, R_OF(pct)), R_OF(pct)) && !onT41(sheetPx(V, R_OF(pct)), R_OF(pct))).map((pct) => `${V}/${pct}`)));
    for (const k of ['en fallback', 'en wider']) for (const at of MEASURED.grid.before.pastAt[k]) assert.ok(added.has(at), `${k} ${at}`);
  });

  test('around the switch (sheet 14.9em to 16.1em, 0.1 % steps, 300 to 480 px) no card runs past after T43; before, the English batch card ran up to 11.6 px past', () => {
    for (const k of LANG_FONTS) assert.deepEqual(MEASURED.edge.after.past[k], [0, 0], k);
    assert.ok(MEASURED.edge.before.past['en wider'][1] > 11);
    assert.deepEqual(MEASURED.edge.before.past['th wider'], [0, 0]);
  });

  test('with the browser\'s own text size above 16 px no card runs past after T43, on 320, 360, 414 px and every width 280 to 480 px', () => {
    for (const k of LANG_FONTS) assert.deepEqual(MEASURED.browserText.grid.after.past[k], [0, 0], k);
    for (const k of ['en fallback', 'en wider']) {
      assert.equal(MEASURED.browserText.fine.after.pastAbove16[k], 0, k);
      assert.ok(MEASURED.browserText.fine.before.pastAbove16[k] > 0, k);
    }
  });

  test('no page scrolled sideways in any run', () => {
    assert.equal(MEASURED.grid.after.sideways, 0);
    assert.equal(MEASURED.edge.after.sideways, 0);
    assert.equal(MEASURED.browserText.fine.sideways, 0);
    assert.equal(MEASURED.zoom.sideways, 0);
    assert.equal(MEASURED.normal.sideways, 0);
  });

  test('nothing inside a card runs past the card\'s text area by more than layout rounding (0.05 px)', () => {
    assert.ok(MEASURED.grid.after.inCard < 0.05);
    assert.ok(MEASURED.edge.after.inCard < 0.05);
  });

  test('with page zoom at 100 % text the query stays at 15em and every card is where it was at 56d1509', () => {
    assert.ok(MEASURED.zoom.points > 1000);
    assert.equal(MEASURED.zoom.differ, 0);
    assert.equal(MEASURED.zoom.queryNotAt15em, 0);
    assert.deepEqual(MEASURED.zoom.past.after, MEASURED.zoom.past.before);
  });

  test('at 100 % every element on all 16 pages is where it was at 56d1509, 280 to 1280 px', () => {
    assert.equal(MEASURED.normal.pages, 16);
    assert.ok(MEASURED.normal.compared > 10000, `${MEASURED.normal.compared}`);
    assert.equal(MEASURED.normal.differ, 0);
    assert.equal(MEASURED.normal.sideways, 0);
  });

  test('the brew day printouts are the same as at 56d1509', () => {
    assert.ok(MEASURED.print.printouts > 1000, `${MEASURED.print.printouts}`);
    assert.equal(MEASURED.print.different, 0);
    assert.equal(MEASURED.print.factsDifferent, 0);
    assert.equal(MEASURED.print.problems.after, MEASURED.print.problems.before);
  });

  test('after review 1 (f7007eb, two rules) Chromium gives what it gave at 693ab6a (one query): the ticket\'s grid, the browser\'s own text size, every page at 100 %, and print', () => {
    const r = MEASURED.review2;
    assert.equal(r.grid.same, true);
    assert.equal(r.grid.points, MEASURED.grid.points);
    assert.equal(r.grid.on, MEASURED.grid.after.on * MEASURED.grid.states);
    assert.equal(r.grid.past, 0);
    for (const k of ['grid', 'fine']) assert.equal(r.browserText[k].same, true, k);
    assert.equal(r.browserText.grid.on, MEASURED.browserText.grid.after.on * MEASURED.grid.states);
    assert.equal(r.browserText.fine.on, MEASURED.browserText.fine.after.on);
    assert.deepEqual(r.normal, MEASURED.normal);
    assert.deepEqual(r.print, MEASURED.print);
  });

  test('Chromium keeps both queries with their eight rules each, and its own reading of them switches where site.css\'s does at every text size', () => {
    assert.equal(MEASURED.query.conditionTexts.length, QUERIES.length);
    assert.deepEqual(MEASURED.query.rulesInside, QUERIES.map((q) => q.rules.length));
    assert.equal(MEASURED.query.insideSame, true);
    for (let R = 8; R <= 64; R += 0.01) {
      const [a, b] = [switchOf(MEASURED.query.conditionTexts, R), switchPx(R)];
      assert.ok(Math.abs(a - b) < 1e-6, `${R} px: ${a} against ${b}`);
    }
    assert.deepEqual(MEASURED.query.variants.site, { rules: QUERIES.length, kept: QUERIES.length, wrong: 0 });
    for (const k of ['calcOnly', 't41', 'one', 'orTrue']) assert.deepEqual(MEASURED.query.variants[k], { rules: 1, kept: 1, wrong: 0 }, k);
  });

  test('in Chromium a container query with a part it can\'t read is kept but never matches, even where the other part of its "or" is true', () => {
    for (const k of ['noCalc', 'noClamp', 'badFeature', 'badTokens', 'unknownFirst']) {
      const v = MEASURED.query.variants[k];
      assert.equal(v.kept, 1, k);
      assert.equal(v.wrong, MEASURED.query.t41On, `${k}: off at every point where 15em alone is on`);
      assert.equal(v.onWhereModelOff, 0, k);
    }
    assert.equal(MEASURED.query.variants.noOr.kept, 0, 'a prelude it can\'t read at all is dropped');
  });
});

// ==========================================================================
describe('T43 tester: left over, outside the ticket\'s done-when', () => {
  // Was a todo until T43 review 2: at 693ab6a the one query's "(width <
  // 15em) or" never matched in a browser that can't read the calc(), so the
  // large-text layout was lost there. f7007eb gives the calc() a rule of its
  // own and keeps T41's rule as it was.
  test('in a browser that can\'t read the calc() part, the large-text layout still switches on at T41\'s 15em', () => {
    // Such a browser reads only the queries with no function in them; the
    // others never match (MEASURED.query). All eight rules must apply
    // wherever T41's query is on, and only there.
    const readable = QUERIES.filter((q) => !/[a-z]+\(/.test(q.prelude));
    assert.ok(readable.length >= 1);
    for (const R of [8, 12, R_OF(99), 16, R_OF(100.5), R_OF(101), R_OF(150), R_OF(200), 64]) {
      const W = switchBy((w) => readable.some((q) => queryOn(q.prelude, w, R)), R);
      assert.ok(Math.abs(W - 15 * R) < 1e-6, `${R} px: switches at ${W / R}em`);
    }
    for (const V of [320, 360, 414]) {
      for (const pct of steps(100, 200, 1)) {
        const R = R_OF(pct);
        const applied = readable.filter((q) => queryOn(q.prelude, sheetPx(V, R), R)).flatMap((q) => q.texts);
        assert.equal(applied.length, onT41(sheetPx(V, R), R) ? 8 : 0, `${V} px at ${pct} %`);
        if (applied.length) assert.deepEqual(applied, QUERIES[0].texts);
      }
    }
    // Chromium, with the calc() rule made unreadable five ways in a bare
    // page: T41's switch at every point.
    for (const k of ['twoNoCalc', 'twoNoClamp', 'twoBadFeature', 'twoBadTokens', 'twoDropped']) {
      assert.equal(MEASURED.query.variants[k].wrong, 0, k);
    }
    // And on the brew day sheet, four ways, on the ticket's grid: on at
    // T41's points in every state, so the cards are where they were at
    // 56d1509 (the batch card runs past only where it did then).
    const points = [320, 360, 414].flatMap((V) => steps(100, 200, 1).map((pct) => [V, R_OF(pct)]));
    const t41Points = points.filter(([V, R]) => onT41(sheetPx(V, R), R)).length;
    for (const [k, f] of Object.entries(MEASURED.fallback)) {
      for (const lf of LANG_FONTS) {
        assert.equal(f[lf].on, t41Points * MEASURED.grid.states, `${k} ${lf}`);
        assert.equal(f[lf].past, MEASURED.grid.before.past[lf][0], `${k} ${lf}`);
      }
    }
  });

  // Was a todo until T45: not met, before or after T43 (outside T43's
  // ticket: its widths were 320, 360 and 414 px and its sizes 1 % steps).
  // The sheet is 15em to 15.4em there, the query is off, and the T35 brew
  // date row needs 14.95em + 2 px (Inter) or 15.36em + 2 px (DejaVu Sans):
  // up to 1.2 px past with the fallback font, 7.7 px with DejaVu Sans, also
  // with page zoom wherever the zoomed screen is 280 to 288 CSS px wide
  // (MEASURED.at100, MEASURED.ramp.after.above100). T45 lets the brew date
  // box go under its label where the two don't fit side by side (screen
  // only, no query); this run again on T45's docs/ is MEASURED.t45.
  test('at 100 % (and up to 100.4 %) on 280 to 288 px, the English batch card stays inside the page\'s content edge', () => {
    const t = MEASURED.t45;
    for (const k of ['en fallback', 'en wider']) {
      assert.deepEqual(t.at100[k], [], `${k} at 100 %: ${t.at100[k].join(' ')}`);
      assert.deepEqual(t.ramp.above100[k], [], `${k} just above 100 %`);
    }
    for (const k of LANG_FONTS) assert.equal(t.ramp.past[k], 0, k);
    assert.ok(t.ramp.inCard < 0.05);
    assert.equal(t.ramp.sideways, 0);
    // The same points as the T43 run, with the query on at the same ones;
    // and before T45 the run found what it found after T43.
    assert.equal(t.ramp.points, MEASURED.ramp.points);
    assert.equal(t.ramp.on, MEASURED.ramp.after.on);
    assert.deepEqual(t.ramp.before, { on: MEASURED.ramp.after.on, past: MEASURED.ramp.after.past, samePoints: true });
  });
});
