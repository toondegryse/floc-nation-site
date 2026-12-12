// T45 tester checks: the brew day sheet's "The batch" card fits on 280 to
// 288 px screens and zoomed phones (docs/css/site.css at 3cc6e8d, against
// its parent 588c93c).
//
// The builder's tests (large-text-t45.test.js) pin the two rules and model
// where the brew date row wraps. These tests record an independent run in
// Chromium, before and after, for each part of the ticket's done-when and
// the review's checks, and check that the former T43 todo is a plain test.
//
// The run: tests/large-text-t45-tester.cjs (hand-run, Playwright), 12 Dec
// 2026, Chromium 158.0.8127.107, --docs the T45 checkout and --base a
// "git archive 588c93c docs" copy, each served on its own local port.
// Network off, so the fonts were the fallbacks: Inter SemiBold for the
// English labels, Loma for Thai. "wider": --font swapped for DejaVu Sans,
// the widest installed sans for these labels (wider than Manrope; no Thai
// letters, so Thai stays on Loma). "stress": DejaVu Sans with 0.1em
// letter-spacing, far wider than any real font, to try the claim that the
// fix holds at any font width. Every brew day point: all four setups, boxes
// blank and filled (8 states). A card is "past" when it runs more than
// 0.01 px past the page's content edge (the sheet's own box).
//
// Node's built-in runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const KEYS = ['en fallback', 'en wider', 'en stress', 'th fallback', 'th wider', 'th stress'];
const zeros = Object.fromEntries(KEYS.map((k) => [k, 0]));

