// Tests for T43: the brew day sheet's "The batch" card stays inside the page
// at in-between text sizes (docs/css/site.css only; no page changed).
//
// The cause: T41's large-text layout switches on when the sheet is narrower
// than 15em. The layout above it (T35) needs a little more than 15em: the
// brew date row is the label's first word ("Brew"), a 0.5rem gap and the
// 10rem box, in a card with 1rem padding and a 1px border each side. That is
// 12.5em + 2px plus the word: 14.95em + 2px with the fallback font (Inter)
// and 15.36em + 2px with DejaVu Sans (wider than Manrope). The sheet is a
// grid, so the card grew to that and ran into the right gutter whenever the
// sheet was 15em to about 15.5em wide: up to 1 px, and 11.6 px with DejaVu
// Sans. The Thai label's first word is narrower, so the Thai card fitted.
//
// The fix: once the text is larger than the browser's default (16px), the
// switch is at 16em. site.css has two container rules, one after the other,
// with the same eight rules inside:
//   @container sheet (width < 15em)                      T41's, as it was
//   @container sheet (width < calc(15em + clamp(0px, 100 * (1em - 16px), 1em)))
// The large-text layout is on wherever either is. At 16px text the calc()
// adds nothing, so at 100 % the switch is exactly T41's, and nothing moves
// on any screen. That has to be so: at 100 % on a 280 px screen the sheet
// is exactly 15em, the same shape as the in-between sizes, and the ticket
// keeps 100 % as it is. Above 16px the extra grows by 100px per px of text,
// so the full 1em is there from about 101 %.
// Why two rules: the calc() is never below 15em, so in a browser that reads
// it, T41's rule adds nothing. It is there for a browser that can't read the
// calc(): such a browser doesn't skip the part it can't read, it never
// matches that whole query (CSS Containment 3: a query with unknown features
// selects no container; Chromium 158 does the same with a misspelt calc()).
// So the calc() can't sit after an "or" in T41's query (the first build did
// that, and review 1 found it would lose the large-text layout altogether);
// T41's rule keeps the 15em switch on its own.
// em in a container query is the sheet's own text size, which is the
// reader's (large-text-t41-tester.test.js checks that nothing between the
// root and the sheet sets a text size but body's 1rem).
//
// npm test has no browser, so these tests pin the query, work out from the
// CSS values where it switches, and check that wherever it is off the sheet
// is wide enough for the batch card (the word widths measured in Chromium).
// MEASURED below is the run in Chromium 158 (Playwright), 4 Dec 2026, with
// scripts outside the repo: 56d1509 (before) and the first build (693ab6a,
// one query with "or"), side by side. After review 1 (two rules) the
// tester's large-text-t43-tester.cjs found the same on the ticket's grid:
// the query on at the same 232 points, no card past (MEASURED.sweep), and a
// copy with the calc() made unreadable still switching at 15em
// (MEASURED.unreadable).
// Fonts were the fallbacks (network off): Inter for Latin, Loma for Thai;
// DejaVu Sans for "wider". Text size: the root font size in 1 % steps, and
// the browser's own text size (CDP Page.setFontSizes) at 16 to 32 px.
//
// Node's built-in runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const CSS = readFileSync(new URL('../docs/css/site.css', import.meta.url), 'utf8');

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
/** The value a top-level rule gives a selector and property (the last one wins). */
const top = (selector, prop) => RULES.filter((r) => r.within.length === 0 && r.selectors.includes(selector))
  .map((r) => r.decls[prop]).filter((v) => v !== undefined).at(-1);
const rem = (v) => {
  const m = /^([\d.]+)rem$/.exec(v ?? '');
  assert.ok(m, `a rem value: ${v}`);
  return Number(m[1]);
};
const SPACE = (n) => rem(top(':root', `--space-${n}`));

const QUERY_T41 = '@container sheet (width < 15em)';
const QUERY_T43 = '@container sheet (width < calc(15em + clamp(0px, 100 * (1em - 16px), 1em)))';
const QUERIES = [...new Set(RULES.flatMap((r) => r.within).filter((w) => w.startsWith('@container')))];
const BASE_EM = Number(/^@container sheet \(width < ([\d.]+)em\)$/.exec(QUERIES[0] ?? '')?.[1]);
const PARTS = /^@container sheet \(width < calc\(([\d.]+)em \+ clamp\(([\d.]+)px, ([\d.]+) \* \(1em - ([\d.]+)px\), ([\d.]+)em\)\)\)$/.exec(QUERIES[1] ?? '');
const [CALC_EM, FLOOR_PX, RAMP, DEFAULT_PX, EXTRA_EM] = (PARTS ?? []).slice(1).map(Number);
/** The rules inside a container rule: selectors and declarations, in order. */
const rulesIn = (query) => RULES.filter((r) => r.within.length === 1 && r.within[0] === query).map((r) => ({ selectors: r.selectors, decls: r.decls }));

