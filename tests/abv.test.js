// Tests for the ABV maths (T26): docs/js/abv.js.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ABV_FACTOR,
  AbvInputError,
  DEFAULT_CALIBRATION_C,
  ERROR_CODES,
  FG_RANGE,
  GRAVITY_POINTS_RANGE,
  OG_RANGE,
  TEMP_RANGE_C,
  abvPercent,
  attenuationPercent,
  calculateAbv,
  correctGravity,
} from '../docs/js/abv.js';

// Reference cases from PROJECT.md, "ABV reference".
const REFERENCE_CASES = [
  { og: '1.050', fg: '1.010', sampleTempC: '20', calibrationTempC: '20', correctedOg: 1.05, correctedFg: 1.01, abv: 5.25, attenuation: 80.0 },
  { og: '1.065', fg: '1.012', sampleTempC: '20', calibrationTempC: '20', correctedOg: 1.065, correctedFg: 1.012, abv: 6.96, attenuation: 81.5 },
  { og: '1.080', fg: '1.016', sampleTempC: '20', calibrationTempC: '20', correctedOg: 1.08, correctedFg: 1.016, abv: 8.4, attenuation: 80.0 },
  { og: '1.050', fg: '1.010', sampleTempC: '30', calibrationTempC: '20', correctedOg: 1.0526, correctedFg: 1.0125, abv: 5.26, attenuation: 76.2 },
  { og: '1.060', fg: '1.012', sampleTempC: '15.6', calibrationTempC: '20', correctedOg: 1.0592, correctedFg: 1.0112, abv: 6.3, attenuation: 81.1 },
];

// Tolerances from PROJECT.md.
const ABV_TOLERANCE = 0.05; // % ABV
const ATTENUATION_TOLERANCE = 0.1; // % attenuation
const GRAVITY_TOLERANCE = 0.0005;

// A valid input set: the first reference case with no temperature correction.
const BASE = { og: '1.050', fg: '1.010', sampleTempC: '', calibrationTempC: '' };
const calc = (overrides = {}) => calculateAbv({ ...BASE, ...overrides });

// k(F) from PROJECT.md, written out here rather than taken from abv.js.
const kOf = (f) => 1.00130346 - 0.000134722124 * f + 0.00000204052596 * f ** 2 - 0.00000000232820948 * f ** 3;
const toF = (c) => c * 1.8 + 32;
/** reading × k(sample) ÷ k(calibration), temperatures in °C. */
const expectedCorrection = (reading, sampleC, calibrationC = 20) => (reading * kOf(toF(sampleC))) / kOf(toF(calibrationC));

const MESSAGES = {
  ogEmpty: 'Enter the starting gravity, like 1.050.',
  fgEmpty: 'Enter the final gravity, like 1.010.',
  readingEmpty: 'Enter the gravity reading, like 1.050.',
  ogNotNumber: 'Starting gravity must be a number, like 1.050.',
  fgNotNumber: 'Final gravity must be a number, like 1.010.',
  readingNotNumber: 'Gravity reading must be a number, like 1.050.',
  sampleNotNumber: 'Sample temperature must be a number.',
  calibrationNotNumber: 'Calibration temperature must be a number.',
  ogRange: 'Starting gravity must be more than 1.000 and at most 1.200.',
  fgRange: 'Final gravity must be between 0.980 and 1.200.',
  readingRange: 'Gravity reading must be between 0.980 and 1.200.',
  sampleRange: 'Sample temperature must be between 0 and 40 °C.',
  calibrationRange: 'Calibration temperature must be between 0 and 40 °C.',
  aboveOg: "Final gravity can't be higher than the starting gravity.",
  correctedTooLow: 'Starting gravity must be more than 1.000 after the temperature correction.',
};