const MEASURED = {
  browser: 'Chromium 158.0.8127.107',
  // --mode band, once on each copy: 280 to 320 px (1 px), the root at 100 to
  // 101 % (0.05 %, 21 sizes): 41 x 21 x 8 = 6888 points per language and
  // font. on: the large-text layout on (sheet under 15em, or the T43 calc()).
  band: {
    points: 6888,
    on: 1648,
    before: {
      past: { ...zeros, 'en fallback': 24, 'en wider': 336, 'en stress': 1064 },
      pastMax: { 'en fallback': 1.203, 'en wider': 7.719, 'en stress': 14.125 },
      // Width/size points (any state) with a card past, and those at 100 %.
      pastAt: { 'en fallback': 3, 'en wider': 42, 'en stress': 133 },
      pastAt100: {
        'en fallback': [280, 281],
        'en wider': [280, 281, 282, 283, 284, 285, 286, 287],
        'en stress': [280, 281, 282, 283, 284, 285, 286, 287, 288, 289, 290, 291, 292, 293, 294],
      },
    },
    after: {
      past: { ...zeros },
      // The brew date box under its label with the large-text layout off.
      wrapped: { ...zeros, 'en fallback': 24, 'en wider': 336, 'en stress': 1064 },
      // The width/size points where it wrapped are the points past before,
      // one for one, in every language and font.
      wrappedAtSameAsPastBefore: true,
      inCard: 0.027, // the furthest anything ran past its card's text area (also before)
      anyPastEdge: 0,
      sideways: 0,
    },
  },
  // --mode zoom, once on each copy, 100 % text. css: CSS zoom on the root
  // of 360, 390, 412 and 430 px screens, leaving 280.0 to 290.0 CSS px in
  // 0.1 px steps (101 x 4 x 8 = 3232 points per language and font). dpr:
  // 280 to 290 CSS px (1 px) at device pixel ratios 1.5, 2, 2.625, 3 and 4.5
  // (440 points). Lengths in CSS px.
  zoom: {
    css: {
      points: 3232,
      before: { past: { ...zeros, 'en fallback': 200, 'en wider': 2296, 'en stress': 3232 }, pastMax: { 'en fallback': 0.693, 'en wider': 7.219, 'en stress': 13.611 } },
      after: { past: { ...zeros }, wrapped: { ...zeros, 'en fallback': 200, 'en wider': 2296, 'en stress': 3232 }, wrappedCss: { 'en fallback': [280, 280.7], 'en wider': [280, 287.2], 'en stress': [280, 290] }, inCard: 0.025, sideways: 0 },
      on: 0,
    },
    dpr: {
      points: 440,
      before: { past: { ...zeros, 'en fallback': 80, 'en wider': 320, 'en stress': 440 }, pastMax: { 'en fallback': 1.203, 'en wider': 7.719, 'en stress': 14.125 } },
      after: { past: { ...zeros }, wrapped: { ...zeros, 'en fallback': 80, 'en wider': 320, 'en stress': 440 }, wrappedCss: { 'en fallback': [280, 281], 'en wider': [280, 287], 'en stress': [280, 290] }, inCard: 0.016, sideways: 0 },
      on: 0,
    },
  },
  // --mode normal: 100 % text, all 16 pages, 588c93c against T45, every
  // element's box and every line of text (tolerance 0.001 px), 280 to 1280
  // px in 1 px steps, fallback and wider fonts; the brew day pages in 8
  // states each, the others as they load: 60060 comparisons, 24284260
  // entries. differAt: the widths where anything differs.
  normal: {
    pages: 16,
    widths: [280, 1280, 1],
    compared: 60060,
    entries: 24284260,
    differ: 80,
    differAt: { 'brew-day.html fallback': [280, 281], 'brew-day.html wider': [280, 281, 282, 283, 284, 285, 286, 287] },
    sideways: { base: 0, docs: 0 },
    // 280 to 288 px again with every changed entry sorted (--from 280 --to
    // 290): outside #sheet only the Print button and the footer moved, and
    // only down the page (by the brew date box's extra line); the cards ran
    // past by up to this much before and 0 after.
    detail: {
      outsideAcross: 0,
      outsideDownOnly: ['body', 'main#main', 'div.container', 'div.sheet__actions', 'button#print-sheet', 'footer and its links'],
      cardsPastBefore: { 'fallback 280': 1.203, 'fallback 281': 0.203, 'wider 280': 7.719, 'wider 287': 0.719 },
      cardsPastAfter: 0,
    },
  },
  // --mode large: the root at 150 and 200 %, and the browser's own text size
  // (CDP Page.setFontSizes) at 24 and 32 px; 280 to 480 px (1 px); English
  // and Thai, three fonts, 8 states: 38592 points. on: the large-text layout
  // on; ownLineOn: points where every label that shows sits above its box.
  // sheetDiffer: points where any box or line in #sheet differs from 588c93c.
  large: {
    points: 38592,
    on: 35040,
    ownLineOn: 35040,
    besideOn: 0,
    past: 0,
    inCard: 0.016,
    sideways: 0,
    sheetDiffer: 0,
  },
  // --mode print: 96 PDFs per copy (English and Thai, 4 setups, blank and
  // filled, A4 and Letter, root 100, 150 and 200 %): page counts (2 to 6)
  // and bytes with /CreationDate, /ModDate, /ID and the server's origin
  // taken out. And in print media at 680 and 703 px (the A4 and Letter text
  // widths) at the same three sizes, 96 points: every element's box and
  // every computed style (sorted: Chromium lists custom properties in a
  // different order from one load to the next).
  print: {
    pdfs: 96,
    pagesDiffer: 0,
    bytesDiffer: 0,
    pages: { 2: 32, 3: 8, 4: 24, 5: 4, 6: 28 },
    mediaPoints: 96,
    styleDiffer: 0,
    boxDiffer: 0,
  },
  // --mode where: site.css served with ":where(" made ":wehre(" (an older
  // browser that can't read it), and with only the label rule's made so.
  where: {
    cssom: {
      docs: { rules: 2, dateLabel: '1 0px', dateField: 'wrap' },
      bothUnreadable: { rules: 0, dateLabel: '0 auto', dateField: 'nowrap' },
      labelRuleUnreadable: { rules: 1, dateLabel: '0 auto', dateField: 'wrap' },
    },
    // Both unreadable against 588c93c, every element's box and line: 100 %
    // on 280 to 480 px (1 px), and 100 to 200 % (5 %) at 320, 360, 414 px;
    // English and Thai, fallback and wider, 8 states. The 13 that differed
    // were Thai at 120 % only: see grid below for what they are.
    both: { compared: 8448, differ: 13, differAtSizes: [120] },
    // Only the wrap rule kept: the brew date box goes under its label at 100
    // % [from, to, how many px] — on screens where it fits beside it today.
    // That is why the two rules must drop together, and they do.
    labelOnlyWrappedAt: { 'en fallback': [280, 319, 40], 'en wider': [280, 334, 55], 'th fallback': [280, 293, 14], 'th wider': [280, 293, 14] },
  },
  // --mode grid: every size 100 to 200 % (1 %) on 280 to 480 px (2 px),
  // three-vessel filled and biab blank, English and Thai, fallback and
  // wider: 81608 points. #sheet of T45 (docs), of the :where() variant and
  // of a second load of 588c93c (base2), each against 588c93c. base2 shows
  // Chromium's own load-to-load noise: hint paragraphs of later cards
  // reflow at 120 %, and the card headings' text moves by up to 0.109 px at
  // a few sizes above 160 %. sizes: where any entry differs, by language.
  grid: {
    points: 81608,
    docs: { differ: 207, sizes: { en: [100, 120, 168, 198], th: [120, 168, 198, 199] } },
    where: { differ: 184, sizes: { en: [120, 168, 198], th: [120, 184, 199] } },
    base2: { differ: 181, sizes: [120, 168, 198, 199], bySize: { en: [120, 168, 198], th: [120, 199] } },
    // Above 160 %: text only, at most this far, in all three.
    above160Max: { docs: 0.109, where: 0.109, base2: 0.109 },
    // At 120 % the first entries that differ are the same hint paragraphs
    // in all three (the setup hint, the additions note, the OG hint).
    at120First: ['text "The steps below chan"', 'text "Hops and other addit"', 'text "Write it like 1.050."'],
    // Away from 100 %, the batch card's own row (Recipe, Brew date, Batch
    // size: labels, boxes, text) never differs; only its heading text, by at
    // most 0.078 px, as in base2.
    batchRowAway100: 0,
    batchHeadingAway100Max: { docs: 0.078, base2: 0.078 },
    // At 100 %: English only (the band and normal runs above give the
    // widths), never Thai.
    at100Langs: ['en'],
  },
  // --mode labels: English and Thai, fallback and wider, at 280, 284, 288,
  // 300, 360 and 1280 px (100 %), 320 px at 200 % and 414 px at 150 %: a
  // click on the Recipe, Brew date, Batch size and Boil length labels.
  labels: {
    clicks: 128,
    focused: 128,
    tab: 'recipe > brew-date > batch-size', // at all 32 points
    // Computed: at 100 % the brew date label is flex 1 1 0px in a field that
    // wraps; Recipe (its box grows) keeps flex-grow 0, flex-basis auto, no
    // wrap. In the large-text layout the query's flex-basis 100% wins.
    flexAt100: 'date label 1 1 0px, field wrap; recipe label 0 auto, field nowrap',
    flexLarge: 'date label 1 1 100%, field wrap; recipe label 0 100%, field wrap',
  },
};