/** Where each rule switches, in px, with the sheet's text at R px. */
const thresholdT41 = (R) => BASE_EM * R;
const thresholdCalc = (R) => CALC_EM * R + Math.min(Math.max(FLOOR_PX, RAMP * (R - DEFAULT_PX)), EXTRA_EM * R);
/** The large-text layout is on below the larger of the two. */
const threshold = (R) => Math.max(thresholdT41(R), thresholdCalc(R));
const GUTTER = rem(top(':root', '--gutter'));
/** The sheet on a phone (below 40em): the screen less two gutters. */
const sheetWidth = (V, R) => V - 2 * GUTTER * R;
const on = (V, R) => sheetWidth(V, R) < threshold(R);
const onT41 = (V, R) => sheetWidth(V, R) < thresholdT41(R);
const PCTS = Array.from({ length: 101 }, (_, i) => 100 + i); // 100 to 200 %, 1 % steps
const R_OF = (pct) => 16 * pct / 100;

// The batch card's brew date row in the T35 layout (the query off), from the
// stylesheet: the label's first word, the field's gap, the date box, the
// card's inline padding each side and its 1px border each side.
const WORD_EM = {
  // The brew date label's widest word (1rem, weight 600), the most measured
  // in Chromium at 16 to 32 px: "Brew"; in Thai "วันที่" (DejaVu Sans has no
  // Thai letters, so Thai is Loma either way).
  en: { fallback: 2.4502, wider: 2.8578 },
  th: { fallback: 1.3086, wider: 1.3086 },
};
const ROW = {
  gap: rem(top('.log-field', 'gap').replace(/^var\(--space-(\d)\)$/, (_, n) => `${SPACE(n)}rem`)),
  box: rem(top('.log-field input.log-field__input--date', 'width')),
  padding: rem(top('.card', 'padding').split(' ')[1].replace(/^var\(--space-(\d)\)$/, (_, n) => `${SPACE(n)}rem`)),
  border: Number(/^(\d+)px solid/.exec(top('.card', 'border'))[1]),
};
/** What the T35 batch card needs across, in px, at R px text. */
const need = (wordEm, R) => (wordEm + ROW.gap + ROW.box + 2 * ROW.padding) * R + 2 * ROW.border;