function assertNear(actual, expected, tolerance, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}expected ${expected} ± ${tolerance}, got ${actual}`,
  );
}

function assertInputError(fn, field, code, message) {
  assert.throws(fn, (err) => {
    assert.ok(err instanceof AbvInputError, `expected AbvInputError, got ${err.name}: ${err.message}`);
    assert.ok(err instanceof RangeError, 'expected the error to be a RangeError');
    assert.equal(err.field, field);
    assert.equal(err.code, code);
    assert.equal(err.message, message);
    return true;
  });
}

/** The AbvInputError fn throws, or null when it gives a result. */
function errorFrom(fn) {
  try {
    fn();
    return null;
  } catch (err) {
    if (!(err instanceof AbvInputError)) throw err;
    return err;
  }
}

/** The next number up from x (x more than 0): the smallest step over it. */
function nextUp(x) {
  const n = new Float64Array([x]);
  new BigUint64Array(n.buffer)[0] += 1n;
  return n[0];
}

/** Gravities from `from` to `to` in steps of 0.001, as text like '1.050'. */
function gravitySteps(from, to, step = 1) {
  const out = [];
  for (let points = Math.round(from * 1000); points <= Math.round(to * 1000); points += step) {
    out.push((points / 1000).toFixed(3));
  }
  return out;
}

const EVERY_DEGREE_C = Array.from({ length: 41 }, (_, i) => i);

// ---------------------------------------------------------------------------

describe('reference cases (PROJECT.md)', () => {
  for (const c of REFERENCE_CASES) {
    const label = `OG ${c.og}, FG ${c.fg} read at ${c.sampleTempC} °C (hydrometer ${c.calibrationTempC} °C)`;
    const result = () => calculateAbv({ og: c.og, fg: c.fg, sampleTempC: c.sampleTempC, calibrationTempC: c.calibrationTempC });

    test(`corrected gravity for ${label} is ${c.correctedOg.toFixed(4)} / ${c.correctedFg.toFixed(4)}`, () => {
      assertNear(result().correctedOg, c.correctedOg, GRAVITY_TOLERANCE, 'OG: ');
      assertNear(result().correctedFg, c.correctedFg, GRAVITY_TOLERANCE, 'FG: ');
    });

    test(`ABV for ${label} is ${c.abv.toFixed(2)} %`, () => {
      assertNear(result().abvPercent, c.abv, ABV_TOLERANCE);
    });

    test(`apparent attenuation for ${label} is ${c.attenuation.toFixed(1)} %`, () => {
      assertNear(result().attenuationPercent, c.attenuation, ATTENUATION_TOLERANCE);
    });
  }
});

describe('formulas', () => {
  test('ABV is (OG − FG) × 131.25', () => {
    assert.equal(ABV_FACTOR, 131.25);
    // 0.040 × 131.25 = 5.25; 0.053 × 131.25 = 6.95625; 0.064 × 131.25 = 8.4
    assertNear(abvPercent('1.050', '1.010'), 5.25, 1e-9);
    assertNear(abvPercent('1.065', '1.012'), 6.95625, 1e-9);
    assertNear(abvPercent('1.080', '1.016'), 8.4, 1e-9);
  });

  test('apparent attenuation is (OG − FG) ÷ (OG − 1) × 100', () => {
    // 0.040 ÷ 0.050 = 80 %; 0.053 ÷ 0.065 = 81.538461… %; 0.048 ÷ 0.060 = 80 %
    assertNear(attenuationPercent('1.050', '1.010'), 80, 1e-9);
    assertNear(attenuationPercent('1.065', '1.012'), 81.53846153846, 1e-9);
    assertNear(attenuationPercent('1.060', '1.012'), 80, 1e-9);
  });

  test('results are not rounded', () => {
    const result = calc({ og: '1.065', fg: '1.012' });
    assertNear(result.abvPercent, 6.95625, 1e-9); // the page shows 6.96
    assertNear(result.attenuationPercent, 81.53846153846, 1e-9); // the page shows 81.5
  });

  test('calculateAbv works out ABV and attenuation from the corrected readings', () => {
    const r = calc({ sampleTempC: '30' });
    assertNear(r.abvPercent, (r.correctedOg - r.correctedFg) * 131.25, 1e-12);
    assertNear(r.attenuationPercent, ((r.correctedOg - r.correctedFg) / (r.correctedOg - 1)) * 100, 1e-9);
    assert.ok(r.abvPercent > abvPercent('1.050', '1.010'), 'the warm sample gives a higher ABV than the raw readings');
  });

  test('a final gravity below 1.000 gives an apparent attenuation above 100 %', () => {
    // 0.055 ÷ 0.050 = 110 %
    assertNear(calc({ fg: '0.995' }).attenuationPercent, 110, 1e-9);
  });

  test('abvPercent and attenuationPercent on their own make no temperature correction', () => {
    const corrected = calc({ sampleTempC: '30' });
    assert.equal(abvPercent('1.050', '1.010'), calc().abvPercent);
    assert.equal(attenuationPercent('1.050', '1.010'), calc().attenuationPercent);
    assert.notEqual(abvPercent('1.050', '1.010'), corrected.abvPercent);
  });
});

describe('temperature correction', () => {
  test('correctGravity is reading × k(sample) ÷ k(calibration) at every 1 °C from 0 to 40 °C, for calibrations at 0, 15.6, 20 and 40 °C', () => {
    const wrong = [];
    for (const reading of [0.98, 1.0, 1.05, 1.2]) {
      for (const sampleC of EVERY_DEGREE_C) {
        for (const calibrationC of [0, 15.6, 20, 40]) {
          const got = correctGravity(reading, sampleC, calibrationC);
          const want = expectedCorrection(reading, sampleC, calibrationC);
          if (Math.abs(got - want) > 1e-12) wrong.push(`${reading} at ${sampleC} °C (cal. ${calibrationC} °C): ${got}, want ${want}`);
        }
      }
    }
    assert.deepEqual(wrong, []);
  });

  test('calculateAbv corrects both readings with the same formula as correctGravity', () => {
    for (const sampleTempC of ['0', '15.6', '30', '40']) {
      const r = calc({ sampleTempC, calibrationTempC: '25' });
      assert.equal(r.correctedOg, correctGravity('1.050', sampleTempC, '25'), `OG at ${sampleTempC} °C`);
      assert.equal(r.correctedFg, correctGravity('1.010', sampleTempC, '25'), `FG at ${sampleTempC} °C`);
    }
  });

  test('a sample warmer than the calibration temperature raises the reading, a colder one lowers it', () => {
    assert.ok(correctGravity('1.050', '30') > 1.05);
    assert.ok(correctGravity('1.050', '40') > correctGravity('1.050', '30'));
    assert.ok(correctGravity('1.050', '10') < 1.05);
  });

  test('no sample temperature means no correction: the readings come back exactly as typed', () => {
    for (const sampleTempC of ['', '   ', '\t\n', null, undefined]) {
      const r = calc({ sampleTempC });
      assert.equal(r.correctedOg, 1.05, JSON.stringify(sampleTempC));
      assert.equal(r.correctedFg, 1.01, JSON.stringify(sampleTempC));
      assert.equal(r.corrected, false, JSON.stringify(sampleTempC));
    }
    const { sampleTempC, ...noSample } = BASE;
    assert.equal(calculateAbv(noSample).correctedOg, 1.05);
    assert.equal(calculateAbv(noSample).corrected, false);
  });

  test('a sample read at the calibration temperature leaves the readings exactly as typed', () => {
    for (const t of ['0', '15.6', '20', '40']) {
      const r = calc({ sampleTempC: t, calibrationTempC: t });
      assert.equal(r.correctedOg, 1.05, `${t} °C`);
      assert.equal(r.correctedFg, 1.01, `${t} °C`);
    }
    assert.equal(calc({ sampleTempC: '20' }).correctedOg, 1.05, 'at the default 20 °C');
  });

  test('corrected is true whenever a sample temperature is given, even at the calibration temperature', () => {
    assert.equal(calc({ sampleTempC: '30' }).corrected, true);
    assert.equal(calc({ sampleTempC: '20' }).corrected, true);
    assert.equal(calc({ sampleTempC: '0' }).corrected, true);
  });

  test('the calibration temperature is 20 °C when it is left out or blank', () => {
    assert.equal(DEFAULT_CALIBRATION_C, 20);
    const at20 = calc({ sampleTempC: '30', calibrationTempC: '20' });
    for (const calibrationTempC of ['', '  ', null, undefined]) {
      assert.deepEqual(calc({ sampleTempC: '30', calibrationTempC }), at20, JSON.stringify(calibrationTempC));
    }
    const { calibrationTempC, ...noCalibration } = { ...BASE, sampleTempC: '30' };
    assert.deepEqual(calculateAbv(noCalibration), at20);
    assert.equal(correctGravity('1.050', '30'), at20.correctedOg);
  });

  test('another calibration temperature changes the correction', () => {
    // A hydrometer calibrated at 15.6 °C (60 °F), the sample at 20 °C.
    const r = calc({ sampleTempC: '20', calibrationTempC: '15.6' });
    assertNear(r.correctedOg, expectedCorrection(1.05, 20, 15.6), 1e-12);
    assert.ok(r.correctedOg > 1.05);
  });

  test('correctGravity with no sample temperature gives the reading as it is', () => {
    assert.equal(correctGravity('1.050'), 1.05);
    assert.equal(correctGravity('0.995', ''), 0.995);
    assert.equal(correctGravity(1.2, null, '40'), 1.2);
  });

  test('"-0" is read as 0 °C', () => {
    assert.equal(correctGravity('1.050', '-0'), correctGravity('1.050', '0'));
    assert.equal(correctGravity('1.050', '30', '-0'), correctGravity('1.050', '30', '0'));
  });
});

describe('equal readings', () => {
  test('equal readings give 0 % ABV and 0 % attenuation, not an error', () => {
    const r = calc({ og: '1.050', fg: '1.050' });
    assert.ok(Object.is(r.abvPercent, 0), `ABV ${r.abvPercent}`);
    assert.ok(Object.is(r.attenuationPercent, 0), `attenuation ${r.attenuationPercent}`);
  });

  test('equal readings give 0 % after a temperature correction too', () => {
    const r = calc({ og: '1.050', fg: '1.050', sampleTempC: '30' });
    assert.ok(Object.is(r.abvPercent, 0));
    assert.ok(Object.is(r.attenuationPercent, 0));
  });

  test('abvPercent and attenuationPercent on their own give 0 for equal readings', () => {
    assert.ok(Object.is(abvPercent('1.050', '1.050'), 0));
    assert.ok(Object.is(attenuationPercent('1.050', '1.050'), 0));
  });

  test('equal readings give exactly 0, never -0, at every 0.001 from 1.001 to 1.200, read at 0, 20 or 40 °C or not corrected', () => {
    const wrong = [];
    for (const sg of gravitySteps(1.001, 1.2)) {
      for (const sampleTempC of ['', '0', '20', '40']) {
        const err = errorFrom(() => calc({ og: sg, fg: sg, sampleTempC }));
        if (err) {
          // Only a starting gravity this low can be taken to 1.000 or less by a cold sample.
          if (!(err.code === 'corrected-too-low' && Number(sg) < 1.008)) wrong.push(`${sg} at ${sampleTempC} °C: ${err.message}`);
          continue;
        }
        const r = calc({ og: sg, fg: sg, sampleTempC });
        if (!Object.is(r.abvPercent, 0) || !Object.is(r.attenuationPercent, 0)) {
          wrong.push(`${sg} at ${sampleTempC} °C: ${r.abvPercent} %, ${r.attenuationPercent} %`);
        }
      }
    }
    assert.deepEqual(wrong, []);
  });
});

describe('the calculateAbv result', () => {
  test('holds the corrected readings, ABV, attenuation and whether it corrected', () => {
    assert.deepEqual(Object.keys(calc()).sort(), [
      'abvPercent',
      'attenuationPercent',
      'corrected',
      'correctedFg',
      'correctedOg',
    ]);
  });

  test('numbers give the same result as text from form fields', () => {
    assert.deepEqual(
      calculateAbv({ og: 1.05, fg: 1.01, sampleTempC: 30, calibrationTempC: 20 }),
      calculateAbv({ og: '1.050', fg: '1.010', sampleTempC: '30', calibrationTempC: '20' }),
    );
  });

  test('calculateAbv without an inputs object throws a TypeError', () => {
    assert.throws(() => calculateAbv(), TypeError);
    assert.throws(() => calculateAbv(null), TypeError);
    assert.throws(() => calculateAbv('1.050'), TypeError);
  });
});

describe('gravity limits', () => {
  test('a starting gravity just over 1.000 and one of 1.200 are allowed', () => {
    assert.equal(calc({ og: '1.001', fg: '1.000' }).correctedOg, 1.001);
    assert.equal(calc({ og: '1.200' }).correctedOg, 1.2);
    assert.equal(calc({ og: nextUp(1), fg: 1 }).correctedOg, nextUp(1));
  });

  test('a starting gravity of 1.000 or less is out of range', () => {
    for (const og of ['1.000', '1', '0.999', '0.980', '0', '-1.050', '-0', 1]) {
      assertInputError(() => calc({ og, fg: '0.980' }), 'og', 'out-of-range', MESSAGES.ogRange);
    }
  });

  test('a starting gravity over 1.200 is out of range', () => {
    for (const og of ['1.201', '1.2001', nextUp(1.2), '1.5', '5', '50', '979.9', '1200.1', '10500']) {
      assertInputError(() => calc({ og }), 'og', 'out-of-range', MESSAGES.ogRange);
    }
  });

  test('a final gravity of 0.980 and one of 1.200 are allowed', () => {
    assert.equal(calc({ fg: '0.980' }).correctedFg, 0.98);
    assert.equal(calc({ og: '1.200', fg: '1.200' }).correctedFg, 1.2);
  });

  test('a final gravity below 0.980 is out of range', () => {
    for (const fg of ['0.979', '0.9799', '0.5', '0', '-1.010']) {
      assertInputError(() => calc({ fg }), 'fg', 'out-of-range', MESSAGES.fgRange);
    }
  });

  test('a final gravity over 1.200 is out of range, not "higher than the starting gravity"', () => {
    for (const fg of ['1.201', nextUp(1.2), '5', '1200.1']) {
      assertInputError(() => calc({ og: '1.200', fg }), 'fg', 'out-of-range', MESSAGES.fgRange);
    }
  });

  test('range errors carry their limits as the message writes them', () => {
    assert.deepEqual({ ...errorFrom(() => calc({ og: '1.3' })).values }, { min: '1.000', max: '1.200' });
    assert.deepEqual({ ...errorFrom(() => calc({ fg: '0.9' })).values }, { min: '0.980', max: '1.200' });
    assert.deepEqual({ ...errorFrom(() => calc({ sampleTempC: '41' })).values }, { min: '0', max: '40' });
    assert.deepEqual({ ...errorFrom(() => calc({ calibrationTempC: '41' })).values }, { min: '0', max: '40' });
  });

  test('correctGravity on its own takes any reading from 0.980 to 1.200', () => {
    assert.equal(correctGravity('0.980'), 0.98);
    assert.equal(correctGravity('1.200'), 1.2);
    for (const reading of ['0.979', '1.201', '0', '-1']) {
      assertInputError(() => correctGravity(reading), 'reading', 'out-of-range', MESSAGES.readingRange);
    }
  });
});

describe('gravity typed in points', () => {
  test('a starting gravity of 1050 gets "Write gravity as 1.050, not 1050."', () => {
    assertInputError(() => calc({ og: '1050' }), 'og', 'points', 'Write gravity as 1.050, not 1050.');
  });

  test('a final gravity of 1010 gets "Write gravity as 1.010, not 1010."', () => {
    assertInputError(() => calc({ fg: '1010' }), 'fg', 'points', 'Write gravity as 1.010, not 1010.');
  });

  test('figures from 980 to 1200 are points; just outside them they are out of range', () => {
    assertInputError(() => calc({ og: '980' }), 'og', 'points', 'Write gravity as 0.980, not 980.');
    assertInputError(() => calc({ og: '1200' }), 'og', 'points', 'Write gravity as 1.200, not 1200.');
    assertInputError(() => calc({ fg: 980 }), 'fg', 'points', 'Write gravity as 0.980, not 980.');
    assertInputError(() => calc({ fg: 1200 }), 'fg', 'points', 'Write gravity as 1.200, not 1200.');
    assertInputError(() => calc({ og: '979.99' }), 'og', 'out-of-range', MESSAGES.ogRange);
    assertInputError(() => calc({ og: '1200.01' }), 'og', 'out-of-range', MESSAGES.ogRange);
    assertInputError(() => calc({ fg: '979.99' }), 'fg', 'out-of-range', MESSAGES.fgRange);
    assertInputError(() => calc({ fg: '1200.01' }), 'fg', 'out-of-range', MESSAGES.fgRange);
  });

  test('every whole figure from 980 to 1200 gets its own gravity with three decimals', () => {
    const wrong = [];
    for (let points = 980; points <= 1200; points += 1) {
      const gravity = `${Math.floor(points / 1000)}.${String(points % 1000).padStart(3, '0')}`;
      const want = `Write gravity as ${gravity}, not ${points}.`;
      const err = errorFrom(() => calc({ og: String(points) }));
      if (err?.code !== 'points' || err.message !== want) wrong.push(`${points}: ${err?.message}`);
    }
    assert.deepEqual(wrong, []);
  });

  test('a points figure with decimals is rounded to the nearest point', () => {
    assertInputError(() => calc({ og: '1012.5' }), 'og', 'points', 'Write gravity as 1.013, not 1012.5.');
    assertInputError(() => calc({ og: '1049.6' }), 'og', 'points', 'Write gravity as 1.050, not 1049.6.');
    assertInputError(() => calc({ fg: '1010.4' }), 'fg', 'points', 'Write gravity as 1.010, not 1010.4.');
  });

  test('the message gives the figure as a number, not as typed', () => {
    assertInputError(() => calc({ og: ' +1050.00 ' }), 'og', 'points', 'Write gravity as 1.050, not 1050.');
    const longText = `1050.${'0'.repeat(100_000)}`;
    assertInputError(() => calc({ og: longText }), 'og', 'points', 'Write gravity as 1.050, not 1050.');
  });

  test('the points error carries both figures as the message writes them', () => {
    assert.deepEqual({ ...errorFrom(() => calc({ og: '1050' })).values }, { gravity: '1.050', points: '1050' });
    assert.deepEqual({ ...errorFrom(() => calc({ fg: '1012.5' })).values }, { gravity: '1.013', points: '1012.5' });
  });

  test('abvPercent, attenuationPercent and correctGravity on their own also catch points', () => {
    assertInputError(() => abvPercent('1050', '1.010'), 'og', 'points', 'Write gravity as 1.050, not 1050.');
    assertInputError(() => attenuationPercent('1.050', '1010'), 'fg', 'points', 'Write gravity as 1.010, not 1010.');
    assertInputError(() => correctGravity('1050', '30'), 'reading', 'points', 'Write gravity as 1.050, not 1050.');
  });
});

describe('final gravity above the starting gravity', () => {
  test('a final gravity above the starting gravity is an error on the final gravity', () => {
    assertInputError(() => calc({ og: '1.050', fg: '1.051' }), 'fg', 'above-og', MESSAGES.aboveOg);
  });

  test('a final gravity above the starting gravity is still an error with a temperature correction', () => {
    for (const sampleTempC of ['0', '15.6', '30', '40']) {
      assertInputError(() => calc({ og: '1.050', fg: '1.060', sampleTempC }), 'fg', 'above-og', MESSAGES.aboveOg);
    }
  });

  test('abvPercent and attenuationPercent on their own reject a final gravity above the starting gravity', () => {
    assertInputError(() => abvPercent('1.050', '1.051'), 'fg', 'above-og', MESSAGES.aboveOg);
    assertInputError(() => attenuationPercent('1.050', '1.051'), 'fg', 'above-og', MESSAGES.aboveOg);
  });

  test('at every 0.001 from 1.001 to 1.199, a final gravity 0.001 above is an error and an equal one is not, corrected or not', () => {
    const wrong = [];
    for (const og of gravitySteps(1.008, 1.199)) {
      const above = (Number(og) + 0.001).toFixed(3);
      for (const sampleTempC of ['', '0', '30', '40']) {
        const higher = errorFrom(() => calc({ og, fg: above, sampleTempC }));
        if (higher?.code !== 'above-og') wrong.push(`OG ${og}, FG ${above} at ${sampleTempC} °C: ${higher?.code ?? 'no error'}`);
        const equal = errorFrom(() => calc({ og, fg: og, sampleTempC }));
        if (equal) wrong.push(`OG = FG = ${og} at ${sampleTempC} °C: ${equal.code}`);
      }
    }
    for (const og of gravitySteps(1.001, 1.007)) {
      const above = (Number(og) + 0.001).toFixed(3);
      const higher = errorFrom(() => calc({ og, fg: above }));
      if (higher?.code !== 'above-og') wrong.push(`OG ${og}, FG ${above}: ${higher?.code ?? 'no error'}`);
    }
    assert.deepEqual(wrong, []);
  });

  test('the correction never puts a final gravity above the starting gravity (every 0.005, every 1 °C)', () => {
    const wrong = [];
    for (const og of gravitySteps(1.01, 1.2, 5)) {
      for (const fg of gravitySteps(0.98, Number(og), 5)) {
        for (const sampleC of EVERY_DEGREE_C) {
          const r = calc({ og, fg, sampleTempC: String(sampleC), calibrationTempC: '40' });
          if (r.correctedFg > r.correctedOg) wrong.push(`OG ${og}, FG ${fg} at ${sampleC} °C`);
        }
      }
    }
    assert.deepEqual(wrong, []);
  });
});

describe('starting gravity at or below 1.000 after the correction', () => {
  test('a starting gravity the correction takes to 1.000 or less is an error on the starting gravity', () => {
    // 1.005 × k(32 °F) ÷ k(104 °F) = 0.9973
    assertInputError(
      () => calc({ og: '1.005', fg: '1.000', sampleTempC: '0', calibrationTempC: '40' }),
      'og',
      'corrected-too-low',
      MESSAGES.correctedTooLow,
    );
  });

  test('the same readings are fine without the correction', () => {
    assert.equal(calc({ og: '1.005', fg: '1.000', calibrationTempC: '40' }).correctedOg, 1.005);
  });

  test('the error carries the limit as the message writes it', () => {
    const err = errorFrom(() => calc({ og: '1.005', fg: '1.000', sampleTempC: '0', calibrationTempC: '40' }));
    assert.deepEqual({ ...err.values }, { min: '1.000' });
  });

  test('a starting gravity of 1.008 or more is never taken to 1.000 or less (every 0.001, every 1 °C, calibrations 0, 20 and 40 °C)', () => {
    const wrong = [];
    for (const og of gravitySteps(1.008, 1.2)) {
      for (const sampleC of EVERY_DEGREE_C) {
        for (const calibrationC of [0, 20, 40]) {
          const err = errorFrom(() => calc({ og, fg: '0.980', sampleTempC: String(sampleC), calibrationTempC: String(calibrationC) }));
          if (err) wrong.push(`${og} at ${sampleC} °C (cal. ${calibrationC} °C): ${err.code}`);
        }
      }
    }
    assert.deepEqual(wrong, []);
  });
});

describe('temperature limits', () => {
  test('sample and calibration temperatures of 0 and 40 °C are allowed', () => {
    for (const t of ['0', '40', 0, 40]) {
      assert.doesNotThrow(() => calc({ sampleTempC: t }), `sample ${t}`);
      assert.doesNotThrow(() => calc({ sampleTempC: '20', calibrationTempC: t }), `calibration ${t}`);
    }
  });

  test('a sample temperature below 0 or above 40 °C is out of range', () => {
    for (const sampleTempC of ['-0.1', '40.1', '-5', '86', -1, 41]) {
      assertInputError(() => calc({ sampleTempC }), 'sampleTempC', 'out-of-range', MESSAGES.sampleRange);
    }
  });

  test('a calibration temperature below 0 or above 40 °C is out of range', () => {
    // 60 and 68 are the °F figures printed on many hydrometers.
    for (const calibrationTempC of ['-0.1', '40.1', '60', '68', -1, 41]) {
      assertInputError(() => calc({ sampleTempC: '20', calibrationTempC }), 'calibrationTempC', 'out-of-range', MESSAGES.calibrationRange);
    }
  });

  test('the calibration temperature is checked even with no sample temperature', () => {
    assertInputError(() => calc({ sampleTempC: '', calibrationTempC: '68' }), 'calibrationTempC', 'out-of-range', MESSAGES.calibrationRange);
    assertInputError(() => calc({ sampleTempC: '', calibrationTempC: 'abc' }), 'calibrationTempC', 'not-number', MESSAGES.calibrationNotNumber);
  });

  test('a sample or calibration temperature that is not a number gets "must be a number"', () => {
    for (const t of ['abc', '30C', '30 °C', '20,5']) {
      assertInputError(() => calc({ sampleTempC: t }), 'sampleTempC', 'not-number', MESSAGES.sampleNotNumber);
      assertInputError(() => calc({ calibrationTempC: t }), 'calibrationTempC', 'not-number', MESSAGES.calibrationNotNumber);
    }
  });

  test('correctGravity on its own checks both temperatures', () => {
    assertInputError(() => correctGravity('1.050', '41'), 'sampleTempC', 'out-of-range', MESSAGES.sampleRange);
    assertInputError(() => correctGravity('1.050', '20', '41'), 'calibrationTempC', 'out-of-range', MESSAGES.calibrationRange);
  });
});

describe('empty readings', () => {
  const BLANKS = ['', '   ', '\t\n', null, undefined];

  test('an empty starting gravity asks for it', () => {
    for (const og of BLANKS) assertInputError(() => calc({ og }), 'og', 'empty', MESSAGES.ogEmpty);
    const { og, ...noOg } = BASE;
    assertInputError(() => calculateAbv(noOg), 'og', 'empty', MESSAGES.ogEmpty);
  });

  test('an empty final gravity asks for it', () => {
    for (const fg of BLANKS) assertInputError(() => calc({ fg }), 'fg', 'empty', MESSAGES.fgEmpty);
    const { fg, ...noFg } = BASE;
    assertInputError(() => calculateAbv(noFg), 'fg', 'empty', MESSAGES.fgEmpty);
  });

  test('correctGravity on its own asks for an empty reading', () => {
    for (const reading of BLANKS) assertInputError(() => correctGravity(reading, '30'), 'reading', 'empty', MESSAGES.readingEmpty);
  });
});

describe('which error comes first', () => {
  const ALL_BAD = { og: 'x', fg: 'x', sampleTempC: 'x', calibrationTempC: 'x' };

  test('the starting gravity is checked first', () => {
    assert.equal(errorFrom(() => calculateAbv(ALL_BAD)).field, 'og');
  });

  test('then the final gravity, then the sample temperature, then the calibration temperature', () => {
    assert.equal(errorFrom(() => calculateAbv({ ...ALL_BAD, og: '1.050' })).field, 'fg');
    assert.equal(errorFrom(() => calculateAbv({ ...ALL_BAD, og: '1.050', fg: '1.010' })).field, 'sampleTempC');
    assert.equal(errorFrom(() => calculateAbv({ ...ALL_BAD, og: '1.050', fg: '1.010', sampleTempC: '20' })).field, 'calibrationTempC');
  });

  test('a final gravity above the starting gravity comes before a bad temperature', () => {
    const err = errorFrom(() => calc({ fg: '1.060', sampleTempC: 'x', calibrationTempC: 'x' }));
    assert.equal(err.code, 'above-og');
  });

  test('a starting gravity taken to 1.000 or less comes after both temperatures are checked', () => {
    const err = errorFrom(() => calc({ og: '1.005', fg: '1.000', sampleTempC: '0', calibrationTempC: '41' }));
    assert.equal(err.field, 'calibrationTempC');
  });

  test('swapping each bad field for the stand-in in the JSDoc and trying again always ends in a result, with one error per field', () => {
    // How the page can mark every bad field at once, as calculator.js does for calculatePriming.
    const STAND_INS = { og: OG_RANGE.max, fg: 1, sampleTempC: '', calibrationTempC: DEFAULT_CALIBRATION_C };
    const VALUES = {
      og: ['', 'x', '1050', '1.000', '1.3', '1.005', '1.050', '1.200'],
      fg: ['', 'x', '1010', '0.97', '1.3', '1.060', '1.010', '1.000', '0.980'],
      sampleTempC: ['', 'x', '-1', '41', '0', '30', '40'],
      calibrationTempC: ['', 'x', '41', '0', '20', '40'],
    };
    const wrong = [];
    for (const og of VALUES.og) {
      for (const fg of VALUES.fg) {
        for (const sampleTempC of VALUES.sampleTempC) {
          for (const calibrationTempC of VALUES.calibrationTempC) {
            const trial = { og, fg, sampleTempC, calibrationTempC };
            const marked = new Set();
            let result = null;
            for (let i = 0; i <= 4 && result === null; i += 1) {
              const err = errorFrom(() => calculateAbv(trial));
              if (!err) {
                result = calculateAbv(trial);
              } else if (marked.has(err.field)) {
                break;
              } else {
                marked.add(err.field);
                trial[err.field] = STAND_INS[err.field];
              }
            }
            if (result === null) wrong.push(JSON.stringify({ og, fg, sampleTempC, calibrationTempC }));
          }
        }
      }
    }
    assert.deepEqual(wrong.slice(0, 10), []);
  });
});

// ---------------------------------------------------------------------------
// Strict number parsing: the same rules as priming.js, but no exponents.
// ---------------------------------------------------------------------------

const FIELDS = [
  { field: 'og', notANumber: MESSAGES.ogNotNumber },
  { field: 'fg', notANumber: MESSAGES.fgNotNumber },
  { field: 'sampleTempC', notANumber: MESSAGES.sampleNotNumber },
  { field: 'calibrationTempC', notANumber: MESSAGES.calibrationNotNumber },
];

// Other fields good, so only the field under test can go wrong. The final
// gravity is 1.000, so every final gravity in range is at or below the
// starting gravity and only the field under test can fail.
const GOOD = { og: '1.200', fg: '1.000', sampleTempC: '20', calibrationTempC: '20' };
const calcWith = (field, value) => calculateAbv({ ...GOOD, [field]: value });

function assertNotANumber(field, notANumber, texts) {
  for (const text of texts) {
    assertInputError(() => calcWith(field, text), field, 'not-number', notANumber);
  }
}

describe('plain decimal text only', () => {
  // Where Number() would read a valid value, so only the text check stops it.
  const LOOKS_VALID = {
    og: { hex: ['0x1', '0X1'], binary: ['0b1', '0B1'], octal: ['0o1', '0O1'], exponent: ['1.05e0', '1.05E0', '105e-2', '1050e-3', '0.105e1'] },
    fg: { hex: ['0x1', '0X1'], binary: ['0b1', '0B1'], octal: ['0o1', '0O1'], exponent: ['1e0', '1.01e0', '101e-2', '1010E-3'] },
    sampleTempC: { hex: ['0x14', '0X14'], binary: ['0b10100', '0B10100'], octal: ['0o24', '0O24'], exponent: ['2e1', '2E1', '200e-1', '2.0e+1'] },
    calibrationTempC: { hex: ['0x14', '0X14'], binary: ['0b10100', '0B10100'], octal: ['0o24', '0O24'], exponent: ['2e1', '2E1', '200e-1', '2.0e+1'] },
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
      assertNotANumber(field, notANumber, [' 0x1 ', '-0x1', '+0b1', '\t0o1\n', ' -0X14 ']);
    }
  });

  test('a number with an exponent is not a number in any field', () => {
    for (const { field, notANumber } of FIELDS) assertNotANumber(field, notANumber, LOOKS_VALID[field].exponent);
  });

  test('thousands commas and decimal commas are not a number in any field', () => {
    for (const { field, notANumber } of FIELDS) assertNotANumber(field, notANumber, ['1,050', '1,010', '1,05', '20,5', '1,000.5']);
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

  test('letters, units, underscores, doubled signs and non-ASCII digits are not a number in any field', () => {
    // ๒๐ is 20 in Thai digits, ٢٠ in Arabic-Indic, ２０ full width.
    for (const { field, notANumber } of FIELDS) {
      assertNotANumber(field, notANumber, ['1.050 SG', '1.050abc', '20 °C', '1_050', '--20', '+-20', '๒๐', '٢٠', '２０']);
    }
  });

  test('a value that is neither a number nor text is not a number in any field', () => {
    for (const { field, notANumber } of FIELDS) assertNotANumber(field, notANumber, [true, false, {}, [], [1.05]]);
  });

  test('plain decimal text with spaces, a sign, a leading or trailing point or leading zeros is read as its value', () => {
    const SAME = {
      og: [['1.200', [' 1.200 ', '+1.200', '1.2', '01.200', '1.2000', '\t1.2\n']]],
      fg: [['0.990', ['.990', '+.99', '0.99', '00.990', ' .99 ']], ['1', ['1.', '+1', '1.000', ' 1 ']]],
      sampleTempC: [['20', [' 20 ', '+20', '20.', '020', '20.0']], ['0.5', ['.5', '+.5', '0.50']]],
      calibrationTempC: [['20', [' 20 ', '+20', '20.', '020', '20.0']], ['0.5', ['.5', '+.5', '0.50']]],
    };
    for (const { field } of FIELDS) {
      for (const [plain, texts] of SAME[field]) {
        const expected = calcWith(field, plain);
        for (const text of texts) assert.deepEqual(calcWith(field, text), expected, `${field}: ${JSON.stringify(text)}`);
      }
    }
  });

  test('every short text over "01.e+-x ," is "not a number" exactly when it is not plain decimal text (final gravity and sample temperature)', () => {
    // Written here, not taken from abv.js: an optional sign, digits with an
    // optional point, at least one digit, and nothing else.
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
    for (const field of ['fg', 'sampleTempC']) {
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
  ];

  for (const { name, make } of SHAPES) {
    test(`${name} is rejected in under 100 ms at 1,000,000 characters, in a gravity and a temperature field`, () => {
      for (const { field, notANumber } of [FIELDS[0], FIELDS[2]]) {
        assertQuick((size) => assertInputError(() => calcWith(field, make(size)), field, 'not-number', notANumber));
      }
    });
  }

  test('a long plain decimal ("1.2000…0") is read as its value in under 100 ms at 1,000,000 characters', () => {
    const expected = calcWith('og', '1.2');
    assertQuick((size) => assert.deepEqual(calcWith('og', `1.2${'0'.repeat(size)}`), expected));
  });

  test('long blank text is still blank in under 100 ms at 1,000,000 characters', () => {
    assertQuick((size) => assertInputError(() => calcWith('og', ' '.repeat(size)), 'og', 'empty', MESSAGES.ogEmpty));
    assertQuick((size) => assert.equal(calcWith('sampleTempC', ' '.repeat(size)).corrected, false));
  });
});

// ---------------------------------------------------------------------------

/** True when n is finite and toFixed() writes it in plain digits (it uses exponents from 1e21). */
const isPlainFigure = (n) => Number.isFinite(n) && Math.abs(n) < 1e21 && !/e/i.test(n.toFixed(4));

describe('no figure is Infinity, NaN or in exponent form within the limits', () => {
  test('every figure is finite, not negative and in plain digits (OG every 0.001, FG every 0.01, samples at 0 to 40 °C or none, calibrations 0, 20 and 40 °C)', () => {
    const wrong = [];
    for (const og of gravitySteps(1.001, 1.2)) {
      for (const fg of [...gravitySteps(0.98, Number(og), 10), og]) {
        for (const sampleTempC of ['', '0', '10', '20', '30', '40']) {
          for (const calibrationTempC of ['0', '20', '40']) {
            const inputs = { og, fg, sampleTempC, calibrationTempC };
            const err = errorFrom(() => calculateAbv(inputs));
            if (err) {
              if (!(err.code === 'corrected-too-low' && Number(og) < 1.008)) wrong.push(`${JSON.stringify(inputs)}: ${err.message}`);
              continue;
            }
            const r = calculateAbv(inputs);
            const figures = [r.correctedOg, r.correctedFg, r.abvPercent, r.attenuationPercent];
            const ok = figures.every(isPlainFigure) && r.abvPercent >= 0 && r.attenuationPercent >= 0 && r.correctedOg > 1;
            if (!ok) wrong.push(`${JSON.stringify(inputs)}: ${figures.join(', ')}`);
          }
        }
      }
    }
    assert.deepEqual(wrong.slice(0, 10), []);
  });

  test('a starting gravity the smallest step over 1.000 still gives finite figures in plain digits', () => {
    // OG − 1 is about 2.2e-16 here, so the attenuation is huge but finite.
    const wrong = [];
    for (const og of [nextUp(1), 1.0000001, 1.0001]) {
      for (const fg of [0.98, 1, og]) {
        for (const sampleTempC of ['', '20', '30', '40']) {
          const r = calculateAbv({ og, fg, sampleTempC });
          const figures = [r.correctedOg, r.correctedFg, r.abvPercent, r.attenuationPercent];
          if (!figures.every(isPlainFigure)) wrong.push(`OG ${og}, FG ${fg} at ${sampleTempC} °C: ${figures.join(', ')}`);
        }
      }
    }
    assert.deepEqual(wrong, []);
  });

  test('a starting gravity the smallest step over 1.000, read cold, gets the "after the temperature correction" error, not Infinity', () => {
    assertInputError(() => calculateAbv({ og: nextUp(1), fg: 1, sampleTempC: 10 }), 'og', 'corrected-too-low', MESSAGES.correctedTooLow);
  });
});

describe('exported data', () => {
  test('the limits are OG over 1.000 to 1.200, FG 0.980 to 1.200, points 980 to 1200 and temperatures 0 to 40 °C', () => {
    assert.deepEqual({ ...OG_RANGE }, { min: 1, max: 1.2 });
    assert.deepEqual({ ...FG_RANGE }, { min: 0.98, max: 1.2 });
    assert.deepEqual({ ...GRAVITY_POINTS_RANGE }, { min: 980, max: 1200 });
    assert.deepEqual({ ...TEMP_RANGE_C }, { min: 0, max: 40 });
  });

  test('the default calibration temperature sits inside the temperature range', () => {
    assert.ok(DEFAULT_CALIBRATION_C >= TEMP_RANGE_C.min && DEFAULT_CALIBRATION_C <= TEMP_RANGE_C.max);
  });

  test('ERROR_CODES lists every code the module throws, and only those', () => {
    const thrown = new Set([
      errorFrom(() => calc({ og: '' })).code,
      errorFrom(() => calc({ og: 'x' })).code,
      errorFrom(() => calc({ og: '1050' })).code,
      errorFrom(() => calc({ og: '1.3' })).code,
      errorFrom(() => calc({ fg: '1.060' })).code,
      errorFrom(() => calc({ og: '1.005', fg: '1', sampleTempC: '0', calibrationTempC: '40' })).code,
    ]);
    assert.deepEqual([...ERROR_CODES].sort(), [...thrown].sort());
  });

  test('AbvInputError is a RangeError with a name, field, code and values', () => {
    const err = new AbvInputError('Message.', 'og', 'points', { gravity: '1.050', points: '1050' });
    assert.ok(err instanceof RangeError);
    assert.equal(err.name, 'AbvInputError');
    assert.equal(err.message, 'Message.');
    assert.equal(err.field, 'og');
    assert.equal(err.code, 'points');
    assert.deepEqual({ ...err.values }, { gravity: '1.050', points: '1050' });
    assert.deepEqual({ ...new AbvInputError('Message.', 'og', 'empty').values }, {});
  });

  test('exported data and error values cannot be changed by accident', () => {
    for (const data of [OG_RANGE, FG_RANGE, GRAVITY_POINTS_RANGE, TEMP_RANGE_C, ERROR_CODES]) {
      assert.ok(Object.isFrozen(data));
    }
    assert.ok(Object.isFrozen(errorFrom(() => calc({ og: '1050' })).values));
  });
});

describe('module purity', () => {
  // Source with comments removed, so the doc comments don't trigger matches.
  const source = readFileSync(new URL('../docs/js/abv.js', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

  test('abv.js imports nothing', () => {
    assert.doesNotMatch(source, /\bimport\b|\brequire\s*\(/);
  });

  test('abv.js uses no DOM, browser storage or Node globals', () => {
    assert.doesNotMatch(
      source,
      /\b(window|document|navigator|localStorage|sessionStorage|process|Buffer|globalThis|fetch|console)\b/,
    );
  });

  test('calculateAbv does not change the inputs object', () => {
    const inputs = { og: '1.050', fg: '1.010', sampleTempC: '30', calibrationTempC: '20' };
    const copy = { ...inputs };
    calculateAbv(inputs);
    assert.deepEqual(inputs, copy);
  });
});
