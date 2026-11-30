// T34 tester checks: the unit converter (docs/units.html, docs/th/units.html).
//
// These fill gaps the builder's tests leave:
//   - the maths checked against figures worked out here from PROJECT.md's
//     own numbers (the builder's tests compare units.js with itself or with
//     its own exported constants);
//   - the five PROJECT.md checks the other way round too, in both languages;
//   - fuzzing: odd text, pastes, huge strings and random figures in every
//     box never put NaN, Infinity, "-0" or an exponent on the page or in the
//     screen-reader line, and an error only ever sits on the box typed in;
//   - every limit at, and one shown step past, each end in every unit, with
//     the rest of the card emptied and the other cards untouched;
//   - the "type it back" claim at the resolution each box shows, near both
//     ends of every range and across it;
//   - the bottom note on gravity and Plato, and the UK gallon figure;
//   - that the Latin unit letters allowed on th/units.html (pages.test.js)
//     only sit after the boxes, nowhere else on the page;
//   - keyboard order, and the CSP and noindex against every other page.
//
// Checked in a real browser too (Chromium via Playwright, fallback fonts
// because Google Fonts can't load here): typing in both languages, errors
// and ARIA, the screen-reader line timing, Tab order and focus ring,
// contrast, 360 and 320 px with errors showing, the menu and language
// switch, and the Tools page link. That run is in the T34 tester report, not
// here: npm test has no browser.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { FIELDS, FIELD_IDS, computeUnitsView, unitsAnnouncement } from '../docs/js/units-page.js';
import { GROUPS, UNITS } from '../docs/js/units.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const PROJECT_MD = read('../PROJECT.md');
const PAGE = { en: read('../docs/units.html'), th: read('../docs/th/units.html') };
const LANGS = ['en', 'th'];

// --------------------------------------------------------------------------
// Our own figures, from PROJECT.md ("Unit converter reference"), not from
// units.js.
// --------------------------------------------------------------------------

const L_PER_GAL = 3.785411784;
const G_PER_OZ = 28.349523125;
const G_PER_LB = 453.59237;
const BAR_PER_PSI = 0.0689475729;
const platoOf = (sg) => -616.868 + 1111.14 * sg - 630.272 * sg ** 2 + 135.997 * sg ** 3;
const sgOf = (p) => 1 + p / (258.6 - (p / 258.2) * 227.1);

// Every unit expressed in the metric unit of its card, and back.
const TO_METRIC = {
  celsius: (c) => c,
  fahrenheit: (f) => ((f - 32) * 5) / 9,
  litres: (l) => l,
  usGallons: (g) => g * L_PER_GAL,
  grams: (g) => g,
  ounces: (oz) => oz * G_PER_OZ,
  pounds: (lb) => lb * G_PER_LB,
  bar: (b) => b,
  psi: (p) => p * BAR_PER_PSI,
  sg: (s) => s,
  plato: (p) => sgOf(p),
};
const FROM_METRIC = {
  celsius: (c) => c,
  fahrenheit: (c) => (c * 9) / 5 + 32,
  litres: (l) => l,
  usGallons: (l) => l / L_PER_GAL,
  grams: (g) => g,
  ounces: (g) => g / G_PER_OZ,
  pounds: (g) => g / G_PER_LB,
  bar: (b) => b,
  psi: (b) => b / BAR_PER_PSI,
  sg: (s) => s,
  plato: (s) => platoOf(s),
};
const exact = (from, value, to) => FROM_METRIC[to](TO_METRIC[from](value));

// The decimals and limits the ticket gives (T34, "What the builder did").
const DECIMALS = { celsius: 1, fahrenheit: 1, litres: 2, usGallons: 2, grams: 1, ounces: 2, pounds: 2, bar: 3, psi: 1, sg: 4, plato: 2 };
const LIMITS = {
  celsius: [-20, 110], fahrenheit: [-4, 230],
  litres: [0, 1000], usGallons: [0, 264.17],
  grams: [0, 200000], ounces: [0, 7054.79], pounds: [0, 440.92],
  bar: [0, 10], psi: [0, 145],
  sg: [0.98, 1.2], plato: [-5.26, 43.91],
};
// How each limit is written in its message, so it can be typed back as it is.
const LIMIT_TEXT = (unit, n) => (unit === 'sg' ? n.toFixed(3) : String(n));