// ==========================================================================
describe('T43: the brew day query switches at 16em above 100 % text, and at 15em at 100 %', () => {
  test('there are two container queries: T41\'s 15em as it was, and T43\'s calc() in a rule of its own', () => {
    assert.deepEqual(QUERIES, [QUERY_T41, QUERY_T43]);
    assert.ok(PARTS, QUERIES[1]);
    assert.equal(BASE_EM, 15);
    assert.equal(CALC_EM, BASE_EM, 'the calc() starts from the same 15em');
    assert.equal(FLOOR_PX, 0, 'never below 15em');
    assert.equal(DEFAULT_PX, 16, 'the browsers\' default text size, 100 %');
    assert.equal(EXTRA_EM, 1, 'at most 1em more: 16em');
    assert.equal(RAMP, 100);
  });

  test('both hold the same eight rules, T41\'s, in the same order, on screen only (on paper the sheet is no container)', () => {
    assert.equal(rulesIn(QUERY_T41).length, 8);
    assert.deepEqual(rulesIn(QUERY_T43), rulesIn(QUERY_T41));
    for (const r of RULES.filter((x) => x.within.some((w) => w.startsWith('@container')))) {
      assert.equal(r.within.length, 1, r.selectors.join(', '));
      assert.ok(QUERIES.includes(r.within[0]), r.selectors.join(', '));
    }
    const print = RULES.filter((r) => r.within.length === 1 && r.within[0] === '@media print' && r.selectors.includes('.sheet'));
    assert.equal(print.map((r) => r.decls['container-type']).filter(Boolean).at(-1), 'normal');
  });

  test('the calc() rule comes straight after T41\'s, with nothing between, so where either one is on the eight rules sit at the same place in the cascade', () => {
    const plain = CSS.replace(/\/\*[\s\S]*?\*\//g, '');
    const start = plain.indexOf('@container sheet (width < 15em) {');
    const second = plain.indexOf('@container sheet (width < calc(');
    assert.ok(start > 0 && second > start);
    // The end of T41's rule: its closing brace.
    let depth = 0;
    let end = plain.indexOf('{', start);
    do {
      if (plain[end] === '{') depth += 1;
      if (plain[end] === '}') depth -= 1;
      end += 1;
    } while (depth > 0);
    assert.equal(plain.slice(end, second).trim(), '');
  });

  test('T41\'s rule has no calc() or other function in it, so a browser that can\'t read the calc() still switches at 15em, on at 150 % and 200 % on 320 and 360 px with all eight rules', () => {
    assert.doesNotMatch(QUERY_T41, /[a-z]\(/);
    assert.doesNotMatch(QUERY_T43, / or | and /, 'the calc() rule has one part: nothing else is lost if it is not read');
    for (const V of [320, 360]) {
      for (const pct of [150, 200]) assert.ok(onT41(V, R_OF(pct)), `${V} px, ${pct} %`);
    }
    assert.equal(rulesIn(QUERY_T41).length, 8);
  });

  test('the calc() is never below 15em, so where a browser reads both the switch is the calc()\'s and T41\'s rule adds nothing', () => {
    for (let R = 8; R <= 64; R += 0.01) {
      assert.ok(thresholdCalc(R) >= thresholdT41(R), `${R} px`);
      assert.equal(threshold(R), thresholdCalc(R), `${R} px`);
    }
  });

  test('the sheet is still the container the query names', () => {
    assert.equal(top('.sheet', 'container-name'), 'sheet');
    assert.equal(top('.sheet', 'container-type'), 'inline-size');
  });

  test('at 100 % (16px) the switch is exactly 15em, T41\'s, so it is on at no width it wasn\'t (large-text-t41.test.js: nowhere from 280 to 1920 px)', () => {
    assert.equal(threshold(16), 15 * 16);
    assert.equal(threshold(16), thresholdT41(16));
    // On a phone at 100 %, the narrowest screen (280 px) gives exactly 15em.
    assert.equal(sheetWidth(280, 16), threshold(16));
    assert.ok(!on(280, 16));
  });

  test('below 100 % the switch is T41\'s 15em too', () => {
    for (const R of [12, 14, 15, 15.99]) assert.equal(threshold(R), thresholdT41(R), `${R} px`);
  });

  test('above 100 % it rises to 16em, all of it from 101.0 % (16 x 100 / 99 px), and never more', () => {
    const full = DEFAULT_PX * RAMP / (RAMP - EXTRA_EM);
    assert.equal((full / 16 * 100).toFixed(1), '101.0');
    assert.ok(threshold(full - 0.01) < 16 * (full - 0.01));
    for (const pct of PCTS.filter((p) => p >= 102)) assert.equal(threshold(R_OF(pct)), 16 * R_OF(pct), `${pct} %`);
    for (let R = 16; R <= 64; R += 0.01) {
      assert.ok(threshold(R) >= 15 * R && threshold(R) <= 16 * R + 1e-9, `${R} px`);
    }
  });

  test('it is on at every size it was on at T41, so the large-text layout still covers 150 % and 200 % on 320 and 360 px', () => {
    for (let V = 280; V <= 640; V++) {
      for (const pct of PCTS) if (onT41(V, R_OF(pct))) assert.ok(on(V, R_OF(pct)), `${V} px, ${pct} %`);
    }
    for (const V of [320, 360]) for (const pct of [150, 200]) assert.ok(on(V, R_OF(pct)));
  });

  test('on 320, 360 and 414 px it is on at 21 more of the 303 width and size points (1 % steps), just above T41\'s switch', () => {
    const points = [320, 360, 414].flatMap((V) => PCTS.map((pct) => [V, pct]));
    assert.equal(points.length, 303);
    const before = points.filter(([V, pct]) => onT41(V, R_OF(pct)));
    const after = points.filter(([V, pct]) => on(V, R_OF(pct)));
    // The browser agrees, per setup: MEASURED.sweep.queryOn.
    assert.equal(before.length, MEASURED.sweep.queryOn.before);
    assert.equal(after.length, MEASURED.sweep.queryOn.after);
    const added = after.filter(([V, pct]) => !onT41(V, R_OF(pct))).map(([V, pct]) => `${V}/${pct}`);
    assert.deepEqual(added, [
      '320/109', '320/110', '320/111', '320/112', '320/113', '320/114',
      '360/122', '360/123', '360/124', '360/125', '360/126', '360/127', '360/128',
      '414/140', '414/141', '414/142', '414/143', '414/144', '414/145', '414/146', '414/147',
    ]);
  });
});

// ==========================================================================
describe('T43: wherever the query is off, the sheet is wide enough for "The batch" card', () => {
  test('the brew date row, from the stylesheet: a 0.5rem gap, the 10rem box, 1rem padding and a 1px border each side', () => {
    assert.deepEqual(ROW, { gap: 0.5, box: 10, padding: 1, border: 1 });
    // The model matches what the T35 card needed in Chromium (MEASURED.need).
    for (const font of ['fallback', 'wider']) {
      const [lo, hi] = MEASURED.need.en[font];
      const em = WORD_EM.en[font] + ROW.gap + ROW.box + 2 * ROW.padding;
      assert.ok(em >= lo - 0.01 && em <= hi + 0.01, `${font}: ${em} against ${lo} to ${hi}`);
    }
  });

  test('at T41\'s switch it was not: the English card needed more than 15em, which is the bug', () => {
    for (const font of ['fallback', 'wider']) {
      for (const pct of [112, 113, 114]) assert.ok(need(WORD_EM.en[font], R_OF(pct)) > 15 * R_OF(pct), `${font} ${pct} %`);
    }
  });

  test('from 101 % to 200 % (1 % steps), on every width from 280 to 480 px, English and Thai, both fonts: where the query is off the card fits, with 8 px to spare', () => {
    let points = 0;
    let least = Infinity;
    for (let V = 280; V <= 480; V++) {
      for (const pct of PCTS.filter((p) => p > 100)) {
        const R = R_OF(pct);
        if (on(V, R)) continue;
        for (const lang of ['en', 'th']) {
          for (const font of ['fallback', 'wider']) {
            const spare = sheetWidth(V, R) - need(WORD_EM[lang][font], R);
            least = Math.min(least, spare);
            assert.ok(spare >= 0, `${lang} ${font}, ${V} px at ${pct} %: ${spare} px`);
            points += 1;
          }
        }
      }
    }
    assert.ok(points > 10000, `${points}`);
    assert.ok(least > 8, `${least}`);
  });

  test('the same on 320, 360 and 414 px, the ticket\'s widths', () => {
    for (const V of [320, 360, 414]) {
      for (const pct of PCTS) {
        const R = R_OF(pct);
        if (on(V, R)) continue;
        for (const font of ['fallback', 'wider']) assert.ok(sheetWidth(V, R) >= need(WORD_EM.en[font], R), `${font}, ${V} px at ${pct} %`);
      }
    }
  });
});

// ==========================================================================
// What the run in Chromium found, 56d1509 (before) and this commit (after).
// ==========================================================================
const MEASURED = {
  // The English and Thai sheet in every setup, every box filled in, at 320,
  // 360 and 414 px and 100 to 200 % text (root font size, 1 % steps): 1212
  // points per language and font. cardPast: points with a card more than
  // 0.01 px past the sheet's edge (the page's content edge), and the most,
  // in px. inCard: the furthest an element or line of text ran past its
  // card's text area (sub-pixel text edges). sideways: points where the
  // page scrolled sideways. queryOn: width and size points with the query
  // on, per setup (Chromium's computed style).
  sweep: {
    points: 1212,
    queryOn: { before: 211, after: 232 },
    before: {
      en: { fallback: { cardPast: [4, 0.23], sideways: 0 }, wider: { cardPast: [36, 7.95], sideways: 0 } },
      th: { fallback: { cardPast: [0, 0], sideways: 0 }, wider: { cardPast: [0, 0], sideways: 0 } },
    },
    after: {
      en: { fallback: { cardPast: [0, 0], inCard: 0.03, sideways: 0 }, wider: { cardPast: [0, 0], inCard: 0.03, sideways: 0 } },
      th: { fallback: { cardPast: [0, 0], inCard: 0.03, sideways: 0 }, wider: { cardPast: [0, 0], inCard: 0.03, sideways: 0 } },
    },
  },
  // The edge, finer: three-vessel, 320 to 480 px (8 px steps), every text
  // size in 0.1 % steps that makes the sheet 14.9em to 16.1em wide: 1957
  // points per language and font.
  edge: {
    points: 1957,
    before: { en: { fallback: [59, 0.91], wider: [739, 11.61] }, th: { fallback: [0, 0], wider: [0, 0] } },
    after: { en: { fallback: [0, 0], wider: [0, 0] }, th: { fallback: [0, 0], wider: [0, 0] } },
  },
  // The browser's own text size (CDP Page.setFontSizes) at 16 to 32 px,
  // every setup, 320, 360 and 414 px: 204 points per language and font.
  browserText: {
    points: 204,
    before: { en: { fallback: 0, wider: 4 }, th: { fallback: 0, wider: 0 } },
    after: { en: { fallback: 0, wider: 0 }, th: { fallback: 0, wider: 0 } },
  },
  // What the T35 batch card needed across, in em of the text, less its 2px
  // of border: (sheet + overhang - 2) / em at every edge point it ran past.
  need: { en: { fallback: [14.9453, 14.9495], wider: [15.3505, 15.3576] } },
  // After review 1: large-text-t43-tester.cjs --mode grid (320, 360, 414 px,
  // 100 to 200 % in 1 % steps, three-vessel, filled) on a copy of site.css
  // with the second rule's calc( spelt kalc(, as a browser that can't read
  // it would see it. Chromium kept both rules (8 rules each); the large-text
  // layout came on at T41's 15em, at the same points as at 56d1509, and the
  // cards past were 56d1509's (count, most px).
  unreadable: {
    points: 303,
    queryOn: 211,
    cardPast: { en: { fallback: [1, 0.234], wider: [9, 7.953] }, th: { fallback: [0, 0], wider: [0, 0] } },
  },
};

describe('T43: measured in Chromium, before and after', () => {
  test('before T43 the English batch card ran past the page\'s content edge; after, no card does, in English or Thai, either font', () => {
    for (const run of [MEASURED.sweep, MEASURED.edge]) assert.ok(run.points > 1000);
    assert.ok(MEASURED.sweep.before.en.wider.cardPast[0] > 0 && MEASURED.edge.before.en.fallback[1] > 0.5 && MEASURED.edge.before.en.wider[1] > 10);
    assert.ok(MEASURED.browserText.before.en.wider > 0);
    for (const lang of ['en', 'th']) {
      for (const font of ['fallback', 'wider']) {
        assert.deepEqual(MEASURED.sweep.after[lang][font].cardPast, [0, 0], `${lang} ${font}`);
        assert.ok(MEASURED.sweep.after[lang][font].inCard < 0.5, `${lang} ${font}`);
        assert.equal(MEASURED.sweep.after[lang][font].sideways, 0, `${lang} ${font}`);
        assert.deepEqual(MEASURED.edge.after[lang][font], [0, 0], `${lang} ${font}`);
        assert.equal(MEASURED.browserText.after[lang][font], 0, `${lang} ${font}`);
      }
    }
  });

  test('with the calc() unreadable, Chromium still switched at T41\'s 15em, on at the same points as before T43, as worked out from T41\'s rule', () => {
    const points = [320, 360, 414].flatMap((V) => PCTS.map((pct) => [V, pct]));
    assert.equal(MEASURED.unreadable.points, points.length);
    assert.equal(MEASURED.unreadable.queryOn, MEASURED.sweep.queryOn.before);
    assert.equal(points.filter(([V, pct]) => onT41(V, R_OF(pct))).length, MEASURED.unreadable.queryOn);
    // What ran past is what ran past at 56d1509: the in-between sizes only.
    assert.ok(MEASURED.unreadable.cardPast.en.wider[0] > 0);
    for (const font of ['fallback', 'wider']) assert.deepEqual(MEASURED.unreadable.cardPast.th[font], [0, 0]);
  });

  test('the Thai sheet was clean before and still is', () => {
    for (const font of ['fallback', 'wider']) {
      assert.deepEqual(MEASURED.sweep.before.th[font].cardPast, [0, 0]);
      assert.deepEqual(MEASURED.edge.before.th[font], [0, 0]);
    }
  });
});
