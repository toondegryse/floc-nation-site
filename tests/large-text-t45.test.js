// Tests for T45: the brew day sheet's "The batch" card fits on 280 to 288 px
// screens and zoomed phones (docs/css/site.css only; no page changed).
//
// The cause: out of the large-text layout (T41, T43), the brew date row is
// the label's first word, a 0.5rem gap and the 10rem box side by side, in a
// card with 1rem padding and a 1px border each side: 14.95em + 2px with the
// fallback font (Inter) and 15.36em + 2px with DejaVu Sans, wider than
// Manrope. At 100 % text the large-text layout switches on below 15em, and
// on a 280 to 288 px screen the sheet is 15em to 15.5em, so the English
// card grew past the page's right edge: up to 1.2 px, 7.7 px with DejaVu
// Sans. The sheet is a grid with one column, so every card grew with it.
// Page zoom gives the same: a 430 px phone at 150 % is about 287 CSS px.
//
// Moving the switch at 100 % (to 15.5em or 16em) would have fixed it too,
// but T41 and T43 keep it at exactly 15em at 100 % (their tests check that
// the query is on at no width at 100 % where it was off before), and a
// browser that can't read the calc() would have kept the bug.
//
// The fix: on screen, a label and its box directly in a row (Brew date,
// Batch size, Boil length; not Recipe, whose box grows) may wrap:
//   @media screen {
//     :where(.log-row > .log-field:not(.log-field--grow)) { flex-wrap: wrap; }
//     :where(.log-row > .log-field:not(.log-field--grow)) > label { flex: 1 1 0; }
//   }
// The label's flex-basis of 0 makes the browser start a new line only when
// the label's longest word, the gap and the box don't fit beside each other;
// when they fit, the label grows into the room the box leaves, which is the
// width it had before (it shrank into that room from its full width). So
// the box goes under its label exactly where the card ran past, and nowhere
// else. No query and no calc(), so it works with any font, at any text size
// and in a browser that can't read the T43 calc(). :where() gives the label
// rule no weight, so in the large-text layout the query's flex-basis: 100%
// still wins and that layout doesn't change. Both rules sit behind the same
// :where(), so a browser that can't read it drops both and keeps the row as
// it was (the wrap alone, with the label's full width as its basis, would
// put the box under "Brew date" on screens up to about 320 px). Screen
// only: the printout is left as it was.
//
// npm test has no browser, so these tests pin the two rules, check what they
// can reach in both brew day pages, work out from the CSS values where the
// row wraps (with the word widths measured in Chromium), and record the
// run in Chromium (MEASURED below).
//
// Node's built-in runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const DOCS = new URL('../docs/', import.meta.url);
const CSS = readFileSync(new URL('css/site.css', DOCS), 'utf8');
const html = (p) => readFileSync(new URL(p, DOCS), 'utf8');

// --------------------------------------------------------------------------
// A small CSS reader: every innermost rule with its selectors, declarations
// (the last one wins) and the at-rules around it.
// --------------------------------------------------------------------------
function parseRules(css) {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  const stack = [];
  let buf = '';
  for (const ch of plain) {
    if (ch === '{') {
      if (stack.length) stack.at(-1).nested = true;
      stack.push({ prelude: buf.trim().replace(/\s+/g, ' '), nested: false });
      buf = '';
    } else if (ch === '}') {
      const block = stack.pop();
      if (!block.nested && !block.prelude.startsWith('@')) {
        const decls = {};
        for (const part of buf.split(';')) {
          const at = part.indexOf(':');
          if (at > 0) decls[part.slice(0, at).trim()] = part.slice(at + 1).trim().replace(/\s+/g, ' ');
        }
        rules.push({ selectors: block.prelude.split(',').map((s) => s.trim()), decls, within: stack.map((s) => s.prelude) });
      }
      buf = '';
    } else if (ch === ';' && stack.length === 0) {
      buf = '';
    } else {
      buf += ch;
    }
  }
  return rules;
}

const RULES = parseRules(CSS);
const top = (selector, prop) => RULES.filter((r) => r.within.length === 0 && r.selectors.includes(selector))
  .map((r) => r.decls[prop]).filter((v) => v !== undefined).at(-1);
const rem = (v) => {
  const m = /^([\d.]+)rem$/.exec(v ?? '');
  assert.ok(m, `a rem value: ${v}`);
  return Number(m[1]);
};
const SPACE = (n) => rem(top(':root', `--space-${n}`));
const spaceVar = (v) => v.replace(/^var\(--space-(\d)\)$/, (_, n) => `${SPACE(n)}rem`);