const groupOf = (unit) => UNITS[unit].group;
const mates = (unit) => GROUPS[groupOf(unit)].filter((u) => u !== unit);
const view = (unit, typed, lang = 'en', others = {}) =>
  computeUnitsView({ ...others, [unit]: typed }, { lang, sources: { [groupOf(unit)]: unit } });
const fixed = (n, d) => {
  const s = n.toFixed(d);
  return /^-0(\.0*)?$/.test(s) ? s.slice(1) : s;
};
const PLAIN_FIGURE = /^-?\d+(\.\d+)?$/;

// A small seeded random source, so every run checks the same figures.
function randomSource(seed) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

// ==========================================================================
// The maths, against our own figures
// ==========================================================================

describe('T34 tester: the converter maths against figures worked out from PROJECT.md', () => {
  test('PROJECT.md gives the factors and formulas used here', () => {
    for (const text of ['(°F − 32) × 5 ÷ 9', '3.785411784 L', '28.349523125 g', '453.59237 g', '0.0689475729 bar',
      '−616.868 + 1111.14·SG − 630.272·SG² + 135.997·SG³', 'SG = 1 + B ÷ (258.6 − (B ÷ 258.2 × 227.1))']) {
      assert.ok(PROJECT_MD.includes(text), text);
    }
  });

  // [box typed in, figure typed, box filled, figure shown]: the five checks,
  // then the same five typed the other way round.
  const CHECKS = [
    ['usGallons', '5', 'litres', '18.93'],
    ['fahrenheit', '68', 'celsius', '20.0'],
    ['psi', '12', 'bar', '0.827'],
    ['sg', '1.050', 'plato', '12.39'],
    ['plato', '12', 'sg', '1.0484'],
    ['litres', '18.93', 'usGallons', '5.00'],
    ['celsius', '20', 'fahrenheit', '68.0'],
    ['bar', '0.827', 'psi', '12.0'],
    ['plato', '12.39', 'sg', '1.0500'],
  ];
  for (const lang of LANGS) {
    for (const [from, typed, to, shown] of CHECKS) {
      test(`${lang}: ${typed} typed in ${from} shows ${shown} in ${to}`, () => {
        const v = view(from, typed, lang);
        assert.deepEqual(v.errors, {});
        assert.equal(v.filled[to], shown);
      });
    }
  }

  test('SG 1.0484, as the page shows 12 °P, comes back within 0.01 °P of 12', () => {
    assert.ok(Math.abs(Number(view('sg', '1.0484').filled.plato) - 12) <= 0.01 + 1e-9);
  });

  // A spread of brewing figures and a seeded random sweep across each range,
  // in every unit, filling every other box of its card.
  const SPREAD = {
    celsius: ['-20', '-18', '-1.5', '0', '4', '12.5', '18', '20', '22.2', '65', '66.7', '78', '100', '110'],
    fahrenheit: ['-4', '0', '32', '34', '50', '64.4', '68', '150', '152', '170', '212', '230'],
    litres: ['0', '0.33', '1', '5', '10', '19', '20', '23', '25', '50', '100', '1000'],
    usGallons: ['0', '0.5', '1', '2.5', '5', '5.5', '6', '10', '15.5', '264.17'],
    grams: ['0', '0.5', '1', '14', '28', '28.3', '100', '454', '1000', '5000', '25000', '200000'],
    ounces: ['0', '0.25', '0.5', '1', '1.5', '2', '8', '16', '32', '160', '7054.79'],
    pounds: ['0', '0.25', '0.5', '1', '2.2', '5', '9.5', '10', '12', '50', '440.92'],
    bar: ['0', '0.35', '0.74', '0.827', '1', '1.12', '2', '2.5', '3.9', '10'],
    psi: ['0', '5', '10.8', '12', '12.9', '14.5', '16.3', '30', '145'],
    sg: ['0.980', '0.996', '1.000', '1.004', '1.010', '1.012', '1.040', '1.050', '1.060', '1.080', '1.100', '1.110', '1.150', '1.200'],
    plato: ['-5.26', '-1', '0', '1', '2.5', '10', '12', '12.5', '16', '20', '25', '30', '43.91'],
  };
  for (const unit of FIELDS) {
    test(`${unit}: every box it fills shows the figure worked out here, to the box's decimals`, () => {
      const rnd = randomSource(FIELDS.indexOf(unit) + 7);
      const [min, max] = LIMITS[unit];
      const randoms = Array.from({ length: 300 }, () => (min + (max - min) * rnd()).toFixed(1 + Math.floor(rnd() * 5)))
        .filter((t) => Number(t) >= min && Number(t) <= max);
      for (const typed of [...SPREAD[unit], ...randoms]) {
        const v = view(unit, typed);
        assert.deepEqual(v.errors, {}, `${typed} ${unit}`);
        for (const to of mates(unit)) {
          const shown = v.filled[to];
          const want = exact(unit, Number(typed), to);
          const d = DECIMALS[to];
          assert.match(shown, new RegExp(`^-?\\d+\\.\\d{${d}}$`), `${typed} ${unit} -> ${to} "${shown}"`);
          assert.ok(Math.abs(Number(shown) - want) <= 0.5 * 10 ** -d + 1e-9, `${typed} ${unit} -> ${to}: shows ${shown}, works out to ${want}`);
        }
      }
    });
  }

  test('Thai shows the same figures as English for every spread figure', () => {
    for (const unit of FIELDS) {
      for (const typed of SPREAD[unit]) assert.deepEqual(view(unit, typed, 'th').filled, view(unit, typed, 'en').filled, `${typed} ${unit}`);
    }
  });

  test('weight: ounces and pounds filled from grams agree with each other (16 ounces to the pound) within their rounding', () => {
    for (let g = 0; g <= 200000; g += 37.3) {
      const { filled } = view('grams', g.toFixed(1));
      assert.ok(Math.abs(Number(filled.ounces) / 16 - Number(filled.pounds)) <= 0.005 + 0.005 / 16 + 1e-9, `${g} g: ${filled.ounces} oz, ${filled.pounds} lb`);
    }
  });

  test('a figure that rounds to zero shows as 0, never "-0": just below 0 °C, 32 °F, SG 1.000 and just below 0 °P', () => {
    for (const [unit, typed, to, shown] of [
      ['celsius', '-0.01', 'fahrenheit', '32.0'],
      ['fahrenheit', '31.95', 'celsius', '0.0'],
      ['sg', '1.000', 'plato', '0.00'],
      ['plato', '-0.001', 'sg', '1.0000'],
      ['celsius', '-0', 'fahrenheit', '32.0'],
    ]) {
      assert.equal(view(unit, typed).filled[to], shown, `${typed} ${unit}`);
    }
  });
});