const sumOf = (o) => Object.values(o).reduce((a, b) => a + b, 0);

// ==========================================================================
describe('T45 tester: the done-when, measured in Chromium', () => {
  test('before T45 the English batch card ran past the content edge at 100 % on 280 to 281 px (Inter) and 280 to 287 px (DejaVu Sans), and just above 100 %; Thai never did', () => {
    const b = MEASURED.band.before;
    assert.deepEqual(b.pastAt100['en fallback'], [280, 281]);
    assert.deepEqual(b.pastAt100['en wider'], [280, 281, 282, 283, 284, 285, 286, 287]);
    assert.ok(b.pastMax['en fallback'] > 1 && b.pastMax['en wider'] > 7);
    for (const k of ['th fallback', 'th wider', 'th stress']) assert.equal(b.past[k], 0, k);
    // So the run can see the bug: the check is not blind.
    assert.ok(b.past['en fallback'] > 0 && b.past['en wider'] > 0);
  });

  test('at 100 % text on 280 to 320 px (1 px) and at 100 to 101 % text (0.05 %), no card runs past the content edge: English and Thai, fallback and wider font, every setup, blank and filled', () => {
    const { band } = MEASURED;
    assert.equal(band.points, 41 * 21 * 8);
    for (const k of KEYS) assert.equal(band.after.past[k], 0, k);
    assert.equal(band.after.anyPastEdge, 0);
    assert.equal(band.after.sideways, 0);
    assert.ok(band.after.inCard < 0.05, 'nothing past its card\'s text area beyond layout rounding');
  });

  test('with page zoom leaving 280 to 290 CSS px at 100 % text, no card runs past the content edge (CSS zoom on 360 to 430 px screens in 0.1 px steps, and device pixel ratios 1.5 to 4.5)', () => {
    for (const [name, z] of Object.entries(MEASURED.zoom)) {
      for (const k of KEYS) assert.equal(z.after.past[k], 0, `${name} ${k}`);
      assert.equal(z.after.sideways, 0, name);
      assert.ok(z.after.inCard < 0.05, name);
      assert.equal(z.on, 0, `${name}: the large-text layout is off throughout, so the fix alone holds the card`);
      // Before T45 the same run found the card past in English.
      assert.ok(z.before.past['en fallback'] > 0 && z.before.pastMax['en wider'] > 7, name);
    }
    assert.deepEqual(MEASURED.zoom.css.after.wrappedCss['en wider'], [280, 287.2]);
  });

  test('a font far wider than Manrope (DejaVu Sans with 0.1em letter-spacing): no card runs past either, at any of the sizes or zooms above', () => {
    assert.ok(MEASURED.band.before.pastMax['en stress'] > 14);
    assert.equal(MEASURED.band.after.past['en stress'], 0);
    assert.equal(MEASURED.zoom.css.after.past['en stress'], 0);
    assert.equal(MEASURED.zoom.dpr.after.past['en stress'], 0);
  });

  test('the brew date box goes under its label only where the card ran past before, point for point, and only in English', () => {
    const { band, zoom } = MEASURED;
    assert.equal(band.after.wrappedAtSameAsPastBefore, true);
    for (const k of KEYS) {
      assert.equal(band.after.wrapped[k], band.before.past[k], `band ${k}`);
      assert.equal(zoom.css.after.wrapped[k], zoom.css.before.past[k], `zoom ${k}`);
      assert.equal(zoom.dpr.after.wrapped[k], zoom.dpr.before.past[k], `dpr ${k}`);
    }
    for (const k of ['th fallback', 'th wider', 'th stress']) assert.equal(band.after.wrapped[k], 0, k);
  });
});