const WRAP = ':where(.log-row > .log-field:not(.log-field--grow))';
const LABEL = ':where(.log-row > .log-field:not(.log-field--grow)) > label';
const T45 = RULES.filter((r) => r.selectors.some((s) => s.includes('log-field')) && r.within.some((w) => w === '@media screen'));
const QUERY_LABEL = '.log-row > .log-field > label';
const inQuery = (r) => r.within.some((w) => w.startsWith('@container'));

/** Specificity as [ids, classes and the like, tags]: :where() adds nothing,
 * :not(), :is() and :has() add their argument's. Enough for these rules. */
function specificity(sel) {
  const s = [0, 0, 0];
  let i = 0;
  const add = (t) => t.forEach((n, k) => { s[k] += n; });
  while (i < sel.length) {
    const rest = sel.slice(i);
    const fn = /^:(where|not|is|has)\(/.exec(rest);
    if (fn) {
      let depth = 1;
      let j = i + fn[0].length;
      for (; depth > 0; j += 1) {
        if (sel[j] === '(') depth += 1;
        if (sel[j] === ')') depth -= 1;
      }
      if (fn[1] !== 'where') add(sel.slice(i + fn[0].length, j - 1).split(',').map((x) => specificity(x.trim())).reduce((a, b) => (a.join() >= b.join() ? a : b)));
      i = j;
      continue;
    }
    const m = /^(#[\w-]+)|^(\.[\w-]+|\[[^\]]*\]|:[\w-]+)|^([a-z][\w-]*)|^(.)/i.exec(rest);
    if (m[1]) s[0] += 1;
    else if (m[2]) s[1] += 1;
    else if (m[3]) s[2] += 1;
    i += m[0].length;
  }
  return s;
}
const weighs = (a, b) => (a[0] - b[0]) || (a[1] - b[1]) || (a[2] - b[2]);

// --------------------------------------------------------------------------
// A small HTML reader: each element with its tag, classes, attributes and
// parent, enough to find the fields the rules reach.
// --------------------------------------------------------------------------
const VOID = new Set(['meta', 'link', 'input', 'img', 'br', 'hr', 'source', 'col', 'area', 'base', 'wbr']);
function elements(src) {
  const all = [];
  const stack = [{ tag: '#root', classes: [], attrs: {}, children: [] }];
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-z][a-z0-9]*)\s*>|<([a-z][a-z0-9]*)((?:\s+[^\s=>]+(?:="[^"]*")?)*)\s*\/?>/gi;
  for (const m of src.matchAll(re)) {
    if (m[1]) {
      while (stack.length > 1 && stack.at(-1).tag !== m[1].toLowerCase()) stack.pop();
      if (stack.length > 1) stack.pop();
    } else if (m[2]) {
      const attrs = Object.fromEntries([...(m[3] ?? '').matchAll(/([^\s=]+)(?:="([^"]*)")?/g)].map((a) => [a[1], a[2] ?? '']));
      const el = { tag: m[2].toLowerCase(), classes: (attrs.class ?? '').split(/\s+/).filter(Boolean), attrs, parent: stack.at(-1), children: [] };
      el.parent.children.push(el);
      all.push(el);
      if (!VOID.has(el.tag)) stack.push(el);
    }
  }
  return all;
}
const PAGES = ['brew-day.html', 'th/brew-day.html'];
const has = (el, c) => el.classes.includes(c);
/** The .log-field elements directly in a .log-row, as the label's for. */
const fieldsIn = (p, grow) => elements(html(p)).filter((el) => has(el, 'log-field') && has(el.parent, 'log-row') && has(el, 'log-field--grow') === grow)
  .map((el) => el.children.find((c) => c.tag === 'label')?.attrs.for);

// --------------------------------------------------------------------------
// The model: the batch card's brew date row, from the stylesheet, with the
// label's first word as measured in Chromium (WORD_EM, as in
// large-text-t43.test.js: 1rem, weight 600, the most at 16 to 32 px).
// --------------------------------------------------------------------------
const WORD_EM = {
  en: { fallback: 2.4502, wider: 2.8578 },
  th: { fallback: 1.3086, wider: 1.3086 },
};
const ROW = {
  gap: rem(spaceVar(top('.log-field', 'gap'))),
  box: rem(top('.log-field input.log-field__input--date', 'width')),
  padding: rem(spaceVar(top('.card', 'padding').split(' ')[1])),
  border: Number(/^(\d+)px solid/.exec(top('.card', 'border'))[1]),
};
const GUTTER = rem(top(':root', '--gutter'));
const lu = (x) => Math.round(x * 64) / 64;
/** The sheet on a phone (below 40em): the screen less two gutters. */
const sheetPx = (V, R) => lu(V - 2 * lu(GUTTER * R));
/** The card's text area, px. */
const inner = (W, R) => W - 2 * ROW.padding * R - 2 * ROW.border;
/** The row side by side (T35), and with the box under the label (T45), px. */
const sideBySide = (word, R) => (word + ROW.gap + ROW.box) * R;
const stacked = (word, R) => Math.max(word, ROW.box) * R;
/** T45: the box goes under its label when the two don't fit side by side. */
const wraps = (W, R, word) => sideBySide(word, R) > inner(W, R);
/** What the card needs across, px: before T45, and after. */
const needBefore = (word, R) => sideBySide(word, R) + 2 * ROW.padding * R + 2 * ROW.border;
const needAfter = (W, R, word) => (wraps(W, R, word) ? stacked(word, R) : sideBySide(word, R)) + 2 * ROW.padding * R + 2 * ROW.border;

// The two container queries (T41, T43), read from the stylesheet as in
// large-text-t43.test.js: on below max(15em, 15em + clamp(0px, 100 * (1em -
// 16px), 1em)).
const QUERIES = [...new Set(RULES.flatMap((r) => r.within).filter((w) => w.startsWith('@container')))];
const BASE_EM = Number(/^@container sheet \(width < ([\d.]+)em\)$/.exec(QUERIES[0] ?? '')?.[1]);
const PARTS = /^@container sheet \(width < calc\(([\d.]+)em \+ clamp\(([\d.]+)px, ([\d.]+) \* \(1em - ([\d.]+)px\), ([\d.]+)em\)\)\)$/.exec(QUERIES[1] ?? '');
const [CALC_EM, FLOOR_PX, RAMP, DEFAULT_PX, EXTRA_EM] = (PARTS ?? []).slice(1).map(Number);
const threshold = (R) => Math.max(BASE_EM * R, CALC_EM * R + Math.min(Math.max(FLOOR_PX, RAMP * (R - DEFAULT_PX)), EXTRA_EM * R));
const queryOn = (W, R) => W < threshold(R);
const steps = (a, b, s) => Array.from({ length: Math.floor((b - a) / s + 1e-9) + 1 }, (_, i) => Math.round((a + i * s) * 10000) / 10000);
const R_OF = (pct) => 16 * pct / 100;
const LANG_FONTS = [['en', 'fallback'], ['en', 'wider'], ['th', 'fallback'], ['th', 'wider']];

// ==========================================================================
describe('T45: on screen, a label and its box directly in a row may wrap', () => {
  test('site.css has the two rules, in @media screen, and nothing else of T45\'s', () => {
    assert.deepEqual(T45.map((r) => ({ selectors: r.selectors, decls: r.decls, within: r.within })), [
      { selectors: [WRAP], decls: { 'flex-wrap': 'wrap' }, within: ['@media screen'] },
      { selectors: [LABEL], decls: { flex: '1 1 0' }, within: ['@media screen'] },
    ]);
  });

  test('neither rule is in print or in a container query, so the printout and the large-text layout\'s own rules are as they were', () => {
    for (const r of RULES.filter((x) => x.selectors.some((s) => s === WRAP || s === LABEL))) {
      assert.ok(!r.within.some((w) => /print/.test(w)), r.within.join(' '));
      assert.ok(!inQuery(r), r.within.join(' '));
    }
    // The two queries still each hold the eight T41 rules (T41's and T43's
    // tests pin them); the label rule there is the one T45 must not beat.
    const q = RULES.filter((r) => inQuery(r) && r.selectors.includes(QUERY_LABEL));
    assert.equal(q.length, 2);
    for (const r of q) assert.equal(r.decls['flex-basis'], '100%');
  });

  test('the label rule weighs less than the large-text layout\'s, so its flex-basis: 100% still wins there and every label stays on its own line', () => {
    assert.deepEqual(specificity(LABEL), [0, 0, 1]);
    assert.deepEqual(specificity(QUERY_LABEL), [0, 2, 1]);
    assert.ok(weighs(specificity(LABEL), specificity(QUERY_LABEL)) < 0);
    // The checks on the check.
    assert.deepEqual(specificity('.log-row > .log-field:not(.log-field--grow)'), [0, 3, 0]);
    assert.deepEqual(specificity('.log-field input.log-field__input--date'), [0, 2, 1]);
    // The large-text layout wraps these fields too, so the wrap rule changes
    // nothing there.
    for (const r of RULES.filter((x) => inQuery(x) && x.selectors.includes('.log-row > .log-field'))) assert.equal(r.decls['flex-wrap'], 'wrap');
  });

  test('both rules start with the same :where(), so a browser that can\'t read it drops both, and the row is as it was', () => {
    const part = /^(:where\(.+\))/.exec(WRAP)?.[1];
    assert.equal(part, WRAP);
    assert.ok(LABEL.startsWith(`${part} > `));
    assert.deepEqual(T45.map((r) => r.selectors.length), [1, 1], 'one selector each: no other selector keeps a rule alive');
  });

  test('the wrap rule weighs nothing, and needs no weight: no other rule sets flex-wrap or flex-flow on a .log-field', () => {
    assert.deepEqual(specificity(WRAP), [0, 0, 0]);
    for (const r of RULES.filter((x) => 'flex-wrap' in x.decls || 'flex-flow' in x.decls)) {
      for (const s of r.selectors) {
        if (s === WRAP) continue;
        const last = s.split(/\s*[\s>+~]\s*/).at(-1);
        if (!/\.log-field\b(?![\w-])/.test(last)) continue;
        // Only the large-text layout, which wraps them as well.
        assert.ok(inQuery(r), s);
        assert.equal(r.decls['flex-wrap'], 'wrap', s);
      }
    }
  });

  test('flex-basis 0 with min-width auto: the label is never narrower than its longest word, and no rule outside the queries sets its min-width or flex-basis', () => {
    for (const r of RULES.filter((x) => !inQuery(x) && x.selectors.some((s) => /label/.test(s) && /log-row|log-field/.test(s)))) {
      if (r.selectors.includes(LABEL)) continue;
      for (const p of ['min-width', 'flex', 'flex-basis', 'flex-grow']) assert.ok(!(p in r.decls), `${r.selectors.join(', ')} sets ${p}`);
    }
    assert.equal(top('.log-field', 'min-width'), '0', 'the field itself may shrink to its row, as before');
  });

  test('the date box keeps its 10rem and the short boxes their width: no box is made narrower', () => {
    assert.equal(top('.log-field input.log-field__input--date', 'width'), '10rem');
    assert.equal(top('.log-field input[type="text"]', 'width'), 'var(--box-short)');
    for (const r of T45) for (const p of Object.keys(r.decls)) assert.doesNotMatch(p, /width|font|padding|margin|border|display|color/, p);
  });
});

// ==========================================================================
describe('T45: what the rules reach', () => {
  test('in both brew day pages: Brew date, Batch size and Boil length, each a label first and then its box; Recipe (its box grows) is left alone', () => {
    for (const p of PAGES) {
      assert.deepEqual(fieldsIn(p, false), ['brew-date', 'batch-size', 'boil-length'], p);
      assert.deepEqual(fieldsIn(p, true), ['recipe'], p);
      for (const el of elements(html(p)).filter((e) => has(e, 'log-field') && has(e.parent, 'log-row') && !has(e, 'log-field--grow'))) {
        assert.equal(el.children[0].tag, 'label', p);
        assert.equal(el.children[1].tag, 'input', p);
      }
    }
  });

  test('the first ".log-row > .log-field" in each sheet is still Recipe, so the testers\' probe (its flex-wrap) still tells only whether the large-text layout is on', () => {
    for (const p of PAGES) {
      const first = elements(html(p)).find((e) => has(e, 'log-field') && has(e.parent, 'log-row'));
      assert.ok(has(first, 'log-field--grow'), p);
      assert.equal(first.children.find((c) => c.tag === 'label').attrs.for, 'recipe', p);
    }
  });

  test('no other page has a .log-row', () => {
    for (const p of ['index.html', 'calculator.html', 'abv.html', 'keg.html', 'refractometer.html', 'units.html', 'tools.html']) {
      for (const q of [p, `th/${p}`]) assert.ok(!elements(html(q)).some((e) => has(e, 'log-row')), q);
    }
  });
});

// ==========================================================================
describe('T45: where the brew date row wraps, worked out from the stylesheet', () => {
  test('the model: the queries are T41\'s and T43\'s, and the row is the 0.5rem gap, the 10rem box, 1rem padding and a 1px border', () => {
    assert.equal(QUERIES.length, 2);
    assert.ok(PARTS, QUERIES[1]);
    assert.equal(threshold(16), 240, 'at 100 % the switch is 15em');
    assert.deepEqual(ROW, { gap: 0.5, box: 10, padding: 1, border: 1 });
    assert.equal(GUTTER, 1.25);
  });

  test('before T45, at 100 % the English card ran past on 280 to 281 px (fallback font) and 280 to 287 px (DejaVu Sans), as the T43 tester measured; Thai never', () => {
    const past = (lang, font) => steps(280, 320, 1).filter((V) => !queryOn(sheetPx(V, 16), 16) && needBefore(WORD_EM[lang][font], 16) > sheetPx(V, 16));
    assert.deepEqual(past('en', 'fallback'), [280, 281]);
    assert.deepEqual(past('en', 'wider'), [280, 281, 282, 283, 284, 285, 286, 287]);
    assert.deepEqual(past('th', 'fallback'), []);
    assert.deepEqual(past('th', 'wider'), []);
  });

  test('at 100 % on 280 to 320 px and at 100 to 101 % in 0.05 % steps, the card fits wherever the query is off, in English and Thai, either font', () => {
    let points = 0;
    for (const V of steps(280, 320, 1)) {
      for (const pct of steps(100, 101, 0.05)) {
        const R = R_OF(pct);
        const W = sheetPx(V, R);
        if (queryOn(W, R)) continue;
        for (const [lang, font] of LANG_FONTS) {
          assert.ok(needAfter(W, R, WORD_EM[lang][font]) <= W, `${lang} ${font}, ${V} px at ${pct} %`);
          points += 1;
        }
      }
    }
    assert.ok(points > 1000, `${points}`);
  });

  test('page zoom at 100 % text, leaving 280 to 290 CSS px (0.01 px steps): the card fits, either font', () => {
    for (let w = 280; w <= 290; w += 0.01) {
      const W = lu(w - 2 * lu(GUTTER * 16));
      for (const [lang, font] of LANG_FONTS) assert.ok(needAfter(W, 16, WORD_EM[lang][font]) <= W + 1e-9, `${lang} ${font}, ${w.toFixed(2)} CSS px`);
    }
  });

  test('the row wraps only where the card ran past before: at 100 % from 289 px up it never does, in any language or font, so nothing moves there', () => {
    for (let V = 280; V <= 639; V += 1) {
      const W = sheetPx(V, 16);
      for (const [lang, font] of LANG_FONTS) {
        const word = WORD_EM[lang][font];
        if (queryOn(W, 16)) continue;
        assert.equal(wraps(W, 16, word), needBefore(word, 16) > W, `${lang} ${font} ${V} px`);
        if (V >= 289) assert.ok(!wraps(W, 16, word), `${lang} ${font} ${V} px`);
      }
    }
    // From 40em (640 px) the gutters are 2rem and the sheet is at least 36em.
    assert.ok(640 - 2 * 2 * 16 > needBefore(WORD_EM.en.wider, 16));
  });

  test('above 100 %, where the query is off, the row wraps only just above 100 % on 281 to 288 px, where the T43 tester found the card still past: T43\'s layout everywhere else', () => {
    const at = [];
    for (let V = 280; V <= 480; V += 1) {
      for (const pct of steps(100.05, 200, 0.05)) {
        const R = R_OF(pct);
        const W = sheetPx(V, R);
        if (queryOn(W, R)) continue;
        for (const [lang, font] of LANG_FONTS) {
          const word = WORD_EM[lang][font];
          if (wraps(W, R, word)) at.push({ V, pct, lang, over: needBefore(word, R) - W });
        }
      }
    }
    assert.ok(at.length > 0);
    for (const { V, pct, lang, over } of at) {
      assert.equal(lang, 'en');
      // The word widths are the most Chromium measured, so the model runs
      // about 0.08 px over it: past 288 px or 100.4 % it is only that.
      if (V > 288 || pct > 100.4) assert.ok(over < 0.05, `${V} px at ${pct} %: ${over} px`);
      else assert.ok(V >= 281, `${V} px at ${pct} %`);
    }
    // In Chromium the layout changed at the T43 tester's points only.
    const changed = new Set(MEASURED.cmp.ramp.changedAbove100);
    for (const k of MEASURED.cmp.ramp.changedAbove100) {
      const [V, pct] = k.split('/').map(Number);
      assert.ok(at.some((p) => p.V === V && Math.abs(p.pct - pct) < 1e-9), k);
    }
    assert.ok(changed.size > 0);
  });
});

// ==========================================================================
// What the run in Chromium found: 588c93c (before T45) and T45 (after),
// Chromium 158.0.8127.88 (Playwright), 4 Dec 2026, network off, so the fonts
// were the fallbacks (Inter SemiBold for the English labels, Loma for Thai);
// "wider": --font swapped for DejaVu Sans (no Thai letters, so Thai stays on
// Loma). Each card (a child of .sheet) against the page's content edge (the
// sheet's own box), as in tests/large-text-t43-tester.cjs. Every setup,
// boxes blank and filled (8 states), English and Thai, both fonts.
// past: [points with a card more than 0.01 px past, the most px]. wrapped:
// points where the brew date box sat under its label with the large-text
// layout off (T45's wrap). on: points with the large-text layout on.
// inCard: the furthest anything ran past its card's text area, px.
// ==========================================================================
const MEASURED = {
  browser: 'Chromium 158.0.8127.88',
  // The root font size: 280 to 320 px (1 px), 100 to 101 % in 0.05 % steps
  // (21 sizes, 100 % among them): 6888 points per language and font.
  band: {
    points: 6888,
    on: 1648,
    before: {
      past: { 'en fallback': [24, 1.203], 'en wider': [336, 7.719], 'th fallback': [0, 0], 'th wider': [0, 0] },
      // Width/size points (any state) with a card past.
      pastAt: {
        'en fallback': ['280/100', '281/100', '281/100.05'],
        'en wider': [
          '280/100', '281/100', '281/100.05', '282/100', '282/100.05', '282/100.1', '283/100', '283/100.05', '283/100.1', '283/100.15',
          '284/100', '284/100.05', '284/100.1', '284/100.15', '284/100.2', '285/100', '285/100.05', '285/100.1', '285/100.15', '285/100.2',
          '285/100.25', '286/100', '286/100.05', '286/100.1', '286/100.15', '286/100.2', '286/100.25', '286/100.3', '287/100', '287/100.05',
          '287/100.1', '287/100.15', '287/100.2', '287/100.25', '287/100.3', '287/100.35', '288/100.15', '288/100.2', '288/100.25', '288/100.3',
          '288/100.35', '288/100.4',
        ],
      },
    },
    after: {
      past: { 'en fallback': [0, 0], 'en wider': [0, 0], 'th fallback': [0, 0], 'th wider': [0, 0] },
      wrapped: { 'en fallback': 24, 'en wider': 336, 'th fallback': 0, 'th wider': 0 },
      // The width/size points where it wrapped: the ones past before.
      wrappedAt: { 'en fallback': 3, 'en wider': 42 },
      inCard: 0.027,
      sideways: 0,
    },
  },
  // Page zoom at 100 % text (CSS zoom on the root, as the T43 tester did):
  // 360 and 430 px screens, every zoom that leaves 291 down to 279 CSS px in
  // 0.1 px steps (121 each): 1936 points per language and font. px in CSS px.
  zoom: {
    points: 1936,
    on: 160, // below 280 CSS px: the sheet is under 15em
    before: {
      past: { 'en fallback': [104, 0.693], 'en wider': [1152, 7.219], 'th fallback': [0, 0], 'th wider': [0, 0] },
      pastCss: { 'en fallback': [280, 280.7], 'en wider': [280, 287.2] },
    },
    after: {
      past: { 'en fallback': [0, 0], 'en wider': [0, 0], 'th fallback': [0, 0], 'th wider': [0, 0] },
      wrapped: { 'en fallback': 104, 'en wider': 1152, 'th fallback': 0, 'th wider': 0 },
      wrappedCss: { 'en fallback': [280, 280.7], 'en wider': [280, 287.2] },
      inCard: 0.021,
      sideways: 0,
    },
  },
  // The browser's own text size (CDP Page.setFontSizes) at 15, 16 and 17 px,
  // 280 to 320 px: 984 points per language and font.
  browserText: {
    points: 984,
    on: 280,
    before: { past: { 'en fallback': [16, 1.203], 'en wider': [64, 7.719], 'th fallback': [0, 0], 'th wider': [0, 0] } },
    after: {
      past: { 'en fallback': [0, 0], 'en wider': [0, 0], 'th fallback': [0, 0], 'th wider': [0, 0] },
      wrapped: { 'en fallback': 16, 'en wider': 64, 'th fallback': 0, 'th wider': 0 },
    },
  },
  // tests/large-text-t43-tester.cjs --mode normal, --base 588c93c: 100 %
  // text, every element's box on all 16 pages, 280 to 480 px (1 px) and 488
  // to 1280 px (8 px); the brew day pages in 16 states each. differAt: the
  // widths where any box differs, by page and font.
  normal: {
    pages: 16, widths: 301, states: 46, compared: 13846, boxes: 4516806, differ: 80, sideways: 0,
    differAt: { 'brew-day.html fallback': [280, 281], 'brew-day.html wider': [280, 281, 282, 283, 284, 285, 286, 287] },
  },
  // tests/large-text-t43-tester.cjs, the other modes, on T45. ramp: 280 to
  // 330 px, 99.5 to 101.5 % (0.05 %), three-vessel, filled. zoom: --base
  // 588c93c; changed: points where a card's box changed, all in English, at
  // these zoomed widths (CSS px). grid: 320, 360, 414 px, 100 to 200 %.
  tester: {
    ramp: { points: 2091, on: 409, past: { 'en fallback': 0, 'en wider': 0, 'th fallback': 0, 'th wider': 0 } },
    zoom: { points: 1092, onDiffer: 0, onNotModel: 0, changed: { 'en fallback': [10, 280, 281], 'en wider': [75, 280, 287.56] }, sideways: 0 },
    grid: { points: 2424, on: 1856, past: 0, inCard: 0.029, sideways: 0 },
  },
  // Every #sheet element's box, 588c93c against T45, three-vessel, filled,
  // 280 to 330 px, 99.5 to 101.5 % (0.05 %). The English sheet changed at
  // 10 points (fallback) and 116 (DejaVu Sans), the same counts as the cards
  // past before in the tester's ramp (ramp.before in the T43 tester's file);
  // above 100 % at these. The Thai sheet: only text a few hundredths of a px
  // wider or narrower, both ways, as with 588c93c against itself.
  cmp: {
    ramp: {
      changed: { 'en fallback': 10, 'en wider': 116 },
      changedAbove100: [
        '281/100.05', '282/100.05', '282/100.1', '283/100.05', '283/100.1', '283/100.15', '284/100.05', '284/100.1', '284/100.15', '284/100.2',
        '285/100.05', '285/100.1', '285/100.15', '285/100.2', '285/100.25', '286/100.05', '286/100.1', '286/100.15', '286/100.2', '286/100.25',
        '286/100.3', '287/100.05', '287/100.1', '287/100.15', '287/100.2', '287/100.25', '287/100.3', '287/100.35', '288/100.15', '288/100.2',
        '288/100.25', '288/100.3', '288/100.35', '288/100.4',
      ],
      thaiNoise: { t45: 47, selfCompare: 60 },
    },
    // 320, 360, 414 px, 100 to 200 % (1 %), every state: 9696 points. No
    // box moved but the "ABV calculator" link in the OG hint at 120 %, by
    // about 0.2 px either way, from run to run: 588c93c against itself gave
    // the same (English: 20 points, against 14 for T45), and T45 against
    // 588c93c run again at 119 to 121 % alone gave none, twice.
    grid: { points: 9696, changedOtherThan120: 0, linkAt120: { t45: { en: 14 }, selfCompare: { en: 20 } } },
  },
  // The calc() rule made unreadable ("kalc(") in a copy of T45's docs/:
  // the tester's grid (on at T41's 211 points per state, as before T45; the
  // T43 tester's review 2 had 8 and 72 points past in English there), and
  // the band above in two setups, blank and filled (3444 points).
  fallback: {
    grid: { on: 1688, past: { 'en fallback': 0, 'en wider': 0, 'th fallback': 0, 'th wider': 0 } },
    band: { points: 3444, on: 156, past: { 'en fallback': 0, 'en wider': 0, 'th fallback': 0, 'th wider': 0 }, wrapped: { 'en fallback': 96, 'en wider': 648 } },
  },
  // brew-day-t40-tester-print.cjs on both (2 languages, 4 setups, 4 fills,
  // A4 and Letter, 100 to 200 %), brew-day-t44-tester-print.cjs --compare
  // ("1248 the same") and every fact per printout matched by case key; and
  // --styles 588c93c T45: every element's computed style in print.
  print: { printouts: 1248, problems: { before: 0, after: 0 }, different: 0, factsDifferent: 0, styles: { sheets: 56, differ: 0 } },
};

// ==========================================================================
describe('T45: measured in Chromium, before and after', () => {
  const ranges = { band: MEASURED.band, zoom: MEASURED.zoom, browserText: MEASURED.browserText };

  test('before T45 the English batch card ran past the content edge in every range of the done-when (up to 1.2 px, 7.7 px with DejaVu Sans); the Thai one never did', () => {
    for (const [name, r] of Object.entries(ranges)) {
      assert.ok(r.before.past['en fallback'][0] > 0 && r.before.past['en wider'][1] > 7, name);
      assert.deepEqual(r.before.past['th fallback'], [0, 0], name);
      assert.deepEqual(r.before.past['th wider'], [0, 0], name);
    }
  });

  test('after T45 no card runs past, at 100 % on 280 to 320 px, at 100 to 101 % in 0.05 % steps, with page zoom leaving 279 to 291 CSS px, and with the browser\'s own text size near 16 px: English and Thai, both fonts, every setup, blank and filled', () => {
    for (const [name, r] of Object.entries(ranges)) {
      for (const [lang, font] of LANG_FONTS) assert.deepEqual(r.after.past[`${lang} ${font}`], [0, 0], `${name} ${lang} ${font}`);
    }
    assert.ok(MEASURED.band.after.inCard < 0.05 && MEASURED.zoom.after.inCard < 0.05);
    assert.equal(MEASURED.band.after.sideways + MEASURED.zoom.after.sideways + MEASURED.normal.sideways, 0);
  });

  test('the box went under its label at as many points as a card ran past before, and only in English', () => {
    for (const [name, r] of Object.entries(ranges)) {
      for (const [lang, font] of LANG_FONTS) {
        const k = `${lang} ${font}`;
        assert.equal(r.after.wrapped[k], r.before.past[k][0], `${name} ${k}`);
      }
    }
    assert.equal(MEASURED.band.after.wrappedAt['en fallback'], MEASURED.band.before.pastAt['en fallback'].length);
    assert.equal(MEASURED.band.after.wrappedAt['en wider'], MEASURED.band.before.pastAt['en wider'].length);
    assert.deepEqual(MEASURED.zoom.after.wrappedCss, MEASURED.zoom.before.pastCss);
  });

  test('the model agrees: at 100 % the card ran past where the run found it, and above 100 % at the points the run found (within the model\'s 0.08 px)', () => {
    const at100 = (k) => MEASURED.band.before.pastAt[k].filter((x) => x.endsWith('/100')).map((x) => Number(x.split('/')[0]));
    assert.deepEqual(at100('en fallback'), [280, 281]);
    assert.deepEqual(at100('en wider'), [280, 281, 282, 283, 284, 285, 286, 287]);
    assert.deepEqual(MEASURED.band.before.pastAt['en wider'].filter((x) => !x.endsWith('/100')), MEASURED.cmp.ramp.changedAbove100);
    // Every point above 100 % the run found is one the model finds.
    for (const k of MEASURED.cmp.ramp.changedAbove100) {
      const [V, pct] = k.split('/').map(Number);
      assert.ok(wraps(sheetPx(V, R_OF(pct)), R_OF(pct), WORD_EM.en.wider), k);
    }
  });

  test('at 100 % nothing moved on any page from 288 px to 1280 px; the only changes are the English brew day sheet at 280 to 281 px (fallback font) and 280 to 287 px (DejaVu Sans)', () => {
    const n = MEASURED.normal;
    assert.equal(n.pages, 16);
    assert.ok(n.compared > 13000);
    assert.deepEqual(Object.keys(n.differAt), ['brew-day.html fallback', 'brew-day.html wider']);
    for (const widths of Object.values(n.differAt)) for (const V of widths) assert.ok(V >= 280 && V <= 287, `${V} px`);
    // 8 states each, every width listed.
    assert.equal(n.differ, 8 * (n.differAt['brew-day.html fallback'].length + n.differAt['brew-day.html wider'].length));
  });

  test('above 100 % the large-text layout is T43\'s: the query is on at the same points, no card runs past, and the sheet changed only just above 100 % on 281 to 288 px', () => {
    const t = MEASURED.tester;
    assert.equal(t.grid.on, 232 * 8, 'T43\'s 232 points per state');
    assert.equal(t.grid.past, 0);
    assert.equal(t.ramp.on, 409, 'as at T43');
    for (const k of Object.keys(t.ramp.past)) assert.equal(t.ramp.past[k], 0, k);
    assert.equal(t.zoom.onDiffer, 0);
    assert.equal(t.zoom.onNotModel, 0);
    for (const k of MEASURED.cmp.ramp.changedAbove100) {
      const [V, pct] = k.split('/').map(Number);
      assert.ok(V >= 281 && V <= 288 && pct > 100 && pct <= 100.4, k);
    }
    assert.equal(MEASURED.cmp.grid.changedOtherThan120, 0);
    // With page zoom the cards changed only where the zoomed screen is 280
    // to 288 CSS px wide.
    for (const [count, lo, hi] of Object.values(t.zoom.changed)) assert.ok(count > 0 && lo >= 280 && hi < 288, `${lo} to ${hi}`);
  });

  test('with the calc() unreadable the large-text layout still switches at T41\'s 15em, and no card runs past either', () => {
    assert.equal(MEASURED.fallback.grid.on, 211 * 8);
    for (const r of [MEASURED.fallback.grid, MEASURED.fallback.band]) {
      for (const [lang, font] of LANG_FONTS) assert.equal(r.past[`${lang} ${font}`], 0, `${lang} ${font}`);
    }
    assert.ok(MEASURED.fallback.band.wrapped['en wider'] > 0);
  });

  test('the printout is the same: every printout, every fact about it, and every element\'s print style', () => {
    const p = MEASURED.print;
    assert.ok(p.printouts > 1000);
    assert.equal(p.different, 0);
    assert.equal(p.factsDifferent, 0);
    assert.equal(p.problems.after, p.problems.before);
    assert.equal(p.styles.differ, 0);
  });
});