// ==========================================================================
// Fuzzing
// ==========================================================================

describe('T34 tester: odd and random input never breaks the page', () => {
  const ODD = [
    '0x14', '0X14', '1e3', '1E3', '2e1', ' 20 ', '\t20\n', ' ', '1,5', '1,000', '−5', '–5', '+5', '+', '-', '.', '-.', '.5', '5.',
    '-0', '-0.0', '00020', '0b10', '0o24', 'Infinity', '-Infinity', 'NaN', 'null', 'undefined', '1.050.', '1..0', '๒๐', '２０',
    '٢٠', '20°', '20 C', '5gal', '5 gal', '½', ' 20', '20​', '<b>1</b>', '1;2', '1 2', '1050', '980', '1200', '1200.4',
    '1012.5', '0980', '1.2e0', '0.000000001', '-0.000000001', '9'.repeat(400), '1' + '0'.repeat(320), `0.${'0'.repeat(400)}1`,
    `-${'9'.repeat(400)}`, 'a'.repeat(20000), `${'1'.repeat(20000)}x`,
  ];
  const rnd = randomSource(2026);
  const CHARS = '0123456789.-+e,x ';
  const RANDOM = [
    ...Array.from({ length: 1500 }, () => Array.from({ length: 1 + Math.floor(rnd() * 12) }, () => CHARS[Math.floor(rnd() * CHARS.length)]).join('')),
    ...Array.from({ length: 1500 }, () => String((rnd() - 0.5) * 10 ** Math.floor(rnd() * 12 - 4))),
  ];

  for (const lang of LANGS) {
    test(`${lang}: no box ever shows NaN, Infinity, "-0", an exponent or a long figure`, () => {
      for (const unit of FIELDS) {
        for (const typed of [...ODD, ...RANDOM]) {
          for (const [to, shown] of Object.entries(view(unit, typed, lang).filled)) {
            if (shown === '') continue;
            assert.ok(PLAIN_FIGURE.test(shown) && !/^-0(\.0+)?$/.test(shown) && shown.length <= 10, `${JSON.stringify(typed.slice(0, 30))} in ${unit} -> ${to} "${shown}"`);
          }
        }
      }
    });

    test(`${lang}: an error only ever sits on the box typed in, and empties the rest of its card`, () => {
      for (const unit of FIELDS) {
        for (const typed of [...ODD, ...RANDOM]) {
          const v = view(unit, typed, lang);
          const at = Object.keys(v.errors);
          if (at.length === 0) continue;
          assert.deepEqual(at, [unit], `${JSON.stringify(typed.slice(0, 30))} in ${unit}`);
          for (const m of mates(unit)) assert.equal(v.filled[m], '', `${JSON.stringify(typed.slice(0, 30))} in ${unit}: ${m}`);
        }
      }
    });

    test(`${lang}: error messages are short and never show NaN, Infinity, undefined or an unfilled {slot}`, () => {
      for (const unit of FIELDS) {
        for (const typed of [...ODD, ...RANDOM]) {
          const message = view(unit, typed, lang).errors[unit];
          if (message === undefined) continue;
          assert.ok(message.length <= 90, `${JSON.stringify(typed.slice(0, 30))} in ${unit}: ${message.length} characters`);
          assert.doesNotMatch(message, /NaN|Infinity|undefined|[{}]|e\+/, `${JSON.stringify(typed.slice(0, 30))} in ${unit}`);
        }
      }
    });

    test(`${lang}: the screen-reader line never says NaN, Infinity, undefined or an unfilled {slot}`, () => {
      for (const unit of FIELDS) {
        let before = null;
        for (const typed of [...ODD, ...RANDOM]) {
          const v = view(unit, typed, lang);
          const line = unitsAnnouncement(v, before, lang);
          assert.doesNotMatch(line, /NaN|Infinity|undefined|[{}]/, `${JSON.stringify(typed.slice(0, 30))} in ${unit}`);
          assert.ok(line.length <= 120, `${JSON.stringify(typed.slice(0, 30))} in ${unit}: "${line.slice(0, 60)}…"`);
          before = v;
        }
      }
    });
  }

  test('a bad figure in one card leaves the figures in every other card as they were', () => {
    const good = { celsius: '20', litres: '23', grams: '28', bar: '1', sg: '1.050' };
    const sources = { temperature: 'celsius', volume: 'litres', weight: 'grams', pressure: 'bar', gravity: 'sg' };
    const all = computeUnitsView(good, { sources });
    for (const unit of FIELDS) {
      for (const bad of ['abc', '1e3', '-999999', '0x14']) {
        const v = computeUnitsView({ ...good, [unit]: bad }, { sources: { ...sources, [groupOf(unit)]: unit } });
        for (const other of FIELDS.filter((u) => groupOf(u) !== groupOf(unit))) {
          assert.equal(v.filled[other] ?? good[other], all.filled[other] ?? good[other], `${bad} in ${unit}: ${other}`);
        }
      }
    }
  });
});

