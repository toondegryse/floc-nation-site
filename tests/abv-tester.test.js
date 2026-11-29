// Tester checks for T26 (docs/js/abv.js), written apart from the builder's
// tests/abv.test.js. Every expected figure is worked out here from the
// formulas in PROJECT.md ("ABV reference") or copied from its table; none is
// taken from abv.js.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  AbvInputError,
  DEFAULT_CALIBRATION_C,
  ERROR_CODES,
  OG_RANGE,
  abvPercent,
  attenuationPercent,
  calculateAbv,
  correctGravity,
} from '../docs/js/abv.js';

// ---------------------------------------------------------------------------
// The formulas, written out from PROJECT.md
// ---------------------------------------------------------------------------

const fahrenheit = (c) => c * 1.8 + 32;
const k = (f) =>
  1.00130346 - 0.000134722124 * f + 0.00000204052596 * f * f - 0.00000000232820948 * f * f * f;
/** reading × k(sample) ÷ k(calibration), temperatures in °C. */
const corrected = (reading, sampleC, calibrationC = 20) =>
  (reading * k(fahrenheit(sampleC))) / k(fahrenheit(calibrationC));
const abvOf = (og, fg) => (og - fg) * 131.25;
const attenuationOf = (og, fg) => ((og - fg) / (og - 1)) * 100;

// PROJECT.md, "ABV reference", row by row.
const TABLE = [
  { og: '1.050', fg: '1.010', readAt: '20', hydrometer: '20', ogC: 1.05, fgC: 1.01, abv: 5.25, att: 80.0 },
  { og: '1.065', fg: '1.012', readAt: '20', hydrometer: '20', ogC: 1.065, fgC: 1.012, abv: 6.96, att: 81.5 },
  { og: '1.080', fg: '1.016', readAt: '20', hydrometer: '20', ogC: 1.08, fgC: 1.016, abv: 8.4, att: 80.0 },
  { og: '1.050', fg: '1.010', readAt: '30', hydrometer: '20', ogC: 1.0526, fgC: 1.0125, abv: 5.26, att: 76.2 },
  { og: '1.060', fg: '1.012', readAt: '15.6', hydrometer: '20', ogC: 1.0592, fgC: 1.0112, abv: 6.3, att: 81.1 },
];
const TOL = { gravity: 0.0005, abv: 0.05, att: 0.1 };

const PAGE_FIELDS = ['og', 'fg', 'sampleTempC', 'calibrationTempC'];

