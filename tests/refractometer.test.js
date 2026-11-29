// Tests for the refractometer maths (T33): docs/js/refractometer.js.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { AbvInputError, FG_RANGE, OG_RANGE, abvPercent, attenuationPercent } from '../docs/js/abv.js';
import {
  CORRECTION_FACTOR_RANGE,
  DEFAULT_CORRECTION_FACTOR,
  ERROR_CODES,
  FINAL_BRIX_RANGE,
  GRAVITY_LOOKALIKE_RANGE,
  MIN_FINAL_GRAVITY,
  ORIGINAL_BRIX_RANGE,
  RefractometerInputError,
  brixToGravity,
  calculateRefractometer,
  finalGravity,
} from '../docs/js/refractometer.js';

// Reference cases from PROJECT.md, "Refractometer reference".
const REFERENCE_CASES = [
  { originalBrix: '12.5', finalBrix: '', correctionFactor: '1.04', og: 1.0485, fg: null, abv: null },
  { originalBrix: '12.5', finalBrix: '6.5', correctionFactor: '1.04', og: 1.0485, fg: 1.0125, abv: 4.72 },
  { originalBrix: '15', finalBrix: '7.5', correctionFactor: '1.04', og: 1.0587, fg: 1.0131, abv: 5.97 },
  { originalBrix: '12', finalBrix: '', correctionFactor: '1.00', og: 1.0484, fg: null, abv: null },
];

// Tolerances from the ticket.
const GRAVITY_TOLERANCE = 0.0005;
const ABV_TOLERANCE = 0.05; // % ABV

// A valid input set: the second reference case with the factor left blank (1.04).
const BASE = { originalBrix: '12.5', finalBrix: '6.5', correctionFactor: '' };
const calc = (overrides = {}) => calculateRefractometer({ ...BASE, ...overrides });

// The formulas from PROJECT.md, written out here rather than taken from refractometer.js.
// b, bo and bf are Brix already divided by the correction factor.
const sgOf = (b) => 1 + b / (258.6 - (b / 258.2) * 227.1);
const terrillOf = (bo, bf) =>
  1.0 - 0.0044993 * bo + 0.011774 * bf + 0.00027581 * bo ** 2 - 0.0012717 * bf ** 2 - 0.00000728 * bo ** 3 + 0.000063293 * bf ** 3;

const FACTORS = ['1.00', '1.04', '1.10'];

const MESSAGES = {
  originalEmpty: 'Enter the original Brix reading, like 12.5.',
  finalEmpty: 'Enter the final Brix reading, like 6.5.',
  originalNotNumber: 'Original Brix must be a number, like 12.5.',
  finalNotNumber: 'Final Brix must be a number, like 6.5.',
  factorNotNumber: 'Correction factor must be a number, like 1.04.',
  gravity: 'That looks like a gravity reading. Enter the Brix figure, for example 12.5.',
  originalRange: 'Original Brix must be more than 0 and at most 40.',
  finalRange: 'Final Brix must be between 0 and 40.',
  factorRange: 'Correction factor must be between 1.00 and 1.10.',
  aboveOriginal: "Final Brix can't be higher than the original Brix.",
  fgTooLow: 'These readings give a final gravity below 0.980. Check both Brix readings.',
  fgAboveOg: 'These readings give a final gravity above the starting gravity. Check both Brix readings.',
};