// ==========================================================================
// Limits
// ==========================================================================

describe('T34 tester: every limit, at the edge and one shown step past it', () => {
  test('the limits in units.js are the ones the ticket gives', async () => {
    const { RANGES } = await import('../docs/js/units.js');
    for (const unit of FIELDS) assert.deepEqual([RANGES[unit].min, RANGES[unit].max], LIMITS[unit], unit);
  });

  for (const unit of FIELDS) {
    const [min, max] = LIMITS[unit];
    const step = 10 ** -DECIMALS[unit];
    for (const lang of LANGS) {
      test(`${lang}: ${unit} takes ${min} and ${max} and fills the rest of its card`, () => {
        for (const n of [min, max]) {
          const v = view(unit, String(n), lang);
          assert.deepEqual(v.errors, {}, `${n}`);
          for (const m of mates(unit)) assert.match(v.filled[m], PLAIN_FIGURE, `${n} -> ${m}`);
        }
      });

      test(`${lang}: ${unit} turns down one step past each end, under its own box, with both limits in the message`, () => {
        for (const n of [min - step, max + step]) {
          const typed = n.toFixed(DECIMALS[unit]);
          const v = view(unit, typed, lang);
          assert.deepEqual(Object.keys(v.errors), [unit], typed);
          const message = v.errors[unit];
          assert.ok(message.includes(LIMIT_TEXT(unit, min)) && message.includes(LIMIT_TEXT(unit, max)), `${typed}: ${message}`);
          for (const m of mates(unit)) assert.equal(v.filled[m], '', `${typed} -> ${m}`);
        }
      });
    }
  }

  test('a gravity typed in points gets "Write gravity as 1.050, not 1050." at both ends of the points range', () => {
    assert.equal(view('sg', '1050').errors.sg, 'Write gravity as 1.050, not 1050.');
    assert.equal(view('sg', '980').errors.sg, 'Write gravity as 0.980, not 980.');
    assert.equal(view('sg', '1200').errors.sg, 'Write gravity as 1.200, not 1200.');
    assert.equal(view('sg', '1050', 'th').errors.sg, 'เขียนค่าเป็น 1.050 ไม่ใช่ 1050');
  });

  test('just outside the points range is out of range, not points', () => {
    assert.match(view('sg', '979').errors.sg, /between 0\.980 and 1\.200/);
    assert.match(view('sg', '1201').errors.sg, /between 0\.980 and 1\.200/);
  });

  test('a blank or spaces-only box empties its card with no error', () => {
    for (const unit of FIELDS) {
      for (const typed of ['', '   ', '\t']) {
        const v = view(unit, typed);
        assert.deepEqual(v.errors, {}, `${unit} ${JSON.stringify(typed)}`);
        for (const m of mates(unit)) assert.equal(v.filled[m], '', `${unit} ${JSON.stringify(typed)} -> ${m}`);
      }
    }
  });
});