function near(actual, expected, tolerance, label) {
  assert.ok(Number.isFinite(actual), `${label}: got ${actual}`);
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: expected ${expected} ± ${tolerance}, got ${actual}`);
}

/** The AbvInputError fn throws, or null when it returns. Any other error fails the test. */
function caught(fn) {
  try {
    fn();
    return null;
  } catch (err) {
    assert.ok(err instanceof AbvInputError, `expected an AbvInputError, got ${err?.name}: ${err?.message}`);
    assert.ok(err instanceof RangeError, 'AbvInputError should be a RangeError');
    return err;
  }
}

function expectError(fn, field, code, label = '') {
  const err = caught(fn);
  assert.ok(err, `${label}expected ${field}/${code}, got a result`);
  assert.equal(`${err.field}/${err.code}`, `${field}/${code}`, `${label}${err.message}`);
  return err;
}

const VALID = { og: '1.050', fg: '1.010', sampleTempC: '', calibrationTempC: '' };
const run = (overrides) => calculateAbv({ ...VALID, ...overrides });

// For one field at a time: the other fields are good and can't clash with it.
const QUIET = { og: '1.200', fg: '1.000', sampleTempC: '20', calibrationTempC: '20' };
const runField = (field, value) => calculateAbv({ ...QUIET, [field]: value });

/** Small seeded random number generator (mulberry32), so a fuzz failure can be replayed. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A figure the page can show with toFixed(): finite, not -0, not negative, plain digits. */
function plainFigureProblem(n, digits) {
  if (!Number.isFinite(n)) return `not finite (${n})`;
  if (Object.is(n, -0)) return 'is -0';
  if (n < 0) return `negative (${n})`;
  const text = n.toFixed(digits);
  if (!/^\d+\.\d+$/.test(text)) return `toFixed gives ${text}`;
  return null;
}

// ---------------------------------------------------------------------------
// 1. Reference cases
// ---------------------------------------------------------------------------

describe('T26 tester: the five PROJECT.md reference cases', () => {
  TABLE.forEach((row, i) => {
    const name = `case ${i + 1} (OG ${row.og}, FG ${row.fg}, read at ${row.readAt} °C, hydrometer ${row.hydrometer} °C)`;
    const result = () =>
      calculateAbv({ og: row.og, fg: row.fg, sampleTempC: row.readAt, calibrationTempC: row.hydrometer });

    test(`${name}: corrected OG is ${row.ogC.toFixed(4)} ± 0.0005`, () => {
      near(result().correctedOg, row.ogC, TOL.gravity, 'corrected OG');
    });

    test(`${name}: corrected FG is ${row.fgC.toFixed(4)} ± 0.0005`, () => {
      near(result().correctedFg, row.fgC, TOL.gravity, 'corrected FG');
    });

    test(`${name}: ABV is ${row.abv.toFixed(2)} % ± 0.05`, () => {
      near(result().abvPercent, row.abv, TOL.abv, 'ABV');
    });

    test(`${name}: apparent attenuation is ${row.att.toFixed(1)} % ± 0.1`, () => {
      near(result().attenuationPercent, row.att, TOL.att, 'attenuation');
    });

    test(`${name}: every output equals the PROJECT.md formulas worked out here`, () => {
      const r = result();
      const og = corrected(Number(row.og), Number(row.readAt), Number(row.hydrometer));
      const fg = corrected(Number(row.fg), Number(row.readAt), Number(row.hydrometer));
      near(r.correctedOg, og, 1e-12, 'corrected OG');
      near(r.correctedFg, fg, 1e-12, 'corrected FG');
      near(r.abvPercent, abvOf(og, fg), 1e-9, 'ABV');
      near(r.attenuationPercent, attenuationOf(og, fg), 1e-9, 'attenuation');
      assert.equal(r.corrected, true);
    });
  });

  test('the PROJECT.md table agrees with its own formulas (so the reference itself is sound)', () => {
    for (const row of TABLE) {
      const og = corrected(Number(row.og), Number(row.readAt), Number(row.hydrometer));
      const fg = corrected(Number(row.fg), Number(row.readAt), Number(row.hydrometer));
      near(og, row.ogC, TOL.gravity, `${row.og} OG`);
      near(fg, row.fgC, TOL.gravity, `${row.fg} FG`);
      near(abvOf(og, fg), row.abv, TOL.abv, `${row.og} ABV`);
      near(attenuationOf(og, fg), row.att, TOL.att, `${row.og} attenuation`);
    }
  });

  test('the first three cases give the same figures with the sample temperature left blank', () => {
    for (const row of TABLE.slice(0, 3)) {
      const r = calculateAbv({ og: row.og, fg: row.fg, sampleTempC: '', calibrationTempC: '' });
      near(r.abvPercent, row.abv, TOL.abv, `${row.og} ABV`);
      near(r.attenuationPercent, row.att, TOL.att, `${row.og} attenuation`);
      assert.equal(r.corrected, false);
    }
  });
});

// ---------------------------------------------------------------------------
// 2. Temperature correction
// ---------------------------------------------------------------------------

const SPREAD_C = [0, 0.5, 4, 7.5, 10, 12.5, 15, 15.6, 17, 20, 22.2, 25, 27.5, 30, 33.3, 36, 38, 40];
const READINGS = [0.98, 0.995, 1.0, 1.012, 1.05, 1.08, 1.12, 1.2];

describe('T26 tester: hydrometer temperature correction', () => {
  for (const calibration of [20, 15.6]) {
    test(`correctGravity matches reading × k(sample) ÷ k(${calibration} °C) across 0 to 40 °C`, () => {
      const wrong = [];
      for (const reading of READINGS) {
        for (const sample of SPREAD_C) {
          const got = correctGravity(String(reading), String(sample), String(calibration));
          const want = corrected(reading, sample, calibration);
          if (!(Math.abs(got - want) <= 1e-12)) wrong.push(`${reading} at ${sample} °C: ${got}, want ${want}`);
        }
      }
      assert.deepEqual(wrong, []);
    });

    test(`a reading taken at the calibration temperature (${calibration} °C) comes back unchanged`, () => {
      for (const reading of READINGS) {
        assert.equal(correctGravity(String(reading), String(calibration), String(calibration)), reading);
        const r = calculateAbv({ og: '1.200', fg: String(reading), sampleTempC: calibration, calibrationTempC: calibration });
        assert.equal(r.correctedFg, reading);
        assert.equal(r.correctedOg, 1.2);
      }
    });

    test(`with a ${calibration} °C hydrometer, a warmer sample reads higher once corrected and a colder one lower`, () => {
      for (const sample of SPREAD_C) {
        const got = correctGravity('1.050', String(sample), String(calibration));
        if (sample > calibration) assert.ok(got > 1.05, `${sample} °C gave ${got}`);
        if (sample < calibration) assert.ok(got < 1.05, `${sample} °C gave ${got}`);
      }
    });
  }

  test('a reading taken at the calibration temperature comes back unchanged at every whole degree from 0 to 40 °C', () => {
    for (let t = 0; t <= 40; t += 1) {
      assert.equal(correctGravity('1.050', t, t), 1.05, `${t} °C`);
    }
  });

  test('calculateAbv corrects OG and FG by the same k ratio', () => {
    for (const sample of SPREAD_C) {
      const r = calculateAbv({ og: '1.070', fg: '1.015', sampleTempC: String(sample), calibrationTempC: '15.6' });
      const ratio = k(fahrenheit(sample)) / k(fahrenheit(15.6));
      near(r.correctedOg, 1.07 * ratio, 1e-12, `OG at ${sample} °C`);
      near(r.correctedFg, 1.015 * ratio, 1e-12, `FG at ${sample} °C`);
    }
  });

  test('a blank calibration temperature means a 20 °C hydrometer (worked out here from k(68 °F))', () => {
    assert.equal(DEFAULT_CALIBRATION_C, 20);
    for (const blank of ['', '   ', ' ', null, undefined]) {
      const r = calculateAbv({ og: '1.050', fg: '1.010', sampleTempC: '30', calibrationTempC: blank });
      near(r.correctedOg, (1.05 * k(86)) / k(68), 1e-12, JSON.stringify(blank));
    }
  });

  test('a blank sample temperature means no correction, even with a calibration temperature given', () => {
    for (const blank of ['', ' \t\n ', '　', null, undefined]) {
      const r = calculateAbv({ og: '1.050', fg: '1.010', sampleTempC: blank, calibrationTempC: '15.6' });
      assert.equal(r.correctedOg, 1.05);
      assert.equal(r.correctedFg, 1.01);
      assert.equal(r.corrected, false);
    }
  });
});

// ---------------------------------------------------------------------------
// 3. Input rules and edges
// ---------------------------------------------------------------------------

describe('T26 tester: gravity limits', () => {
  test('a starting gravity of exactly 1.000 is out of range on og', () => {
    for (const og of ['1.000', '1', '1.0000', ' 1.000 ', 1]) expectError(() => run({ og, fg: '0.990' }), 'og', 'out-of-range', `${og}: `);
  });

  test('a starting gravity of exactly 1.200 is accepted', () => {
    assert.equal(run({ og: '1.200' }).correctedOg, 1.2);
    assert.equal(run({ og: 1.2 }).correctedOg, 1.2);
  });

  test('a starting gravity just over 1.200 is out of range on og', () => {
    for (const og of ['1.2001', '1.201', '1.3']) expectError(() => run({ og }), 'og', 'out-of-range', `${og}: `);
  });

  test('a final gravity of exactly 0.980 is accepted', () => {
    assert.equal(run({ fg: '0.980' }).correctedFg, 0.98);
  });

  test('a final gravity of exactly 1.200 is accepted when the starting gravity is 1.200', () => {
    const r = run({ og: '1.200', fg: '1.200' });
    assert.equal(r.correctedFg, 1.2);
    assert.ok(Object.is(r.abvPercent, 0));
  });

  test('a final gravity just under 0.980 or just over 1.200 is out of range on fg', () => {
    for (const fg of ['0.9799', '0.979']) expectError(() => run({ fg }), 'fg', 'out-of-range', `${fg}: `);
    for (const fg of ['1.2001', '1.201']) expectError(() => run({ og: '1.200', fg }), 'fg', 'out-of-range', `${fg}: `);
  });

  test('range errors carry the limits the message gives', () => {
    assert.deepEqual({ ...expectError(() => run({ og: '1.3' }), 'og', 'out-of-range').values }, { min: '1.000', max: '1.200' });
    assert.deepEqual({ ...expectError(() => run({ fg: '0.9' }), 'fg', 'out-of-range').values }, { min: '0.980', max: '1.200' });
  });
});

describe('T26 tester: gravity typed in points', () => {
  for (const field of ['og', 'fg']) {
    test(`${field}: 979 is out of range, not a points hint`, () => {
      expectError(() => runField(field, '979'), field, 'out-of-range');
      expectError(() => runField(field, 979), field, 'out-of-range');
    });

    test(`${field}: 980 gets the points hint "Write gravity as 0.980, not 980."`, () => {
      for (const v of ['980', 980]) {
        const err = expectError(() => runField(field, v), field, 'points');
        assert.equal(err.message, 'Write gravity as 0.980, not 980.');
      }
    });

    test(`${field}: 1200 gets the points hint "Write gravity as 1.200, not 1200."`, () => {
      for (const v of ['1200', 1200]) {
        const err = expectError(() => runField(field, v), field, 'points');
        assert.equal(err.message, 'Write gravity as 1.200, not 1200.');
      }
    });

    test(`${field}: 1201 is out of range, not a points hint`, () => {
      expectError(() => runField(field, '1201'), field, 'out-of-range');
      expectError(() => runField(field, 1201), field, 'out-of-range');
    });
  }

  test('og: 1050 gets "Write gravity as 1.050, not 1050." with both figures in values', () => {
    const err = expectError(() => run({ og: '1050' }), 'og', 'points');
    assert.equal(err.message, 'Write gravity as 1.050, not 1050.');
    assert.deepEqual({ ...err.values }, { gravity: '1.050', points: '1050' });
  });

  test('fg: 1010 gets "Write gravity as 1.010, not 1010."', () => {
    const err = expectError(() => run({ fg: '1010' }), 'fg', 'points');
    assert.equal(err.message, 'Write gravity as 1.010, not 1010.');
  });

  test('a negative points figure (-1050) is out of range, not a points hint', () => {
    expectError(() => run({ og: '-1050' }), 'og', 'out-of-range');
    expectError(() => run({ fg: '-1010' }), 'fg', 'out-of-range');
  });

  test('temperatures have no points hint: 1050 °C is simply out of range', () => {
    expectError(() => run({ sampleTempC: '1050' }), 'sampleTempC', 'out-of-range');
    expectError(() => run({ calibrationTempC: '1050' }), 'calibrationTempC', 'out-of-range');
  });
});

describe('T26 tester: temperature limits', () => {
  for (const field of ['sampleTempC', 'calibrationTempC']) {
    test(`${field}: 0 °C and 40 °C are accepted`, () => {
      for (const t of ['0', '40', 0, 40, '0.0', '40.000']) assert.ok(runField(field, t).corrected, `${field} ${t}`);
    });

    test(`${field}: just below 0 °C or just above 40 °C is out of range`, () => {
      for (const t of ['-0.0001', '-1', '40.0001', '41', -0.0001, 40.0001]) {
        const err = expectError(() => runField(field, t), field, 'out-of-range', `${t}: `);
        assert.deepEqual({ ...err.values }, { min: '0', max: '40' });
      }
    });

    test(`${field}: a negative temperature is out of range, not "not a number"`, () => {
      expectError(() => runField(field, '-5'), field, 'out-of-range');
      expectError(() => runField(field, -5), field, 'out-of-range');
    });
  }

  test('the calibration temperature is checked when there is no sample temperature', () => {
    expectError(() => run({ sampleTempC: '', calibrationTempC: '60' }), 'calibrationTempC', 'out-of-range');
    expectError(() => run({ sampleTempC: '', calibrationTempC: '-1' }), 'calibrationTempC', 'out-of-range');
    expectError(() => run({ sampleTempC: '', calibrationTempC: '20 C' }), 'calibrationTempC', 'not-number');
  });
});

describe('T26 tester: empty and blank fields', () => {
  const BLANKS = ['', ' ', '   ', '\t', '\n', '\r\n', ' ', '　', '﻿', null, undefined];

  test('a blank or whitespace-only starting gravity is "empty" on og', () => {
    for (const og of BLANKS) expectError(() => run({ og }), 'og', 'empty', `${JSON.stringify(og)}: `);
  });

  test('a blank or whitespace-only final gravity is "empty" on fg', () => {
    for (const fg of BLANKS) expectError(() => run({ fg }), 'fg', 'empty', `${JSON.stringify(fg)}: `);
  });

  test('a blank or whitespace-only sample temperature gives a result with no correction', () => {
    for (const sampleTempC of BLANKS) assert.equal(run({ sampleTempC }).corrected, false, JSON.stringify(sampleTempC));
  });

  test('a blank or whitespace-only calibration temperature gives the 20 °C result', () => {
    const at20 = run({ sampleTempC: '30', calibrationTempC: '20' });
    for (const calibrationTempC of BLANKS) assert.deepEqual(run({ sampleTempC: '30', calibrationTempC }), at20, JSON.stringify(calibrationTempC));
  });

  test('both gravities missing from the inputs object is "empty" on og first', () => {
    expectError(() => calculateAbv({}), 'og', 'empty');
  });
});

describe('T26 tester: text that is not a plain number', () => {
  const NOT_NUMBERS = {
    'hex text': ['0x1', '0X1', '0x14', '-0x1', ' 0xA '],
    'octal text': ['0o1', '0O24', '+0o1'],
    'binary text': ['0b1', '0B10100', '-0b1'],
    'a thousands comma': ['1,050', '1,000.5', '1,010'],
    'a decimal comma': ['1,05', '20,5', '0,99'],
    'Thai digits': ['๑.๐๕๐', '๒๐', '๑๐๕๐'],
    'full-width digits or point': ['１．０５０', '２０', '1．050'],
    'Arabic-Indic digits or separator': ['٢٠', '1٫050'],
    'a Unicode minus sign': ['−5', '−1.050'],
    'an exponent': ['1.05e0', '2e1', '1E0', '105e-2'],
    'letters or units': ['abc', '1.050 SG', '20°C', '20 C', '1.05x'],
    'a stray point or sign': ['.', '-', '+', '1..05', '1.0.5', '--1', '+-1'],
    'Infinity or NaN text': ['Infinity', '-Infinity', 'NaN'],
  };

  for (const [kind, texts] of Object.entries(NOT_NUMBERS)) {
    test(`${kind} is "not-number" on the field it was typed in, in every field`, () => {
      for (const field of PAGE_FIELDS) {
        for (const text of texts) expectError(() => runField(field, text), field, 'not-number', `${field} ${JSON.stringify(text)}: `);
      }
    });
  }

  test('a value that is neither a number nor text is "not-number"', () => {
    for (const field of PAGE_FIELDS) {
      for (const v of [true, {}, [], ['1.050'], NaN, Infinity, -Infinity, 10n]) {
        expectError(() => runField(field, v), field, 'not-number', `${field} ${String(v)}: `);
      }
    }
  });

  test('plain decimals with a sign, leading zeros, a bare point or surrounding spaces read as their value', () => {
    assert.deepEqual(run({ og: ' +01.0500 ' }), run({ og: '1.050' }));
    assert.deepEqual(run({ fg: '1.01' }), run({ fg: '1.010' }));
    assert.deepEqual(run({ fg: ' 1.010　' }), run({ fg: '1.010' }));
    assert.deepEqual(run({ sampleTempC: '30.' }), run({ sampleTempC: '30' }));
    assert.deepEqual(run({ sampleTempC: '.5' }), run({ sampleTempC: '0.5' }));
    assert.deepEqual(run({ sampleTempC: '-0' }), run({ sampleTempC: '0' }));
  });

  test('random text over a wide alphabet is "not-number" exactly when it is not a plain decimal (seeded fuzz)', () => {
    // Plain decimal, as this test reads the ticket: after trimming, an optional
    // + or -, ASCII digits with at most one point, and at least one digit.
    function isPlainDecimal(text) {
      const s = text.trim();
      let i = 0;
      if (s[i] === '+' || s[i] === '-') i += 1;
      let digits = 0;
      let points = 0;
      for (; i < s.length; i += 1) {
        const ch = s[i];
        if (ch >= '0' && ch <= '9') digits += 1;
        else if (ch === '.' && points === 0) points += 1;
        else return false;
      }
      return digits > 0;
    }
    const ALPHABET = ['0', '1', '2', '5', '9', '.', '.', '+', '-', 'e', 'E', 'x', 'o', 'b', ',', ' ', ' ', '\t', '๑', '５', '−', '_', '٫'];
    const random = seeded(0x726);
    const wrong = [];
    for (let n = 0; n < 40_000; n += 1) {
      const len = 1 + Math.floor(random() * 7);
      let text = '';
      for (let j = 0; j < len; j += 1) text += ALPHABET[Math.floor(random() * ALPHABET.length)];
      const field = PAGE_FIELDS[n % 4];
      const err = caught(() => runField(field, text));
      const blank = text.trim() === '';
      const want = blank ? (field === 'og' || field === 'fg' ? 'empty' : null) : isPlainDecimal(text) ? 'number' : 'not-number';
      const got = err ? err.code : null;
      if (err && err.field !== field) wrong.push(`${field} ${JSON.stringify(text)}: error on ${err.field}`);
      if (want === 'not-number' && got !== 'not-number') wrong.push(`${field} ${JSON.stringify(text)}: got ${got ?? 'a result'}`);
      if (want === 'number' && (got === 'not-number' || got === 'empty')) wrong.push(`${field} ${JSON.stringify(text)}: got ${got}`);
      if (want === 'empty' && got !== 'empty') wrong.push(`${field} ${JSON.stringify(text)}: got ${got ?? 'a result'}`);
      if (want === null && got !== null) wrong.push(`${field} ${JSON.stringify(text)}: got ${got}`);
      if (wrong.length >= 10) break;
    }
    assert.deepEqual(wrong, []);
  });
});

describe('T26 tester: final gravity against starting gravity', () => {
  test('a final gravity above the starting gravity is "above-og" on fg', () => {
    for (const [og, fg] of [['1.050', '1.051'], ['1.010', '1.050'], ['1.001', '1.200'], ['1.100', '1.1001']]) {
      expectError(() => run({ og, fg }), 'fg', 'above-og', `${og}/${fg}: `);
    }
  });

  test('a final gravity above the starting gravity is still "above-og" on fg with any temperature correction', () => {
    for (const sampleTempC of ['0', '15.6', '30', '40']) {
      for (const calibrationTempC of ['0', '20', '40']) {
        expectError(() => run({ og: '1.050', fg: '1.0501', sampleTempC, calibrationTempC }), 'fg', 'above-og');
      }
    }
  });

  test('equal readings give exactly 0 % ABV and 0 % attenuation (not -0), corrected or not', () => {
    for (const g of ['1.010', '1.050', '1.200']) {
      for (const sampleTempC of ['', '0', '20', '40']) {
        const r = run({ og: g, fg: g, sampleTempC });
        assert.ok(Object.is(r.abvPercent, 0), `${g} at ${sampleTempC}: ABV ${r.abvPercent}`);
        assert.ok(Object.is(r.attenuationPercent, 0), `${g} at ${sampleTempC}: attenuation ${r.attenuationPercent}`);
      }
    }
    assert.ok(Object.is(abvPercent('1.050', '1.050'), 0));
    assert.ok(Object.is(attenuationPercent('1.050', '1.050'), 0));
  });
});

describe('T26 tester: starting gravity at or below 1.000 once corrected', () => {
  // Thresholds worked out here: OG × k(sample)/k(calibration) must stay above 1.
  test('a low OG read cold enough to correct to 1.000 or below is "corrected-too-low" on og', () => {
    // 1.001 × k(32 °F)/k(68 °F) ≈ 0.99916
    near(corrected(1.001, 0, 20), 0.99916, 0.00001, 'worked-out corrected OG');
    const err = expectError(() => run({ og: '1.001', fg: '0.990', sampleTempC: '0' }), 'og', 'corrected-too-low');
    assert.deepEqual({ ...err.values }, { min: '1.000' });
  });

  test('a low OG that stays above 1.000 once corrected gives a finite result', () => {
    // 1.002 × k(32 °F)/k(68 °F) ≈ 1.00016
    near(corrected(1.002, 0, 20), 1.00016, 0.00001, 'worked-out corrected OG');
    const r = run({ og: '1.002', fg: '0.990', sampleTempC: '0' });
    near(r.correctedOg, corrected(1.002, 0, 20), 1e-12, 'corrected OG');
    assert.ok(Number.isFinite(r.attenuationPercent));
  });

  test('"corrected-too-low" matches the worked-out threshold for every 0.0001 of OG from 1.0001 to 1.0100, at 0, 10 and 30 °C against 20 and 40 °C', () => {
    const wrong = [];
    for (let p = 1; p <= 100; p += 1) {
      const og = 1 + p / 10000;
      for (const sample of [0, 10, 30]) {
        for (const calibration of [20, 40]) {
          const want = corrected(og, sample, calibration);
          if (Math.abs(want - 1) < 1e-12) continue; // too close to call either way
          const err = caught(() => calculateAbv({ og, fg: 0.98, sampleTempC: sample, calibrationTempC: calibration }));
          const gotTooLow = err?.code === 'corrected-too-low';
          if (err && !gotTooLow) wrong.push(`${og} at ${sample}/${calibration}: ${err.code}`);
          if (gotTooLow !== (want <= 1)) wrong.push(`${og} at ${sample}/${calibration}: want ${want <= 1 ? 'error' : 'result'}`);
        }
      }
    }
    assert.deepEqual(wrong, []);
  });
});

describe('T26 tester: long pasted text stays fast', () => {
  const SIZE = 2_000_000;
  const LIMIT_MS = 250;

  function timed(fn) {
    const start = performance.now();
    const out = fn();
    return { out, ms: performance.now() - start };
  }

  const CASES = [
    { name: 'two million digits (too big to hold)', field: 'og', text: () => '1'.repeat(SIZE), code: 'not-number' },
    { name: 'two million Thai digits', field: 'sampleTempC', text: () => '๑'.repeat(SIZE), code: 'not-number' },
    { name: 'a good number, two million spaces, then a digit', field: 'fg', text: () => `1.010${' '.repeat(SIZE)}0`, code: 'not-number' },
    { name: 'two million minus signs then a digit', field: 'calibrationTempC', text: () => `${'-'.repeat(SIZE)}5`, code: 'not-number' },
    { name: '"2e" two million times', field: 'sampleTempC', text: () => '2e'.repeat(SIZE / 2), code: 'not-number' },
    { name: 'two million leading zeros before 1050', field: 'og', text: () => `${'0'.repeat(SIZE)}1050`, code: 'points' },
    { name: 'a point and two million zeros before a 1', field: 'og', text: () => `0.${'0'.repeat(SIZE)}1`, code: 'out-of-range' },
    { name: 'two million non-breaking spaces', field: 'og', text: () => ' '.repeat(SIZE), code: 'empty' },
  ];

  for (const c of CASES) {
    test(`${c.name} in ${c.field} gives "${c.code}" in under ${LIMIT_MS} ms with a short message`, () => {
      const text = c.text();
      const { out: err, ms } = timed(() => caught(() => runField(c.field, text)));
      assert.ok(err, 'expected an error');
      assert.equal(`${err.field}/${err.code}`, `${c.field}/${c.code}`);
      assert.ok(ms < LIMIT_MS, `took ${ms.toFixed(0)} ms`);
      assert.ok(err.message.length < 100, `message is ${err.message.length} characters`);
    });
  }

  test(`a good number padded with two million non-breaking spaces reads as its value in under ${LIMIT_MS} ms`, () => {
    const pad = ' '.repeat(SIZE);
    const { out: r, ms } = timed(() => run({ og: `${pad}1.050${pad}` }));
    assert.equal(r.correctedOg, 1.05);
    assert.ok(ms < LIMIT_MS, `took ${ms.toFixed(0)} ms`);
  });

  test('the points hint quotes the figure, never the pasted text', () => {
    const err = expectError(() => run({ og: `+${'0'.repeat(SIZE)}1050.${'0'.repeat(SIZE)}` }), 'og', 'points');
    assert.equal(err.message, 'Write gravity as 1.050, not 1050.');
    assert.deepEqual({ ...err.values }, { gravity: '1.050', points: '1050' });
  });
});

// ---------------------------------------------------------------------------
// 4. Check order, field and code
// ---------------------------------------------------------------------------

// Each kind of value, with the error it gets on its own (null: none).
const OG_VALUES = { good: ['1.050', null], low: ['1.001', null], empty: ['', 'empty'], text: ['abc', 'not-number'], points: ['1050', 'points'], range: ['1.300', 'out-of-range'] };
const FG_VALUES = { good: ['1.010', null], belowOne: ['0.990', null], empty: ['  ', 'empty'], text: ['1,010', 'not-number'], points: ['1010', 'points'], range: ['0.950', 'out-of-range'], high: ['1.060', null] };
const SAMPLE_VALUES = { blank: ['', null], warm: ['30', null], cold: ['0', null], text: ['0x1E', 'not-number'], range: ['41', 'out-of-range'] };
const CAL_VALUES = { blank: ['', null], cal15: ['15.6', null], cal40: ['40', null], text: ['2e1', 'not-number'], range: ['-1', 'out-of-range'] };

function* everyCombination() {
  for (const [og, ogCode] of Object.values(OG_VALUES)) {
    for (const [fg, fgCode] of Object.values(FG_VALUES)) {
      for (const [sampleTempC, sampleCode] of Object.values(SAMPLE_VALUES)) {
        for (const [calibrationTempC, calCode] of Object.values(CAL_VALUES)) {
          yield { inputs: { og, fg, sampleTempC, calibrationTempC }, own: { og: ogCode, fg: fgCode, sampleTempC: sampleCode, calibrationTempC: calCode } };
        }
      }
    }
  }
}

/** Whether OG corrects to 1.000 or below, with the temperatures as the page would use them. */
function tooLowOnceCorrected(og, sampleTempC, calibrationTempC) {
  if (sampleTempC === '') return false;
  const calibration = calibrationTempC === '' ? 20 : Number(calibrationTempC);
  return corrected(Number(og), Number(sampleTempC), calibration) <= 1;
}

/** The first error calculateAbv should throw, in the ticket's order, or null. */
function firstError({ inputs, own }) {
  if (own.og) return { field: 'og', code: own.og };
  if (own.fg) return { field: 'fg', code: own.fg };
  if (Number(inputs.fg) > Number(inputs.og)) return { field: 'fg', code: 'above-og' };
  if (own.sampleTempC) return { field: 'sampleTempC', code: own.sampleTempC };
  if (own.calibrationTempC) return { field: 'calibrationTempC', code: own.calibrationTempC };
  if (tooLowOnceCorrected(inputs.og, inputs.sampleTempC, inputs.calibrationTempC)) return { field: 'og', code: 'corrected-too-low' };
  return null;
}

describe('T26 tester: which error comes first, and on which field', () => {
  test('every mix of good and bad fields gives the first problem in the order og, fg, above-og, sample, calibration, corrected-too-low', () => {
    const wrong = [];
    let count = 0;
    for (const combo of everyCombination()) {
      count += 1;
      const want = firstError(combo);
      const err = caught(() => calculateAbv(combo.inputs));
      const got = err ? { field: err.field, code: err.code } : null;
      if (JSON.stringify(got) !== JSON.stringify(want)) {
        wrong.push(`${JSON.stringify(combo.inputs)}: want ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
      }
    }
    assert.equal(count, 6 * 7 * 5 * 5);
    assert.deepEqual(wrong.slice(0, 10), []);
  });

  test('every error from calculateAbv names one of the four page fields and a code from ERROR_CODES', () => {
    const fields = new Set();
    const codes = new Set();
    for (const combo of everyCombination()) {
      const err = caught(() => calculateAbv(combo.inputs));
      if (!err) continue;
      assert.ok(PAGE_FIELDS.includes(err.field), `field ${err.field}`);
      assert.ok(ERROR_CODES.includes(err.code), `code ${err.code}`);
      assert.ok(err.message.length > 0 && err.message.endsWith('.'), `message ${JSON.stringify(err.message)}`);
      fields.add(err.field);
      codes.add(err.code);
    }
    assert.deepEqual([...fields].sort(), [...PAGE_FIELDS].sort());
    assert.deepEqual([...codes].sort(), [...ERROR_CODES].sort());
  });

  test("each error's values hold just the figures its code needs", () => {
    const keysFor = { points: ['gravity', 'points'], 'out-of-range': ['max', 'min'], 'corrected-too-low': ['min'] };
    for (const combo of everyCombination()) {
      const err = caught(() => calculateAbv(combo.inputs));
      if (!err) continue;
      assert.deepEqual(Object.keys(err.values).sort(), keysFor[err.code] ?? [], `${err.code}: ${JSON.stringify(err.values)}`);
      for (const v of Object.values(err.values)) assert.equal(typeof v, 'string');
    }
  });

  test('swapping each bad field for its JSDoc stand-in marks exactly the bad fields, once each, with the right code', () => {
    // The page (T28) shows one inline error per field this way.
    const STAND_INS = { og: OG_RANGE.max, fg: 1, sampleTempC: '', calibrationTempC: DEFAULT_CALIBRATION_C };
    const wrong = [];
    for (const combo of everyCombination()) {
      const { inputs, own } = combo;
      // What a careful reader of the ticket expects to see marked.
      const want = {};
      if (own.og) want.og = own.og;
      if (own.fg) want.fg = own.fg;
      else if (!own.og && Number(inputs.fg) > Number(inputs.og)) want.fg = 'above-og';
      if (own.sampleTempC) want.sampleTempC = own.sampleTempC;
      if (own.calibrationTempC) want.calibrationTempC = own.calibrationTempC;
      if (!own.og) {
        const sample = own.sampleTempC ? '' : inputs.sampleTempC;
        const calibration = own.calibrationTempC ? '' : inputs.calibrationTempC;
        if (tooLowOnceCorrected(inputs.og, sample, calibration)) want.og = 'corrected-too-low';
      }

      const trial = { ...inputs };
      const marked = {};
      let done = false;
      for (let i = 0; i < 6 && !done; i += 1) {
        const err = caught(() => calculateAbv(trial));
        if (!err) done = true;
        else if (err.field in marked) break;
        else {
          marked[err.field] = err.code;
          trial[err.field] = STAND_INS[err.field];
        }
      }
      if (!done) wrong.push(`${JSON.stringify(inputs)}: never reached a result`);
      else if (JSON.stringify(Object.entries(marked).sort()) !== JSON.stringify(Object.entries(want).sort())) {
        wrong.push(`${JSON.stringify(inputs)}: marked ${JSON.stringify(marked)}, want ${JSON.stringify(want)}`);
      }
    }
    assert.deepEqual(wrong.slice(0, 10), []);
  });

  test('correctGravity on its own reports reading errors on "reading" and temperature errors on their own field', () => {
    expectError(() => correctGravity(''), 'reading', 'empty');
    expectError(() => correctGravity('abc'), 'reading', 'not-number');
    expectError(() => correctGravity('1050'), 'reading', 'points');
    expectError(() => correctGravity('1.3'), 'reading', 'out-of-range');
    expectError(() => correctGravity('1.050', '41'), 'sampleTempC', 'out-of-range');
    expectError(() => correctGravity('1.050', '20', 'x'), 'calibrationTempC', 'not-number');
    expectError(() => correctGravity('1.050', '', 'x'), 'calibrationTempC', 'not-number');
  });
});