function assertNear(actual, expected, tolerance, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}expected ${expected} ± ${tolerance}, got ${actual}`,
  );
}

function assertInputError(fn, field, code, message) {
  assert.throws(fn, (err) => {
    assert.ok(err instanceof RefractometerInputError, `expected RefractometerInputError, got ${err.name}: ${err.message}`);
    assert.ok(err instanceof RangeError, 'expected the error to be a RangeError');
    assert.equal(err.field, field);
    assert.equal(err.code, code);
    assert.equal(err.message, message);
    return true;
  });
}

/** The RefractometerInputError fn throws, or null when it gives a result. Any other error fails the test. */
function errorFrom(fn) {
  try {
    fn();
    return null;
  } catch (err) {
    if (!(err instanceof RefractometerInputError)) throw err;
    return err;
  }
}

/** The next number up from x (x 0 or more): the smallest step over it. */
function nextUp(x) {
  const n = new Float64Array([x]);
  new BigUint64Array(n.buffer)[0] += 1n;
  return n[0];
}

/** Brix readings from `from` to `to` in steps of 0.1 (or `step` tenths), as text like '12.5'. */
function brixSteps(from, to, step = 1) {
  const out = [];
  for (let tenths = Math.round(from * 10); tenths <= Math.round(to * 10); tenths += step) {
    out.push((tenths / 10).toFixed(1));
  }
  return out;
}

/** True when a Brix field takes the figure as Brix, not as a gravity reading. */
const notGravityLike = (text) => !(Number(text) >= 0.98 && Number(text) <= 1.2);

/** What the formulas give for the readings, or which error the cubic's check should give. */
function expected(originalBrix, finalBrix, factor) {
  const k = Number(factor);
  const og = sgOf(Number(originalBrix) / k);
  const fg = terrillOf(Number(originalBrix) / k, Number(finalBrix) / k);
  const code = fg < 0.98 ? 'fg-too-low' : fg > og ? 'fg-above-og' : null;
  return { og, fg, code };
}

/** True when n is finite and toFixed() writes it in plain digits (it uses exponents from 1e21). */
const isPlainFigure = (n) => Number.isFinite(n) && Math.abs(n) < 1e21 && !/e/i.test(n.toFixed(4));

// ---------------------------------------------------------------------------

describe('reference cases (PROJECT.md)', () => {
  for (const c of REFERENCE_CASES) {
    const label = c.finalBrix
      ? `${c.originalBrix} / ${c.finalBrix} Brix, factor ${c.correctionFactor}`
      : `${c.originalBrix} Brix, factor ${c.correctionFactor}`;
    const result = () => calculateRefractometer({ originalBrix: c.originalBrix, finalBrix: c.finalBrix, correctionFactor: c.correctionFactor });

    test(`starting gravity for ${label} is ${c.og.toFixed(4)}`, () => {
      assertNear(result().og, c.og, GRAVITY_TOLERANCE);
    });

    if (c.fg === null) {
      test(`${label} gives no final gravity, ABV or attenuation`, () => {
        const r = result();
        assert.equal(r.fg, null);
        assert.equal(r.abvPercent, null);
        assert.equal(r.attenuationPercent, null);
      });
    } else {
      test(`final gravity for ${label} is ${c.fg.toFixed(4)}`, () => {
        assertNear(result().fg, c.fg, GRAVITY_TOLERANCE);
      });

      test(`ABV for ${label} is ${c.abv.toFixed(2)} %`, () => {
        assertNear(result().abvPercent, c.abv, ABV_TOLERANCE);
      });
    }
  }
});

describe('formulas', () => {
  test('gravity is 1 + B ÷ (258.6 − (B ÷ 258.2 × 227.1)), B = Brix ÷ factor, at every 0.1 Brix from 0.1 to 40 for factors 1.00, 1.04 and 1.10', () => {
    const wrong = [];
    for (const brix of brixSteps(0.1, 40).filter(notGravityLike)) {
      for (const factor of FACTORS) {
        const got = brixToGravity(brix, factor);
        const want = sgOf(Number(brix) / Number(factor));
        if (Math.abs(got - want) > 1e-12) wrong.push(`${brix} at ${factor}: ${got}, want ${want}`);
      }
    }
    assert.deepEqual(wrong, []);
  });

  test("final gravity is Terrill's cubic with both readings ÷ the factor (every 0.5 Brix, factors 1.00, 1.04 and 1.10)", () => {
    const wrong = [];
    let checked = 0;
    for (const original of brixSteps(0.5, 40, 5).filter(notGravityLike)) {
      for (const final of brixSteps(0, Number(original), 5).filter(notGravityLike)) {
        for (const factor of FACTORS) {
          const want = expected(original, final, factor);
          if (want.code) continue;
          checked += 1;
          const got = finalGravity(original, final, factor);
          if (Math.abs(got - want.fg) > 1e-12) wrong.push(`${original} / ${final} at ${factor}: ${got}, want ${want.fg}`);
        }
      }
    }
    assert.ok(checked > 1000, `only ${checked} readings checked`);
    assert.deepEqual(wrong, []);
  });

  test('with a factor of 1.00 the Brix reading goes into the formula as it is', () => {
    assertNear(brixToGravity('12', '1.00'), sgOf(12), 1e-15);
    assertNear(finalGravity('12', '6', '1'), terrillOf(12, 6), 1e-15);
  });

  test('the reading is divided by the factor: 13 Brix at 1.04 gives the gravity of 12.5 Brix at 1.00', () => {
    assertNear(brixToGravity('13', '1.04'), brixToGravity('12.5', '1.00'), 1e-12);
  });

  test('a higher correction factor gives a lower starting gravity for the same reading', () => {
    assert.ok(brixToGravity('12.5', '1.10') < brixToGravity('12.5', '1.04'));
    assert.ok(brixToGravity('12.5', '1.04') < brixToGravity('12.5', '1.00'));
  });

  test("ABV and attenuation are abv.js's abvPercent and attenuationPercent of og and fg", () => {
    for (const [originalBrix, finalBrix] of [['12.5', '6.5'], ['15', '7.5'], ['20', '9'], ['8', '4']]) {
      const r = calc({ originalBrix, finalBrix });
      assert.equal(r.abvPercent, abvPercent(r.og, r.fg), `${originalBrix} / ${finalBrix}`);
      assert.equal(r.attenuationPercent, attenuationPercent(r.og, r.fg), `${originalBrix} / ${finalBrix}`);
    }
  });

  test('ABV is (OG − FG) × 131.25 and attenuation is (OG − FG) ÷ (OG − 1) × 100', () => {
    const r = calc();
    assertNear(r.abvPercent, (r.og - r.fg) * 131.25, 1e-12);
    assertNear(r.attenuationPercent, ((r.og - r.fg) / (r.og - 1)) * 100, 1e-9);
  });

  test('results are not rounded', () => {
    const r = calc();
    assertNear(r.og, sgOf(12.5 / 1.04), 1e-15); // the page shows 1.0485
    assertNear(r.fg, terrillOf(12.5 / 1.04, 6.5 / 1.04), 1e-15); // the page shows 1.0125
    assert.notEqual(r.abvPercent, Number(r.abvPercent.toFixed(2)));
  });

  test("brixToGravity gives calculateRefractometer's og and finalGravity its fg", () => {
    const r = calc({ correctionFactor: '1.02' });
    assert.equal(brixToGravity('12.5', '1.02'), r.og);
    assert.equal(finalGravity('12.5', '6.5', '1.02'), r.fg);
  });
});

describe('before fermentation (no final Brix)', () => {
  test('a blank final Brix gives the starting gravity and null for the rest', () => {
    const og = brixToGravity('12.5');
    for (const finalBrix of ['', '   ', '\t\n', null, undefined]) {
      assert.deepEqual(calc({ finalBrix }), { og, fg: null, abvPercent: null, attenuationPercent: null }, JSON.stringify(finalBrix));
    }
  });

  test('a final Brix left out of the inputs is the same as a blank one', () => {
    assert.deepEqual(calculateRefractometer({ originalBrix: '12.5' }), calc({ finalBrix: '' }));
  });

  test('the starting gravity is the same with or without a final Brix', () => {
    assert.equal(calc({ finalBrix: '6.5' }).og, calc({ finalBrix: '' }).og);
  });

  test('finalGravity on its own asks for a blank final Brix', () => {
    for (const finalBrix of ['', '  ', null, undefined]) {
      assertInputError(() => finalGravity('12.5', finalBrix), 'finalBrix', 'empty', MESSAGES.finalEmpty);
    }
  });
});

describe('the calculateRefractometer result', () => {
  test('holds og, fg, abvPercent and attenuationPercent, and nothing else', () => {
    assert.deepEqual(Object.keys(calc()).sort(), ['abvPercent', 'attenuationPercent', 'fg', 'og']);
    assert.deepEqual(Object.keys(calc({ finalBrix: '' })).sort(), ['abvPercent', 'attenuationPercent', 'fg', 'og']);
  });

  test('numbers give the same result as text from form fields', () => {
    assert.deepEqual(
      calculateRefractometer({ originalBrix: 12.5, finalBrix: 6.5, correctionFactor: 1.04 }),
      calculateRefractometer({ originalBrix: '12.5', finalBrix: '6.5', correctionFactor: '1.04' }),
    );
  });

  test('calculateRefractometer without an inputs object throws a TypeError', () => {
    assert.throws(() => calculateRefractometer(), TypeError);
    assert.throws(() => calculateRefractometer(null), TypeError);
    assert.throws(() => calculateRefractometer('12.5'), TypeError);
  });
});

describe('correction factor', () => {
  test('the factor is 1.04 when it is left out or blank', () => {
    assert.equal(DEFAULT_CORRECTION_FACTOR, 1.04);
    const at104 = calc({ correctionFactor: '1.04' });
    for (const correctionFactor of ['', '  ', '\t', null, undefined]) {
      assert.deepEqual(calc({ correctionFactor }), at104, JSON.stringify(correctionFactor));
    }
    assert.deepEqual(calculateRefractometer({ originalBrix: '12.5', finalBrix: '6.5' }), at104);
  });

  test('brixToGravity and finalGravity on their own use 1.04 when the factor is left out', () => {
    assert.equal(brixToGravity('12.5'), brixToGravity('12.5', '1.04'));
    assert.equal(finalGravity('12.5', '6.5'), finalGravity('12.5', '6.5', '1.04'));
  });

  test('factors of 1.00 and 1.10 are allowed', () => {
    for (const correctionFactor of ['1.00', '1', '1.10', '1.1', 1, 1.1]) {
      assert.doesNotThrow(() => calc({ correctionFactor }), String(correctionFactor));
    }
  });

  test('a factor below 1.00 or above 1.10 is out of range', () => {
    for (const correctionFactor of ['0.99', '0.9999', '1.101', nextUp(1.1), '1.2', '2', '0', '-0', '-1.04', '104', 0.5]) {
      assertInputError(() => calc({ correctionFactor }), 'correctionFactor', 'out-of-range', MESSAGES.factorRange);
    }
  });

  test('a factor of 1.04 is not mistaken for a gravity reading', () => {
    // 1.04 sits in GRAVITY_LOOKALIKE_RANGE, but only Brix fields get that check.
    assert.doesNotThrow(() => calc({ correctionFactor: '1.04' }));
    assert.doesNotThrow(() => calc({ correctionFactor: '1.000' }));
  });

  test('the factor is checked even with no final Brix', () => {
    assertInputError(() => calc({ finalBrix: '', correctionFactor: '1.2' }), 'correctionFactor', 'out-of-range', MESSAGES.factorRange);
    assertInputError(() => calc({ finalBrix: '', correctionFactor: 'x' }), 'correctionFactor', 'not-number', MESSAGES.factorNotNumber);
  });

  test('brixToGravity and finalGravity on their own check the factor', () => {
    assertInputError(() => brixToGravity('12.5', '1.2'), 'correctionFactor', 'out-of-range', MESSAGES.factorRange);
    assertInputError(() => finalGravity('12.5', '6.5', '0.9'), 'correctionFactor', 'out-of-range', MESSAGES.factorRange);
  });
});

describe('Brix limits', () => {
  test('an original Brix just over 0 and one of 40 are allowed', () => {
    for (const originalBrix of ['0.01', '0.1', '0.5', '40', '40.0', 40]) {
      assert.ok(calc({ originalBrix, finalBrix: '' }).og > 1, String(originalBrix));
    }
  });

  test('an original Brix of 0 or less is out of range', () => {
    for (const originalBrix of ['0', '0.0', '-0', '.0', '-0.1', '-12.5', 0, -1]) {
      assertInputError(() => calc({ originalBrix }), 'originalBrix', 'out-of-range', MESSAGES.originalRange);
    }
  });

  test('an original Brix over 40 is out of range', () => {
    // 1050 and 1048 are gravities typed in points.
    for (const originalBrix of ['40.1', '40.0001', nextUp(40), '41', '100', '1050', '1048']) {
      assertInputError(() => calc({ originalBrix }), 'originalBrix', 'out-of-range', MESSAGES.originalRange);
    }
  });

  test('a final Brix of 0 gives a result', () => {
    const r = calc({ originalBrix: '5', finalBrix: '0' });
    assert.ok(r.fg >= 0.98 && r.fg <= r.og);
  });

  test('a final Brix of 40 passes the range check (it then fails the cubic check)', () => {
    const err = errorFrom(() => calc({ originalBrix: '40', finalBrix: '40' }));
    assert.equal(err.code, 'fg-above-og');
  });

  test('a final Brix below 0 is out of range', () => {
    for (const finalBrix of ['-0.1', '-1', '-6.5', -0.001]) {
      assertInputError(() => calc({ finalBrix }), 'finalBrix', 'out-of-range', MESSAGES.finalRange);
    }
  });

  test('a final Brix over 40 is out of range, not "higher than the original Brix"', () => {
    for (const finalBrix of ['40.1', nextUp(40), '41', '1010']) {
      assertInputError(() => calc({ originalBrix: '40', finalBrix }), 'finalBrix', 'out-of-range', MESSAGES.finalRange);
    }
  });

  test('range errors carry their limits as the message writes them', () => {
    assert.deepEqual({ ...errorFrom(() => calc({ originalBrix: '41' })).values }, { min: '0', max: '40' });
    assert.deepEqual({ ...errorFrom(() => calc({ finalBrix: '-1' })).values }, { min: '0', max: '40' });
    assert.deepEqual({ ...errorFrom(() => calc({ correctionFactor: '2' })).values }, { min: '1.00', max: '1.10' });
  });

  test('"-0" as the final Brix is read as 0', () => {
    assert.deepEqual(calc({ originalBrix: '5', finalBrix: '-0' }), calc({ originalBrix: '5', finalBrix: '0' }));
  });

  test('brixToGravity and finalGravity on their own check the Brix limits', () => {
    assertInputError(() => brixToGravity('0'), 'originalBrix', 'out-of-range', MESSAGES.originalRange);
    assertInputError(() => finalGravity('12.5', '-1'), 'finalBrix', 'out-of-range', MESSAGES.finalRange);
  });
});

describe('an original Brix so small its gravity would be exactly 1', () => {
  test('counts as 0: out of range, with or without a final Brix', () => {
    // 1e-15 Brix gives 1 + 4e-18, which is exactly 1 as a JavaScript number.
    for (const originalBrix of [1e-15, `0.${'0'.repeat(14)}1`, 1e-14, Number.MIN_VALUE]) {
      for (const finalBrix of ['', '0']) {
        assertInputError(() => calc({ originalBrix, finalBrix }), 'originalBrix', 'out-of-range', MESSAGES.originalRange);
      }
    }
  });

  test('the cut-off sits between 0.00000000000003 and 0.0000000000001 Brix, for every factor', () => {
    for (const correctionFactor of FACTORS) {
      assertInputError(() => calc({ originalBrix: 3e-14, finalBrix: '', correctionFactor }), 'originalBrix', 'out-of-range', MESSAGES.originalRange);
      assert.ok(calc({ originalBrix: 1e-13, finalBrix: '', correctionFactor }).og > 1, correctionFactor);
    }
  });

  test('the smallest original Brix allowed gives a starting gravity over 1 at every factor from 1.00 to 1.10', () => {
    // Found by halving: the smallest figure the module takes at all.
    let low = 0;
    let high = 1e-12;
    const takes = (b) => errorFrom(() => calc({ originalBrix: b, finalBrix: '' })) === null;
    for (let i = 0; i < 200; i += 1) {
      const mid = (low + high) / 2;
      if (takes(mid)) high = mid;
      else low = mid;
    }
    const wrong = [];
    for (let i = 0; i <= 100; i += 1) {
      const correctionFactor = 1 + i / 1000;
      const r = calc({ originalBrix: high, finalBrix: '', correctionFactor });
      if (!(r.og > 1)) wrong.push(`factor ${correctionFactor}: ${r.og}`);
    }
    assert.deepEqual(wrong, []);
  });
});

describe('a gravity typed in a Brix field', () => {
  test('an original Brix of 1.050 gets the gravity hint', () => {
    assertInputError(() => calc({ originalBrix: '1.050' }), 'originalBrix', 'gravity', MESSAGES.gravity);
  });

  test('a final Brix of 1.010 gets the gravity hint', () => {
    assertInputError(() => calc({ finalBrix: '1.010' }), 'finalBrix', 'gravity', MESSAGES.gravity);
  });

  test('figures from 0.98 to 1.2 are gravities; just outside them they are Brix', () => {
    for (const value of ['0.98', '0.980', '1', '1.000', '1.2', '1.200', 0.98, 1.2]) {
      assertInputError(() => calc({ originalBrix: value }), 'originalBrix', 'gravity', MESSAGES.gravity);
      assertInputError(() => calc({ finalBrix: value }), 'finalBrix', 'gravity', MESSAGES.gravity);
    }
    for (const value of ['0.979', '1.201', 0.9799, nextUp(1.2)]) {
      assert.doesNotThrow(() => calc({ originalBrix: value, finalBrix: '' }), `original ${value}`);
      assert.doesNotThrow(() => calc({ finalBrix: value }), `final ${value}`);
    }
  });

  test('every gravity from 0.980 to 1.200 in steps of 0.001 gets the hint in both Brix fields', () => {
    const wrong = [];
    for (let points = 980; points <= 1200; points += 1) {
      const gravity = (points / 1000).toFixed(3);
      if (errorFrom(() => calc({ originalBrix: gravity }))?.code !== 'gravity') wrong.push(`original ${gravity}`);
      if (errorFrom(() => calc({ finalBrix: gravity }))?.code !== 'gravity') wrong.push(`final ${gravity}`);
    }
    assert.deepEqual(wrong, []);
  });

  test('the hint comes before the range and "higher than the original" checks', () => {
    // A final 1.050 is above an original 0.5, but the hint is what helps.
    assertInputError(() => calc({ originalBrix: '0.5', finalBrix: '1.050' }), 'finalBrix', 'gravity', MESSAGES.gravity);
    // An original 1.050 is below the final 6.5: the hint goes on the original, not "higher" on the final.
    assertInputError(() => calc({ originalBrix: '1.050', finalBrix: '6.5' }), 'originalBrix', 'gravity', MESSAGES.gravity);
  });

  test('the hint carries no figures', () => {
    assert.deepEqual({ ...errorFrom(() => calc({ originalBrix: '1.050' })).values }, {});
  });

  test('brixToGravity and finalGravity on their own also give the hint', () => {
    assertInputError(() => brixToGravity('1.048'), 'originalBrix', 'gravity', MESSAGES.gravity);
    assertInputError(() => finalGravity('12.5', '1.012'), 'finalBrix', 'gravity', MESSAGES.gravity);
  });
});

describe('final Brix above the original Brix', () => {
  test('a final Brix above the original Brix is an error on the final Brix', () => {
    assertInputError(() => calc({ originalBrix: '12.5', finalBrix: '12.6' }), 'finalBrix', 'above-original', MESSAGES.aboveOriginal);
  });

  test('the readings are compared as typed, whatever the factor', () => {
    for (const correctionFactor of FACTORS) {
      assertInputError(() => calc({ finalBrix: '13', correctionFactor }), 'finalBrix', 'above-original', MESSAGES.aboveOriginal);
    }
  });

  test('at every 0.1 from 0.1 to 39.9, a final Brix 0.1 above the original is "higher than the original"', () => {
    const wrong = [];
    for (const original of brixSteps(0.1, 39.9).filter(notGravityLike)) {
      const above = (Number(original) + 0.1).toFixed(1);
      if (!notGravityLike(above)) continue;
      const err = errorFrom(() => calc({ originalBrix: original, finalBrix: above }));
      if (err?.code !== 'above-original') wrong.push(`${original} / ${above}: ${err?.code ?? 'no error'}`);
    }
    assert.deepEqual(wrong, []);
  });

  test('a final Brix equal to the original is never "higher than the original"', () => {
    const wrong = [];
    for (const brix of brixSteps(0.1, 40).filter(notGravityLike)) {
      const err = errorFrom(() => calc({ originalBrix: brix, finalBrix: brix }));
      if (err?.code === 'above-original') wrong.push(brix);
    }
    assert.deepEqual(wrong, []);
  });

  test('finalGravity on its own rejects a final Brix above the original', () => {
    assertInputError(() => finalGravity('12.5', '13'), 'finalBrix', 'above-original', MESSAGES.aboveOriginal);
  });
});

describe("final gravity outside a sensible range (Terrill's cubic)", () => {
  test('a final gravity below 0.980 is an error on the final Brix', () => {
    // 12.5 / 0.6 Brix at 1.04: the cubic gives 0.9795.
    assertInputError(() => calc({ originalBrix: '12.5', finalBrix: '0.6' }), 'finalBrix', 'fg-too-low', MESSAGES.fgTooLow);
  });

  test('a final gravity above the starting gravity is an error on the final Brix', () => {
    // 15 / 14.5 Brix at 1.04: the cubic gives 1.0591, over the starting gravity of 1.0587.
    assertInputError(() => calc({ originalBrix: '15', finalBrix: '14.5' }), 'finalBrix', 'fg-above-og', MESSAGES.fgAboveOg);
  });

  test('the "below 0.980" error carries its limit as the message writes it; "above" carries no figures', () => {
    assert.deepEqual({ ...errorFrom(() => calc({ originalBrix: '12.5', finalBrix: '0.6' })).values }, { min: '0.980' });
    assert.deepEqual({ ...errorFrom(() => calc({ originalBrix: '15', finalBrix: '14.5' })).values }, {});
  });

  test('finalGravity on its own gives the same errors', () => {
    assertInputError(() => finalGravity('12.5', '0.6'), 'finalBrix', 'fg-too-low', MESSAGES.fgTooLow);
    assertInputError(() => finalGravity('15', '14.5'), 'finalBrix', 'fg-above-og', MESSAGES.fgAboveOg);
  });

  test('brixToGravity never runs the cubic check: it has no final Brix', () => {
    assert.doesNotThrow(() => brixToGravity('40', '1.00'));
  });

  // Where the boundary sits within the limits, at 0.1 Brix steps and the
  // default factor of 1.04. The nearest of these is 0.0000085 from 0.980, far
  // more than the rounding in the formulas.
  test('original 12.5 Brix: a final of 0.7 gives a result, 0.6 is below 0.980', () => {
    assert.ok(calc({ originalBrix: '12.5', finalBrix: '0.7' }).fg >= 0.98);
    assert.equal(errorFrom(() => calc({ originalBrix: '12.5', finalBrix: '0.6' })).code, 'fg-too-low');
  });

  test('original 15 Brix: finals from 1.0 to 14.4 give a result (1.0 to 1.2 get the gravity hint first); 0.9 is below 0.980 and 14.5 above the starting gravity', () => {
    const wrong = [];
    for (const finalBrix of brixSteps(1.0, 14.4).filter(notGravityLike)) {
      const err = errorFrom(() => calc({ originalBrix: '15', finalBrix }));
      if (err) wrong.push(`${finalBrix}: ${err.code}`);
    }
    assert.deepEqual(wrong, []);
    assert.equal(errorFrom(() => calc({ originalBrix: '15', finalBrix: '0.9' })).code, 'fg-too-low');
    assert.equal(errorFrom(() => calc({ originalBrix: '15', finalBrix: '14.5' })).code, 'fg-above-og');
  });

  test('original 40 Brix: finals from 18.4 to 23.5 give a result; 18.3 is below 0.980 and 23.6 above the starting gravity', () => {
    assert.equal(errorFrom(() => calc({ originalBrix: '40', finalBrix: '18.4' })), null);
    assert.equal(errorFrom(() => calc({ originalBrix: '40', finalBrix: '23.5' })), null);
    assert.equal(errorFrom(() => calc({ originalBrix: '40', finalBrix: '18.3' })).code, 'fg-too-low');
    assert.equal(errorFrom(() => calc({ originalBrix: '40', finalBrix: '23.6' })).code, 'fg-above-og');
  });

  test('a final of 0 Brix gives a result for originals up to 6.9 and is below 0.980 from 7.0 to 40', () => {
    const wrong = [];
    for (const originalBrix of brixSteps(0.1, 40).filter(notGravityLike)) {
      const code = errorFrom(() => calc({ originalBrix, finalBrix: '0' }))?.code ?? null;
      const want = Number(originalBrix) <= 6.9 ? null : 'fg-too-low';
      if (code !== want) wrong.push(`${originalBrix}: ${code}, want ${want}`);
    }
    assert.deepEqual(wrong, []);
  });

  test('equal readings give a final gravity at or below the starting gravity only for originals from 4.6 to 13.5 Brix at 1.00, 4.7 to 14.0 at 1.04, and 5.0 to 14.8 at 1.10', () => {
    // The cubic is made for fermented beer: with no alcohol it drifts off.
    const BANDS = { '1.00': [4.6, 13.5], '1.04': [4.7, 14.0], '1.10': [5.0, 14.8] };
    const wrong = [];
    for (const [correctionFactor, [from, to]] of Object.entries(BANDS)) {
      for (const brix of brixSteps(0.1, 40).filter(notGravityLike)) {
        const code = errorFrom(() => calc({ originalBrix: brix, finalBrix: brix, correctionFactor }))?.code ?? null;
        const want = Number(brix) >= from && Number(brix) <= to ? null : 'fg-above-og';
        if (code !== want) wrong.push(`${brix} at ${correctionFactor}: ${code}, want ${want}`);
      }
    }
    assert.deepEqual(wrong, []);
  });

  test("the error comes exactly where Terrill's cubic gives below 0.980 or above the starting gravity (every 0.1 Brix, factors 1.00, 1.04 and 1.10)", () => {
    const wrong = [];
    for (const original of brixSteps(0.1, 40).filter(notGravityLike)) {
      for (const final of brixSteps(0, Number(original)).filter(notGravityLike)) {
        for (const correctionFactor of FACTORS) {
          const want = expected(original, final, correctionFactor);
          // Too close to a limit to call: the two ways of writing the formula can differ in the last digit.
          if (Math.abs(want.fg - 0.98) < 1e-12 || Math.abs(want.fg - want.og) < 1e-12) continue;
          const code = errorFrom(() => calc({ originalBrix: original, finalBrix: final, correctionFactor }))?.code ?? null;
          if (code !== want.code && wrong.length < 10) wrong.push(`${original} / ${final} at ${correctionFactor}: ${code}, want ${want.code}`);
        }
      }
    }
    assert.deepEqual(wrong, []);
  });

  test('for each original Brix, the finals that give a result are one unbroken run', () => {
    // The cubic's final gravity rises with the final Brix, so there is one
    // lowest and one highest final that work, and every final between them works.
    const wrong = [];
    for (const originalBrix of brixSteps(0.1, 40).filter(notGravityLike)) {
      for (const correctionFactor of FACTORS) {
        const works = brixSteps(0, Number(originalBrix))
          .filter(notGravityLike)
          .map((finalBrix) => errorFrom(() => calc({ originalBrix, finalBrix, correctionFactor })) === null);
        const runs = works.filter((ok, i) => ok && !works[i - 1]).length;
        if (runs > 1) wrong.push(`${originalBrix} at ${correctionFactor}: ${runs} runs`);
      }
    }
    assert.deepEqual(wrong.slice(0, 10), []);
  });
});

describe('empty readings', () => {
  const BLANKS = ['', '   ', '\t\n', null, undefined];

  test('an empty original Brix asks for it', () => {
    for (const originalBrix of BLANKS) assertInputError(() => calc({ originalBrix }), 'originalBrix', 'empty', MESSAGES.originalEmpty);
    const { originalBrix, ...noOriginal } = BASE;
    assertInputError(() => calculateRefractometer(noOriginal), 'originalBrix', 'empty', MESSAGES.originalEmpty);
  });

  test('brixToGravity and finalGravity on their own ask for an empty original Brix', () => {
    for (const originalBrix of BLANKS) {
      assertInputError(() => brixToGravity(originalBrix), 'originalBrix', 'empty', MESSAGES.originalEmpty);
      assertInputError(() => finalGravity(originalBrix, '6.5'), 'originalBrix', 'empty', MESSAGES.originalEmpty);
    }
  });
});

describe('which error comes first', () => {
  const ALL_BAD = { originalBrix: 'x', finalBrix: 'x', correctionFactor: 'x' };

  test('the original Brix is checked first', () => {
    assert.equal(errorFrom(() => calculateRefractometer(ALL_BAD)).field, 'originalBrix');
  });

  test('then the final Brix, then the correction factor', () => {
    assert.equal(errorFrom(() => calculateRefractometer({ ...ALL_BAD, originalBrix: '12.5' })).field, 'finalBrix');
    assert.equal(errorFrom(() => calculateRefractometer({ ...ALL_BAD, originalBrix: '12.5', finalBrix: '6.5' })).field, 'correctionFactor');
  });

  test('a final Brix above the original comes before a bad factor', () => {
    assert.equal(errorFrom(() => calc({ finalBrix: '13', correctionFactor: 'x' })).code, 'above-original');
  });

  test("the cubic's checks come after the factor is checked", () => {
    assert.equal(errorFrom(() => calc({ finalBrix: '0.6', correctionFactor: '2' })).field, 'correctionFactor');
    assert.equal(errorFrom(() => calc({ originalBrix: '15', finalBrix: '14.5', correctionFactor: 'x' })).field, 'correctionFactor');
  });

  test('swapping each bad field for the stand-in in the JSDoc and trying again marks exactly the bad fields, each once', () => {
    // How the page can mark every bad field at once, as calculator.js does for
    // calculatePriming. An error from the cubic is shown only when no other
    // field is marked: a stand-in may have caused it.
    const STAND_INS = { originalBrix: ORIGINAL_BRIX_RANGE.max, finalBrix: '', correctionFactor: '' };
    const CUBIC = new Set(['fg-too-low', 'fg-above-og']);
    const ORIGINALS = { good: ['12.5', '5', '20', '40', '0.5'], bad: ['', 'x', '1.050', '0', '41', '1e1', 1e-15] };
    const FINALS = { good: ['', '6.5', '0', '0.6', '12.5', '14.5', '20'], bad: ['x', '1.010', '-1', '41'] };
    const FACTOR_VALUES = { good: ['', '1.00', '1.04', '1.10'], bad: ['x', '0.9', '1.2', '104'] };
    const wrong = [];
    for (const originalBrix of [...ORIGINALS.good, ...ORIGINALS.bad]) {
      for (const finalBrix of [...FINALS.good, ...FINALS.bad]) {
        for (const correctionFactor of [...FACTOR_VALUES.good, ...FACTOR_VALUES.bad]) {
          // The fields the page should mark, worked out from the lists above and the formulas.
          const want = new Set();
          if (ORIGINALS.bad.includes(originalBrix)) want.add('originalBrix');
          if (FACTOR_VALUES.bad.includes(correctionFactor)) want.add('correctionFactor');
          if (FINALS.bad.includes(finalBrix)) want.add('finalBrix');
          else if (finalBrix !== '' && !want.has('originalBrix') && Number(finalBrix) > Number(originalBrix)) want.add('finalBrix');
          else if (finalBrix !== '' && want.size === 0 && expected(originalBrix, finalBrix, correctionFactor || '1.04').code) want.add('finalBrix');

          const trial = { originalBrix, finalBrix, correctionFactor };
          const marked = new Set();
          let ended = false;
          for (let i = 0; i <= 3 && !ended; i += 1) {
            const err = errorFrom(() => calculateRefractometer(trial));
            if (!err) {
              ended = true;
            } else if (CUBIC.has(err.code)) {
              if (marked.size === 0) marked.add(err.field);
              ended = true;
            } else if (marked.has(err.field)) {
              break;
            } else {
              marked.add(err.field);
              trial[err.field] = STAND_INS[err.field];
            }
          }
          const label = JSON.stringify({ originalBrix, finalBrix, correctionFactor });
          if (!ended) wrong.push(`${label}: never ended`);
          else if ([...marked].sort().join() !== [...want].sort().join()) wrong.push(`${label}: marked ${[...marked]}, want ${[...want]}`);
        }
      }
    }
    assert.deepEqual(wrong.slice(0, 10), []);
  });
});

// ---------------------------------------------------------------------------
// Strict number parsing: the same rules as abv.js.
// ---------------------------------------------------------------------------

const FIELDS = [
  { field: 'originalBrix', notANumber: MESSAGES.originalNotNumber },
  { field: 'finalBrix', notANumber: MESSAGES.finalNotNumber },
  { field: 'correctionFactor', notANumber: MESSAGES.factorNotNumber },
];

// Other fields good, so only the field under test can go wrong.
const GOOD = { originalBrix: '12.5', finalBrix: '6.5', correctionFactor: '1.04' };
const calcWith = (field, value) => calculateRefractometer({ ...GOOD, [field]: value });

function assertNotANumber(field, notANumber, texts) {
  for (const text of texts) {
    assertInputError(() => calcWith(field, text), field, 'not-number', notANumber);
  }
}

describe('plain decimal text only', () => {
  // Where Number() would read a valid value, so only the text check stops it.
  const LOOKS_VALID = {
    originalBrix: { hex: ['0xC', '0XC'], binary: ['0b1100', '0B1100'], octal: ['0o14', '0O14'], exponent: ['1.25e1', '1.25E1', '125e-1', '0.125e2', '12.5e0'] },
    finalBrix: { hex: ['0x6', '0X6'], binary: ['0b110', '0B110'], octal: ['0o6', '0O6'], exponent: ['6.5e0', '65e-1', '0.65E1', '6.5e+0'] },
    correctionFactor: { hex: ['0x1', '0X1'], binary: ['0b1', '0B1'], octal: ['0o1', '0O1'], exponent: ['1.04e0', '104e-2', '1.04E0', '0.104e1'] },
  };

  test('hex text is not a number in any field', () => {
    for (const { field, notANumber } of FIELDS) assertNotANumber(field, notANumber, LOOKS_VALID[field].hex);
  });

  test('binary text is not a number in any field', () => {
    for (const { field, notANumber } of FIELDS) assertNotANumber(field, notANumber, LOOKS_VALID[field].binary);
  });

  test('octal text is not a number in any field', () => {
    for (const { field, notANumber } of FIELDS) assertNotANumber(field, notANumber, LOOKS_VALID[field].octal);
  });

  test('hex, binary and octal text with a sign or spaces around it is not a number in any field', () => {
    for (const { field, notANumber } of FIELDS) {
      assertNotANumber(field, notANumber, [' 0x1 ', '-0x1', '+0b1', '\t0o1\n', ' -0X6 ']);
    }
  });

  test('a number with an exponent is not a number in any field', () => {
    for (const { field, notANumber } of FIELDS) assertNotANumber(field, notANumber, LOOKS_VALID[field].exponent);
  });

  test('thousands commas and decimal commas are not a number in any field', () => {
    for (const { field, notANumber } of FIELDS) assertNotANumber(field, notANumber, ['12,5', '6,5', '1,04', '1,000', '1,000.5']);
  });

  test('Infinity, NaN and figures too big to hold are not a number in any field', () => {
    const tooBig = `1${'0'.repeat(400)}`;
    for (const { field, notANumber } of FIELDS) {
      assertNotANumber(field, notANumber, ['Infinity', '-Infinity', 'NaN', Infinity, -Infinity, NaN, tooBig]);
    }
  });

  test('text that is only part of a number is not a number in any field', () => {
    for (const { field, notANumber } of FIELDS) assertNotANumber(field, notANumber, ['.', '+', '-', '+.', '1.0.5', '1..0', 'e5']);
  });

  test('letters, units, underscores and doubled signs are not a number in any field', () => {
    for (const { field, notANumber } of FIELDS) {
      assertNotANumber(field, notANumber, ['12.5 Bx', '12.5°Bx', '12.5 °Brix', '12.5%', '6.5abc', '1_2', '--6', '+-6']);
    }
  });

  test('Thai, Arabic-Indic and full-width digits are not a number in any field', () => {
    // ๑๒.๕ is 12.5 in Thai digits, ٦ is 6 in Arabic-Indic, １．０４ is 1.04 full width.
    for (const { field, notANumber } of FIELDS) {
      assertNotANumber(field, notANumber, ['๑๒.๕', '๖', '٦', '١٢', '１２．５', '６', '１.０４', '1.0４']);
    }
  });

  test('a value that is neither a number nor text is not a number in any field', () => {
    for (const { field, notANumber } of FIELDS) assertNotANumber(field, notANumber, [true, false, {}, [], [12.5]]);
  });

  test('plain decimal text with spaces, a sign, a leading or trailing point or leading zeros is read as its value', () => {
    const SAME = {
      // Each value must work with the other GOOD fields: a final of 0.8 is
      // the lowest 0.1 step over 0.7, where 12.5 Brix at 1.04 starts to work.
      originalBrix: [['12.5', [' 12.5 ', '+12.5', '012.5', '12.50', '\t12.5\n']], ['20', ['20.', '+20', '020', '20.0', ' 20 ']]],
      finalBrix: [['6.5', [' 6.5 ', '+6.5', '06.5', '6.50']], ['0.8', ['.8', '+.8', '0.80', ' .8 ']]],
      correctionFactor: [['1.04', [' 1.04 ', '+1.04', '01.04', '1.040']], ['1', ['1.', '+1', '1.00', ' 1 ']]],
    };
    for (const { field } of FIELDS) {
      for (const [plain, texts] of SAME[field]) {
        const want = calcWith(field, plain);
        for (const text of texts) assert.deepEqual(calcWith(field, text), want, `${field}: ${JSON.stringify(text)}`);
      }
    }
  });

  test('every short text over "01.e+-x ," is "not a number" exactly when it is not plain decimal text (final Brix and correction factor)', () => {
    // Written here, not taken from refractometer.js: an optional sign, digits
    // with an optional point, at least one digit, and nothing else.
    const isDigit = (ch) => ch !== undefined && ch >= '0' && ch <= '9';
    function isPlainDecimal(s) {
      let i = 0;
      if (s[i] === '+' || s[i] === '-') i += 1;
      let digits = 0;
      while (isDigit(s[i])) { i += 1; digits += 1; }
      if (s[i] === '.') {
        i += 1;
        while (isDigit(s[i])) { i += 1; digits += 1; }
      }
      return digits > 0 && i === s.length;
    }

    const ALPHABET = ['0', '1', '.', 'e', '+', '-', 'x', ' ', ','];
    let texts = [''];
    let layer = [''];
    for (let len = 1; len <= 5; len += 1) {
      layer = layer.flatMap((prefix) => ALPHABET.map((ch) => prefix + ch));
      texts = texts.concat(layer);
    }
    assert.equal(texts.length, 66_430);

    const wrong = [];
    for (const field of ['finalBrix', 'correctionFactor']) {
      for (const text of texts) {
        const t = text.trim();
        const expectNotANumber = t !== '' && !isPlainDecimal(t);
        const gotNotANumber = errorFrom(() => calcWith(field, text))?.code === 'not-number';
        if (gotNotANumber !== expectNotANumber && wrong.length < 10) {
          wrong.push(`${field} ${JSON.stringify(text)}: ${gotNotANumber ? 'rejected' : 'read as a number'}`);
        }
      }
    }
    assert.deepEqual(wrong, []);
  });
});

describe('long pasted text stays fast', () => {
  // Each shape is tried at 20,000 characters first, so a slow (quadratic)
  // check fails fast there instead of hanging at 1,000,000 characters.
  function assertQuick(run) {
    for (const [size, limitMs] of [[20_000, 50], [1_000_000, 100]]) {
      const start = performance.now();
      run(size);
      const ms = performance.now() - start;
      assert.ok(ms < limitMs, `took ${ms.toFixed(0)} ms at ${size} characters (limit ${limitMs} ms)`);
    }
  }

  const half = (n) => Math.floor(n / 2);
  const ones = (n) => '1'.repeat(n);
  const SHAPES = [
    { name: 'digits then one bad character ("111…1x")', make: (n) => `${ones(n)}x` },
    { name: 'digits, a point, digits, then one bad character ("111.111…x")', make: (n) => `${ones(half(n))}.${ones(half(n))}x` },
    { name: 'digits then an exponent ("111…e5")', make: (n) => `${ones(n)}e5` },
    { name: 'a long run of points ("……")', make: (n) => '.'.repeat(n) },
    { name: 'a long run of signs then a digit ("+-+-…1")', make: (n) => `${'+-'.repeat(half(n))}1` },
    { name: '"1." over and over ("1.1.1.…")', make: (n) => '1.'.repeat(half(n)) },
    { name: 'thousands commas over and over ("1,000,000,…")', make: (n) => `1${',000'.repeat(Math.floor(n / 4))}` },
    { name: 'Thai digits ("๑๒๑๒…")', make: (n) => '๑๒'.repeat(half(n)) },
  ];

  for (const { name, make } of SHAPES) {
    test(`${name} is rejected in under 100 ms at 1,000,000 characters, in every field`, () => {
      for (const { field, notANumber } of FIELDS) {
        assertQuick((size) => assertInputError(() => calcWith(field, make(size)), field, 'not-number', notANumber));
      }
    });
  }

  test('a long plain decimal ("12.5000…0") is read as its value in under 100 ms at 1,000,000 characters', () => {
    const want = calcWith('originalBrix', '12.5');
    assertQuick((size) => assert.deepEqual(calcWith('originalBrix', `12.5${'0'.repeat(size)}`), want));
  });

  test('long blank text is still blank in under 100 ms at 1,000,000 characters', () => {
    assertQuick((size) => assertInputError(() => calcWith('originalBrix', ' '.repeat(size)), 'originalBrix', 'empty', MESSAGES.originalEmpty));
    assertQuick((size) => assert.equal(calcWith('finalBrix', ' '.repeat(size)).fg, null));
    assertQuick((size) => assert.deepEqual(calcWith('correctionFactor', ' '.repeat(size)), calcWith('correctionFactor', '1.04')));
  });
});

// ---------------------------------------------------------------------------

/** What is wrong with a result, or null when every figure is fine. */
function badFigures(r) {
  if (!(r.og > 1) || !isPlainFigure(r.og)) return `og ${r.og}`;
  if (r.fg === null) return r.abvPercent === null && r.attenuationPercent === null ? null : 'figures with no fg';
  const figures = { fg: r.fg, abvPercent: r.abvPercent, attenuationPercent: r.attenuationPercent };
  for (const [name, n] of Object.entries(figures)) {
    if (!isPlainFigure(n) || Object.is(n, -0)) return `${name} ${n}`;
  }
  if (r.abvPercent < 0 || r.attenuationPercent < 0) return `negative: ${r.abvPercent}, ${r.attenuationPercent}`;
  if (r.fg < 0.98 || r.fg > r.og) return `fg ${r.fg} outside 0.980 to og ${r.og}`;
  return null;
}

/** A small seeded random number generator (mulberry32), so a failure can be repeated. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('no figure is Infinity, NaN, -0 or in exponent form within the limits', () => {
  test('every 0.1 Brix original and final, factors 1.00, 1.04 and 1.10: plain figures or an error from the cubic check', () => {
    const wrong = [];
    for (const original of brixSteps(0.1, 40).filter(notGravityLike)) {
      for (const final of ['', ...brixSteps(0, Number(original)).filter(notGravityLike)]) {
        for (const correctionFactor of FACTORS) {
          const inputs = { originalBrix: original, finalBrix: final, correctionFactor };
          const err = errorFrom(() => calculateRefractometer(inputs));
          if (err) {
            if (err.field !== 'finalBrix' || !['fg-too-low', 'fg-above-og'].includes(err.code)) wrong.push(`${JSON.stringify(inputs)}: ${err.code}`);
            continue;
          }
          const bad = badFigures(calculateRefractometer(inputs));
          if (bad) wrong.push(`${JSON.stringify(inputs)}: ${bad}`);
        }
      }
    }
    assert.deepEqual(wrong.slice(0, 10), []);
  });

  test('50,000 random readings and factors within the limits, as numbers and as text: plain figures or an error from the cubic check, never an AbvInputError', () => {
    const random = seeded(33);
    // String() writes exponents below 0.000001, which the module rightly rejects.
    const asInput = (x, kind) => (kind === 0 ? x : kind === 1 ? (x < 1e-6 ? x.toFixed(8) : String(x)) : x.toFixed(kind));
    const wrong = [];
    let results = 0;
    for (let i = 0; i < 50_000 && wrong.length < 10; i += 1) {
      const kind = Math.floor(random() * 4); // a number, String(), 1 or 2 decimals
      let originalBrix = asInput(40 * (1 - random()), kind); // (0, 40]
      if (!notGravityLike(originalBrix) || Number(originalBrix) <= 0) originalBrix = '12.5';
      let finalBrix = random() < 0.1 ? '' : asInput(Number(originalBrix) * random(), kind);
      if (finalBrix !== '' && (!notGravityLike(finalBrix) || Number(finalBrix) > Number(originalBrix))) finalBrix = '0';
      const correctionFactor = random() < 0.2 ? '' : asInput(1 + 0.1 * random(), kind === 1 ? 1 : 0);
      const inputs = { originalBrix, finalBrix, correctionFactor };
      let r;
      try {
        r = calculateRefractometer(inputs);
      } catch (err) {
        const fromCubic = err instanceof RefractometerInputError && err.field === 'finalBrix' && ['fg-too-low', 'fg-above-og'].includes(err.code);
        if (!fromCubic || err instanceof AbvInputError) wrong.push(`${JSON.stringify(inputs)}: ${err.name} ${err.code}`);
        continue;
      }
      results += 1;
      const bad = badFigures(r);
      if (bad) wrong.push(`${JSON.stringify(inputs)}: ${bad}`);
    }
    assert.deepEqual(wrong, []);
    assert.ok(results > 20_000, `only ${results} results`);
  });

  test('tiny original Brix readings still give plain figures (huge attenuation, but finite)', () => {
    const wrong = [];
    for (const originalBrix of [1e-13, 1e-10, 0.0001, 0.01, 0.1]) {
      for (const finalBrix of ['', 0, originalBrix / 2, originalBrix]) {
        for (const correctionFactor of FACTORS) {
          const inputs = { originalBrix, finalBrix, correctionFactor };
          const err = errorFrom(() => calculateRefractometer(inputs));
          if (err) {
            if (err.code !== 'fg-above-og') wrong.push(`${JSON.stringify(inputs)}: ${err.code}`);
            continue;
          }
          const bad = badFigures(calculateRefractometer(inputs));
          if (bad) wrong.push(`${JSON.stringify(inputs)}: ${bad}`);
        }
      }
    }
    assert.deepEqual(wrong, []);
  });
});

describe('agrees with abv.js', () => {
  test('the highest starting gravity within the limits (40 Brix at factor 1.00) is within abv.js OG_RANGE', () => {
    const highest = brixToGravity(ORIGINAL_BRIX_RANGE.max, CORRECTION_FACTOR_RANGE.min);
    assertNear(highest, 1.17904, 0.00001);
    assert.ok(highest <= OG_RANGE.max);
  });

  test('the lowest final gravity is the lowest abv.js takes', () => {
    assert.equal(MIN_FINAL_GRAVITY, FG_RANGE.min);
  });

  test('a gravity-looking figure is any reading abv.js takes as a gravity', () => {
    assert.deepEqual({ ...GRAVITY_LOOKALIKE_RANGE }, { min: FG_RANGE.min, max: OG_RANGE.max });
  });
});

describe('exported data', () => {
  test('the limits are original Brix over 0 to 40, final Brix 0 to 40, factor 1.00 to 1.10, gravities 0.98 to 1.2', () => {
    assert.deepEqual({ ...ORIGINAL_BRIX_RANGE }, { min: 0, max: 40 });
    assert.deepEqual({ ...FINAL_BRIX_RANGE }, { min: 0, max: 40 });
    assert.deepEqual({ ...CORRECTION_FACTOR_RANGE }, { min: 1, max: 1.1 });
    assert.deepEqual({ ...GRAVITY_LOOKALIKE_RANGE }, { min: 0.98, max: 1.2 });
    assert.equal(MIN_FINAL_GRAVITY, 0.98);
  });

  test('the default factor sits inside the factor range', () => {
    assert.ok(DEFAULT_CORRECTION_FACTOR >= CORRECTION_FACTOR_RANGE.min && DEFAULT_CORRECTION_FACTOR <= CORRECTION_FACTOR_RANGE.max);
  });

  test('ERROR_CODES lists every code the module throws, and only those', () => {
    const thrown = new Set([
      errorFrom(() => calc({ originalBrix: '' })).code,
      errorFrom(() => calc({ originalBrix: 'x' })).code,
      errorFrom(() => calc({ originalBrix: '1.050' })).code,
      errorFrom(() => calc({ originalBrix: '41' })).code,
      errorFrom(() => calc({ finalBrix: '13' })).code,
      errorFrom(() => calc({ finalBrix: '0.6' })).code,
      errorFrom(() => calc({ originalBrix: '15', finalBrix: '14.5' })).code,
    ]);
    assert.deepEqual([...ERROR_CODES].sort(), [...thrown].sort());
  });

  test('RefractometerInputError is a RangeError with a name, field, code and values', () => {
    const err = new RefractometerInputError('Message.', 'finalBrix', 'fg-too-low', { min: '0.980' });
    assert.ok(err instanceof RangeError);
    assert.equal(err.name, 'RefractometerInputError');
    assert.equal(err.message, 'Message.');
    assert.equal(err.field, 'finalBrix');
    assert.equal(err.code, 'fg-too-low');
    assert.deepEqual({ ...err.values }, { min: '0.980' });
    assert.deepEqual({ ...new RefractometerInputError('Message.', 'originalBrix', 'empty').values }, {});
  });

  test('exported data and error values cannot be changed by accident', () => {
    for (const data of [ORIGINAL_BRIX_RANGE, FINAL_BRIX_RANGE, CORRECTION_FACTOR_RANGE, GRAVITY_LOOKALIKE_RANGE, ERROR_CODES]) {
      assert.ok(Object.isFrozen(data));
    }
    assert.ok(Object.isFrozen(errorFrom(() => calc({ originalBrix: '41' })).values));
  });
});

describe('module purity', () => {
  const raw = readFileSync(new URL('../docs/js/refractometer.js', import.meta.url), 'utf8');
  // Code only: block comments, line comments and string contents removed.
  const code = raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    .replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''");

  test('refractometer.js imports only abv.js', () => {
    const imports = [...raw.matchAll(/^\s*import\b[^;]*?from\s*['"]([^'"]+)['"]/gm)].map((m) => m[1]);
    assert.deepEqual(imports, ['./abv.js']);
    assert.doesNotMatch(code, /\brequire\s*\(|\bimportScripts\b|\bimport\s*\(/);
    assert.doesNotMatch(raw, /https?:\/\//);
  });

  test('refractometer.js has no eval, Function constructor or timers', () => {
    assert.doesNotMatch(code, /\beval\b|\bFunction\s*\(|new\s+Function\b|\bsetTimeout\b|\bsetInterval\b/);
  });

  test('refractometer.js has no DOM, storage, network or Node code', () => {
    assert.doesNotMatch(
      code,
      /\b(window|document|navigator|location|HTMLElement|Element|Node|addEventListener|querySelector\w*|getElementById|innerHTML|textContent|localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|WebSocket|process|Buffer|globalThis|self|console)\b/,
    );
  });

  test('calculateRefractometer does not change the inputs object', () => {
    const inputs = { originalBrix: '12.5', finalBrix: '6.5', correctionFactor: '1.04' };
    calculateRefractometer(inputs);
    assert.deepEqual(inputs, { originalBrix: '12.5', finalBrix: '6.5', correctionFactor: '1.04' });
  });

  test('calculateRefractometer keeps no state between calls: the same inputs always give the same result', () => {
    const inputs = { originalBrix: '15', finalBrix: '7.5', correctionFactor: '1.04' };
    const first = calculateRefractometer(inputs);
    errorFrom(() => calculateRefractometer({ originalBrix: '1.050', finalBrix: 'x', correctionFactor: '9' }));
    calculateRefractometer({ originalBrix: '40', finalBrix: '20', correctionFactor: '1.00' });
    assert.deepEqual(calculateRefractometer(inputs), first);
  });
});