// ==========================================================================
// The type-back claim
// ==========================================================================

describe('T34 tester: every figure the page fills in is taken when typed back', () => {
  // Each box at the resolution it shows: every figure within 300 steps of
  // each end, and 5000 more spread across the range. (Run in full outside
  // npm test: 5.6 million figures, none turned down.)
  for (const unit of FIELDS) {
    test(`${unit}: what it fills in is taken by the box it fills, near both ends and across the range`, () => {
      const [min, max] = LIMITS[unit];
      const d = DECIMALS[unit];
      const steps = Math.round((max - min) * 10 ** d);
      const at = (i) => (min + i / 10 ** d).toFixed(d);
      const indexes = new Set();
      for (let i = 0; i <= Math.min(300, steps); i += 1) {
        indexes.add(i);
        indexes.add(steps - i);
      }
      for (let k = 0; k <= 5000; k += 1) indexes.add(Math.round((steps * k) / 5000));
      for (const i of indexes) {
        const typed = at(i);
        const v = view(unit, typed);
        assert.deepEqual(v.errors, {}, `${typed} ${unit}`);
        for (const m of mates(unit)) {
          const back = view(m, v.filled[m]);
          assert.deepEqual(back.errors, {}, `${typed} ${unit} fills ${v.filled[m]} ${m}, which is turned down`);
        }
      }
    });
  }
});

// ==========================================================================
// The notes on the page
// ==========================================================================

describe('T34 tester: the notes on the page are right', () => {
  test('the UK gallon figure on the page is 4.54609 litres, rounded to 3 decimals', () => {
    assert.equal((4.54609).toFixed(3), '4.546');
    assert.ok(PAGE.en.includes('These are US gallons. A UK gallon is bigger: 4.546 litres.'));
    assert.ok(PAGE.th.includes('แกลลอนอังกฤษใหญ่กว่า คือ 4.546 ลิตร'));
  });

  test('the US/UK gallon note describes the gallons box, in both languages', () => {
    for (const lang of LANGS) {
      assert.match(PAGE[lang], /<p class="hint" id="volume-hint">[^<]*4\.546[^<]*<\/p>/);
      assert.match(PAGE[lang], /<input [^>]*id="us-gallons"[^>]*aria-describedby="volume-hint"/);
    }
  });

  test('the factors in the bottom note are PROJECT.md\'s, in both languages', () => {
    for (const lang of LANGS) {
      for (const figure of ['(°F − 32) × 5 ÷ 9', '3.785411784', '28.349523125', '453.59237', '0.0689475729']) {
        assert.ok(PAGE[lang].includes(figure), `${lang}: ${figure}`);
      }
    }
  });

  test('gravity to Plato and back, as the page shows them, comes back the same up to 1.110 and first differs between 1.110 and 1.125', () => {
    let first = null;
    for (let i = 9800; i <= 12000; i += 1) {
      const sg = (i / 10000).toFixed(4);
      const back = view('plato', view('sg', sg).filled.plato).filled.sg;
      if (back !== sg) {
        first = Number(sg);
        break;
      }
    }
    assert.ok(first > 1.11 && first < 1.125, `first gravity that comes back different: ${first}`);
  });

  test('the two gravity formulas differ by less than 0.00005 (half the last shown digit) up to 1.120, and by under 0.0005 even at 1.200', () => {
    for (let i = 9800; i <= 12000; i += 1) {
      const sg = i / 10000;
      const drift = Math.abs(sgOf(platoOf(sg)) - sg);
      if (sg <= 1.12) assert.ok(drift < 0.00005, `${sg}: ${drift}`);
      assert.ok(drift < 0.0005, `${sg}: ${drift}`);
    }
  });

  test('the note says so in both languages: about 1.110, a little', () => {
    assert.ok(PAGE.en.includes('Above about 1.110 the two drift apart a little.'));
    assert.ok(PAGE.th.includes('เมื่อค่าเกินประมาณ 1.110 สองสูตรนี้จะเริ่มให้ค่าต่างกันเล็กน้อย'));
  });
});