// ---------------------------------------------------------------------------
// 5. No Infinity, NaN, -0 or exponent figure within the limits (fuzz)
// ---------------------------------------------------------------------------

describe('T26 tester: every figure within the limits is plain (fuzz)', () => {
  const DIGITS = { correctedOg: 4, correctedFg: 4, abvPercent: 2, attenuationPercent: 1 };

  function check(inputs, wrong) {
    const og = Number(inputs.og);
    const fg = Number(inputs.fg);
    const hasSample = inputs.sampleTempC !== '' && inputs.sampleTempC !== undefined;
    const calibration = inputs.calibrationTempC === '' || inputs.calibrationTempC === undefined ? 20 : Number(inputs.calibrationTempC);
    const ogC = hasSample ? corrected(og, Number(inputs.sampleTempC), calibration) : og;
    const fgC = hasSample ? corrected(fg, Number(inputs.sampleTempC), calibration) : fg;
    const err = caught(() => calculateAbv(inputs));
    if (err) {
      // The only error valid readings may get is corrected-too-low, and only when the maths says so.
      const borderline = Math.abs(ogC - 1) < 1e-12;
      if (!(err.code === 'corrected-too-low' && (ogC <= 1 || borderline))) wrong.push(`${JSON.stringify(inputs)}: ${err.code}`);
      return;
    }
    const r = calculateAbv(inputs);
    for (const [key, digits] of Object.entries(DIGITS)) {
      const problem = plainFigureProblem(r[key], digits);
      if (problem) wrong.push(`${JSON.stringify(inputs)}: ${key} ${problem}`);
    }
    if (!(Math.abs(r.correctedOg - ogC) <= 1e-12)) wrong.push(`${JSON.stringify(inputs)}: OG ${r.correctedOg}, want ${ogC}`);
    if (!(Math.abs(r.correctedFg - fgC) <= 1e-12)) wrong.push(`${JSON.stringify(inputs)}: FG ${r.correctedFg}, want ${fgC}`);
    if (!(Math.abs(r.abvPercent - abvOf(ogC, fgC)) <= 1e-9)) wrong.push(`${JSON.stringify(inputs)}: ABV ${r.abvPercent}`);
    const att = attenuationOf(ogC, fgC);
    if (!(Math.abs(r.attenuationPercent - att) <= 1e-9 * Math.max(1, Math.abs(att)))) wrong.push(`${JSON.stringify(inputs)}: attenuation ${r.attenuationPercent}, want ${att}`);
    if (r.corrected !== hasSample) wrong.push(`${JSON.stringify(inputs)}: corrected ${r.corrected}`);
  }

  test('50,000 random valid readings and temperatures give finite, non-negative figures that toFixed() writes in plain digits and that match the formulas', () => {
    const random = seeded(26);
    const asText = (x, kind) => (kind === 0 ? x : kind === 1 ? String(x) : kind === 2 ? x.toFixed(3) : x.toFixed(4));
    const wrong = [];
    for (let n = 0; n < 50_000 && wrong.length < 10; n += 1) {
      let og = asText(1 + 0.2 * (1 - random()), Math.floor(random() * 4)); // (1, 1.2]
      if (!(Number(og) > 1)) og = '1.001';
      const ogValue = Number(og);
      let fg = asText(0.98 + (ogValue - 0.98) * random(), Math.floor(random() * 4)); // [0.98, og]
      if (Number(fg) > ogValue) fg = og;
      const sampleTempC = random() < 0.25 ? '' : asText(40 * random(), Math.floor(random() * 4));
      const calibrationTempC = random() < 0.4 ? '' : asText(40 * random(), Math.floor(random() * 4));
      check({ og, fg, sampleTempC, calibrationTempC }, wrong);
    }
    assert.deepEqual(wrong, []);
  });

  test('the corners of the limits give plain figures (OG just over 1.000 and 1.200, FG 0.980 and equal, 0 and 40 °C both ways)', () => {
    const justOver1 = 1 + Number.EPSILON;
    const wrong = [];
    for (const og of [justOver1, 1.0001, 1.001, 1.008, 1.2]) {
      for (const fg of [0.98, 1, og]) {
        if (fg > og) continue;
        for (const sampleTempC of ['', 0, 20, 40]) {
          for (const calibrationTempC of ['', 0, 15.6, 40]) check({ og, fg, sampleTempC, calibrationTempC }, wrong);
        }
      }
    }
    assert.deepEqual(wrong, []);
  });

  test('abvPercent, attenuationPercent and correctGravity on their own give plain figures for random valid readings', () => {
    const random = seeded(2026);
    const wrong = [];
    for (let n = 0; n < 20_000 && wrong.length < 10; n += 1) {
      const og = 1 + 0.2 * (1 - random());
      const fg = 0.98 + (og - 0.98) * random();
      const pairs = [
        ['abvPercent', abvPercent(og, fg), 2],
        ['attenuationPercent', attenuationPercent(og, fg), 1],
        ['correctGravity', correctGravity(fg, 40 * random(), 40 * random()), 4],
      ];
      for (const [name, value, digits] of pairs) {
        const problem = plainFigureProblem(value, digits);
        if (problem) wrong.push(`${name}(${og}, ${fg}): ${problem}`);
      }
    }
    assert.deepEqual(wrong, []);
  });

  test('random junk in any field never gives NaN or a non-AbvInputError (seeded fuzz)', () => {
    const random = seeded(7);
    const POOL = ['', ' ', '1.050', '1.010', '0.98', '1.2', '1050', '20', '40', '0', '-0', '41', 'x', '0x14', '1e1', NaN, Infinity, null, undefined, 1.05, 1.01, 30, '๒๐', '1,05'];
    for (let n = 0; n < 20_000; n += 1) {
      const pick = () => POOL[Math.floor(random() * POOL.length)];
      const inputs = { og: pick(), fg: pick(), sampleTempC: pick(), calibrationTempC: pick() };
      const err = caught(() => calculateAbv(inputs));
      if (err) continue;
      const r = calculateAbv(inputs);
      for (const [key, digits] of Object.entries(DIGITS)) {
        assert.equal(plainFigureProblem(r[key], digits), null, `${JSON.stringify(inputs)} ${key}`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 6. The module itself
// ---------------------------------------------------------------------------

describe('T26 tester: abv.js source', () => {
  const raw = readFileSync(new URL('../docs/js/abv.js', import.meta.url), 'utf8');
  // Code only: block comments, line comments and string contents removed.
  const code = raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    .replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''");

  test('abv.js has no eval, Function constructor, string timers or dynamic import', () => {
    assert.doesNotMatch(code, /\beval\b|\bFunction\s*\(|new\s+Function\b|\bsetTimeout\b|\bsetInterval\b|\bimport\s*\(/);
  });

  test('abv.js imports nothing, so nothing loads from outside the site', () => {
    assert.doesNotMatch(code, /^\s*import\b|\bfrom\s*''|\brequire\s*\(|\bimportScripts\b/m);
    assert.doesNotMatch(raw, /https?:\/\//);
  });

  test('abv.js has no DOM, storage, network or Node code', () => {
    assert.doesNotMatch(
      code,
      /\b(window|document|navigator|location|HTMLElement|Element|Node|addEventListener|querySelector\w*|getElementById|innerHTML|textContent|localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|WebSocket|process|Buffer|globalThis|self|console)\b/,
    );
  });

  test('abv.js keeps no state between calls: the same inputs always give the same result', () => {
    const inputs = { og: '1.060', fg: '1.012', sampleTempC: '15.6', calibrationTempC: '20' };
    const first = calculateAbv(inputs);
    caught(() => calculateAbv({ og: '1050', fg: 'x', sampleTempC: '99', calibrationTempC: '-1' }));
    calculateAbv({ og: '1.200', fg: '0.980', sampleTempC: '40', calibrationTempC: '0' });
    assert.deepEqual(calculateAbv(inputs), first);
    assert.deepEqual(inputs, { og: '1.060', fg: '1.012', sampleTempC: '15.6', calibrationTempC: '20' });
  });
});