// ==========================================================================
describe('T45 tester: nothing else moves', () => {
  test('at 100 % from 288 to 1280 px (1 px steps) nothing moves on any of the 16 pages, with either font: every element\'s box and every line of text', () => {
    const n = MEASURED.normal;
    assert.equal(n.pages, 16);
    assert.equal(n.compared, 2 * (14 + 2 * 8) * 1001);
    for (const widths of Object.values(n.differAt)) for (const V of widths) assert.ok(V <= 287, `${V} px`);
    assert.deepEqual(Object.keys(n.differAt), ['brew-day.html fallback', 'brew-day.html wider'], 'English brew day sheet only');
    assert.equal(n.differ, 8 * (2 + 8), 'every state at each listed width, nothing else');
    assert.deepEqual(n.sideways, { base: 0, docs: 0 });
  });

  test('at 280 to 287 px only the English brew day sheet changes: its cards come back inside the content edge, and below the sheet things only move down', () => {
    const d = MEASURED.normal.detail;
    assert.equal(d.outsideAcross, 0);
    assert.equal(d.cardsPastAfter, 0);
    for (const v of Object.values(d.cardsPastBefore)) assert.ok(v > 0);
  });

  test('from 101 to 200 % text on 280 to 480 px the sheet changes nowhere the rule could reach: every difference from 588c93c is one 588c93c also shows against itself', () => {
    const g = MEASURED.grid;
    assert.equal(g.points, 101 * 101 * 8);
    assert.equal(g.batchRowAway100, 0);
    assert.ok(g.batchHeadingAway100Max.docs <= g.batchHeadingAway100Max.base2);
    // Sizes away from 100 % where T45 differed are noise sizes: 120 %, where
    // the same paragraphs reflow in 588c93c against itself, or above 160 %,
    // where only text moves, by no more than it does in 588c93c.
    for (const lang of ['en', 'th']) {
      for (const s of g.docs.sizes[lang].filter((x) => x !== 100)) {
        assert.ok(s === 120 || s > 160, `${lang} ${s} %`);
        if (s > 160) assert.ok(g.above160Max.docs <= g.above160Max.base2, `${lang} ${s} %`);
      }
    }
    assert.ok(g.base2.sizes.includes(120) && g.base2.differ > 0, 'the noise is real: 588c93c differs from itself');
    assert.deepEqual(g.at100Langs, ['en']);
    assert.ok(!g.docs.sizes.th.includes(100));
  });
});