// ==========================================================================
// The pages
// ==========================================================================

const bodyPieces = (html) =>
  (html.match(/<body\b[^>]*>([\s\S]*)<\/body>/)?.[1] ?? '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .split(/<[^>]*>/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

describe('T34 tester: the Latin unit letters on th/units.html only sit after the boxes', () => {
  // pages.test.js lets '°F', 'L', 'gal', 'g', 'oz', 'lb', 'bar', 'SG' and
  // '°P' stay in Latin letters on th/units.html only. These checks keep that
  // exception to the unit after each box.
  const UNIT_SPAN = /<span class="input-unit__unit" aria-hidden="true">([^<]*)<\/span>/g;
  const LATIN_UNITS = ['°F', 'L', 'gal', 'g', 'oz', 'lb', 'bar', 'SG', '°P'];

  test('the unit after each box on th/units.html is the one on units.html, in the same place', () => {
    const units = (html) => [...html.matchAll(/<input [^>]*id="([^"]+)"[^>]*>\s*<span class="input-unit__unit" aria-hidden="true">([^<]*)<\/span>/g)].map((m) => [m[1], m[2]]);
    assert.equal(units(PAGE.th).length, FIELDS.length);
    assert.deepEqual(units(PAGE.th), units(PAGE.en));
    assert.deepEqual(units(PAGE.th), FIELDS.map((u) => [FIELD_IDS[u], UNITS[u].symbol]));
  });

  test('outside those unit spans, none of the Latin unit letters stand alone as text on th/units.html', () => {
    const rest = bodyPieces(PAGE.th.replace(UNIT_SPAN, ''));
    assert.deepEqual(rest.filter((s) => LATIN_UNITS.includes(s)), []);
  });

  test('the unit spans are hidden from screen readers, so the Thai label names each box', () => {
    const spans = [...PAGE.th.matchAll(/<span class="input-unit__unit"[^>]*>/g)].map((m) => m[0]);
    assert.equal(spans.length, FIELDS.length);
    for (const s of spans) assert.match(s, /aria-hidden="true"/);
  });
});

describe('T34 tester: keyboard order, CSP and noindex', () => {
  for (const lang of LANGS) {
    test(`${lang}: the boxes come in page order (metric first in each card) with no tabindex or autofocus to change it`, () => {
      const ids = [...PAGE[lang].matchAll(/<input\b[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
      assert.deepEqual(ids, FIELDS.map((u) => FIELD_IDS[u]));
      assert.doesNotMatch(PAGE[lang], /\stabindex=|\sautofocus\b/);
    });
  }

  test('both converter pages have the same CSP and noindex as every other page on the site', () => {
    const DOCS = new URL('../docs/', import.meta.url);
    const files = [
      ...readdirSync(DOCS).filter((f) => f.endsWith('.html')),
      ...readdirSync(new URL('th/', DOCS)).filter((f) => f.endsWith('.html')).map((f) => `th/${f}`),
    ];
    const csp = (h) => h.match(/<meta http-equiv="Content-Security-Policy"[^>]*>/)?.[0];
    const robots = (h) => h.match(/<meta name="robots"[^>]*>/g);
    for (const file of files.filter((f) => !/units\.html$/.test(f))) {
      const other = readFileSync(new URL(file, DOCS), 'utf8');
      for (const lang of LANGS) {
        assert.equal(csp(PAGE[lang]), csp(other), `${lang} vs ${file}`);
        assert.deepEqual(robots(PAGE[lang]), robots(other), `${lang} vs ${file}`);
      }
    }
    assert.deepEqual(robots(PAGE.en), ['<meta name="robots" content="noindex">']);
  });
});