// ==========================================================================
describe('T45 tester: large text and print', () => {
  test('at 150 and 200 % text (root and browser text size), wherever the large-text layout is on, every label sits on its own line above its box', () => {
    const l = MEASURED.large;
    assert.equal(l.points, 2 * 3 * 4 * 8 * 201);
    assert.ok(l.on > 0.9 * l.points);
    assert.equal(l.ownLineOn, l.on);
    assert.equal(l.besideOn, 0);
  });

  test('at 150 and 200 % text no card runs past the content edge, nothing runs past its card, the page never scrolls sideways, and the sheet is box for box as at 588c93c', () => {
    const l = MEASURED.large;
    assert.equal(l.past, 0);
    assert.ok(l.inCard < 0.05);
    assert.equal(l.sideways, 0);
    assert.equal(l.sheetDiffer, 0);
  });

  test('the brew day sheet prints exactly as at 588c93c: page counts, PDF bytes, and every element\'s box and computed style in print media', () => {
    const p = MEASURED.print;
    assert.equal(p.pdfs, 2 * 8 * 2 * 3);
    assert.equal(p.pagesDiffer, 0);
    assert.equal(p.bytesDiffer, 0);
    assert.equal(sumOf(p.pages), p.pdfs);
    assert.equal(p.mediaPoints, 2 * 8 * 2 * 3);
    assert.equal(p.styleDiffer, 0);
    assert.equal(p.boxDiffer, 0);
  });
});

// ==========================================================================
describe('T45 tester: the rule\'s edges', () => {
  test('a browser that can\'t read :where() drops both rules, and lays the sheet out as 588c93c did', () => {
    const w = MEASURED.where;
    assert.equal(w.cssom.docs.rules, 2);
    assert.deepEqual(w.cssom.bothUnreadable, { rules: 0, dateLabel: '0 auto', dateField: 'nowrap' });
    assert.ok(w.both.compared > 8000);
    // The only differences are Chromium's own noise at 120 % (grid below):
    // 588c93c against a second load of itself differs there too.
    assert.deepEqual(w.both.differAtSizes, [120]);
    assert.ok(MEASURED.grid.base2.sizes.includes(120));
  });

  test('the two rules must go together: the wrap rule alone would put the brew date box under its label on screens up to 319 px (Inter) and 334 px (DejaVu Sans)', () => {
    const w = MEASURED.where;
    assert.equal(w.cssom.labelRuleUnreadable.rules, 1);
    assert.ok(w.labelOnlyWrappedAt['en fallback'][1] > 288);
    assert.ok(w.labelOnlyWrappedAt['en wider'][1] > 288);
  });

  test('labels still tie to their boxes: a click on each label focuses its box, and Tab goes Recipe, Brew date, Batch size, wrapped or not', () => {
    const l = MEASURED.labels;
    assert.equal(l.focused, l.clicks);
    assert.equal(l.clicks, 2 * 2 * 8 * 4);
    assert.match(l.flexAt100, /^date label 1 1 0px, field wrap; recipe label 0 auto, field nowrap$/);
    assert.match(l.flexLarge, /^date label 1 1 100%/);
  });
});

// ==========================================================================
describe('T45 tester: the former T43 todo', () => {
  const src = readFileSync(new URL('large-text-t43-tester.test.js', import.meta.url), 'utf8');
  const title = 'at 100 % (and up to 100.4 %) on 280 to 288 px, the English batch card stays inside the page\\\'s content edge';

  test('the 280 to 288 px test in large-text-t43-tester.test.js is a plain test now, with no todo option', () => {
    const at = src.indexOf(`test('${title}'`);
    assert.ok(at >= 0, 'the test is still there, under the same name');
    assert.ok(src.startsWith(`test('${title}', () => {`, at), 'no options object between the name and the function');
    assert.doesNotMatch(src, /\btodo\s*:/);
    assert.doesNotMatch(src, /\b(test|it)\.todo\(/);
  });
});
