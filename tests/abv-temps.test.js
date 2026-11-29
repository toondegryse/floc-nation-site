// Tests for T28's change to the ABV maths (docs/js/abv.js): each reading can
// have its own sample temperature (ogTempC, fgTempC), because the starting
// gravity is read on brew day and the final gravity weeks later. The older
// sampleTempC (one temperature for both readings) keeps working exactly as
// before; tests/abv.test.js and tests/abv-tester.test.js cover it unchanged.
//
// Expected figures are worked out here from PROJECT.md's formulas, not taken
// from abv.js. Node's built-in runner only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  AbvInputError,
  DEFAULT_CALIBRATION_C,
  ERROR_CODES,
  FG_RANGE,
  OG_RANGE,
  calculateAbv,
  correctGravity,
} from '../docs/js/abv.js';

// ---------------------------------------------------------------------------
// The formulas, written out from PROJECT.md ("ABV reference")
// ---------------------------------------------------------------------------

const k = (f) => 1.00130346 - 0.000134722124 * f + 0.00000204052596 * f ** 2 - 0.00000000232820948 * f ** 3;
const toF = (c) => c * 1.8 + 32;
/** reading × k(sample) ÷ k(calibration), °C; a blank sample means the reading as it is. */
const corrected = (reading, sampleC, calibrationC = 20) =>
  sampleC === '' || sampleC === null || sampleC === undefined ? reading : (reading * k(toF(sampleC))) / k(toF(calibrationC));
const abvOf = (og, fg) => (og - fg) * 131.25;
const attenuationOf = (og, fg) => ((og - fg) / (og - 1)) * 100;

const TOL = { gravity: 0.0005, abv: 0.05, att: 0.1 };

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
    return err;
  }
}

function expectError(fn, field, code, message, values) {
  const err = caught(fn);
  assert.ok(err, `expected an error on ${field}`);
  assert.equal(err.field, field);
  assert.equal(err.code, code);
  if (message !== undefined) assert.equal(err.message, message);
  if (values !== undefined) assert.deepEqual({ ...err.values }, values);
}

// ---------------------------------------------------------------------------

describe('PROJECT.md reference case 6: OG read at 30 °C, FG at 20 °C, hydrometer 20 °C (T28)', () => {
  const inputs = { og: '1.050', fg: '1.010', ogTempC: '30', fgTempC: '20', calibrationTempC: '20' };

  test('corrected OG / FG are 1.0526 / 1.0100', () => {
    const r = calculateAbv(inputs);
    near(r.correctedOg, 1.0526, TOL.gravity, 'OG');
    near(r.correctedFg, 1.01, TOL.gravity, 'FG');
    assert.equal(r.correctedFg, 1.01, 'FG read at the calibration temperature comes back exactly as typed');
  });

  test('ABV is 5.59 % and apparent attenuation 81.0 %', () => {
    const r = calculateAbv(inputs);
    near(r.abvPercent, 5.59, TOL.abv, 'ABV');
    near(r.attenuationPercent, 81.0, TOL.att, 'attenuation');
  });

  test('every output equals the formulas worked out here', () => {
    const r = calculateAbv(inputs);
    const og = corrected(1.05, 30);
    const fg = corrected(1.01, 20);
    near(r.correctedOg, og, 1e-12, 'OG');
    near(r.correctedFg, fg, 1e-12, 'FG');
    near(r.abvPercent, abvOf(og, fg), 1e-9, 'ABV');
    near(r.attenuationPercent, attenuationOf(og, fg), 1e-9, 'attenuation');
    assert.equal(r.corrected, true);
  });

  test('the hydrometer left blank is 20 °C, so it gives the same result', () => {
    assert.deepEqual(calculateAbv({ ...inputs, calibrationTempC: '' }), calculateAbv(inputs));
  });

  test('the same readings with one temperature for both (case 4) give a different, lower ABV', () => {
    const shared = calculateAbv({ og: '1.050', fg: '1.010', sampleTempC: '30', calibrationTempC: '20' });
    near(shared.abvPercent, 5.26, TOL.abv, 'case 4 ABV');
    assert.ok(calculateAbv(inputs).abvPercent > shared.abvPercent);
  });
});

describe('each reading is corrected for its own temperature (T28)', () => {
  test('at every 5 °C from 0 to 40 for each reading, with hydrometers at 15.6, 20 and 40 °C, the figures match the formulas', () => {
    const wrong = [];
    for (const calibration of [15.6, 20, 40]) {
      for (let ogT = 0; ogT <= 40; ogT += 5) {
        for (let fgT = 0; fgT <= 40; fgT += 5) {
          const r = calculateAbv({ og: '1.060', fg: '1.012', ogTempC: String(ogT), fgTempC: String(fgT), calibrationTempC: String(calibration) });
          const og = corrected(1.06, ogT, calibration);
          const fg = corrected(1.012, fgT, calibration);
          const off = [
            Math.abs(r.correctedOg - og) > 1e-12,
            Math.abs(r.correctedFg - fg) > 1e-12,
            Math.abs(r.abvPercent - abvOf(og, fg)) > 1e-9,
            Math.abs(r.attenuationPercent - attenuationOf(og, fg)) > 1e-9,
          ];
          if (off.some(Boolean)) wrong.push(`OG at ${ogT}, FG at ${fgT}, hydrometer ${calibration}: ${JSON.stringify(r)}`);
        }
      }
    }
    assert.deepEqual(wrong.slice(0, 5), []);
  });

  test('each corrected reading equals correctGravity() for that reading and its own temperature', () => {
    const r = calculateAbv({ og: '1.072', fg: '1.015', ogTempC: '27', fgTempC: '18', calibrationTempC: '20' });
    assert.equal(r.correctedOg, correctGravity('1.072', '27', '20'));
    assert.equal(r.correctedFg, correctGravity('1.015', '18', '20'));
  });

  test('only an OG temperature: the FG comes back exactly as typed, and the result counts as corrected', () => {
    const r = calculateAbv({ og: '1.050', fg: '1.010', ogTempC: '30' });
    assert.equal(r.correctedFg, 1.01);
    near(r.correctedOg, corrected(1.05, 30), 1e-12, 'OG');
    assert.equal(r.corrected, true);
  });

  test('only an FG temperature: the OG comes back exactly as typed, and the result counts as corrected', () => {
    const r = calculateAbv({ og: '1.050', fg: '1.010', fgTempC: '25' });
    assert.equal(r.correctedOg, 1.05);
    near(r.correctedFg, corrected(1.01, 25), 1e-12, 'FG');
    assert.equal(r.corrected, true);
  });

  test('no temperature at all (blank, null or left out): no correction, and corrected is false', () => {
    for (const blank of ['', '   ', null, undefined]) {
      const r = calculateAbv({ og: '1.050', fg: '1.010', ogTempC: blank, fgTempC: blank, sampleTempC: blank });
      assert.equal(r.correctedOg, 1.05);
      assert.equal(r.correctedFg, 1.01);
      assert.equal(r.corrected, false, String(blank));
    }
  });

  test('a reading read at the calibration temperature comes back exactly as typed', () => {
    const r = calculateAbv({ og: '1.050', fg: '1.010', ogTempC: '17', fgTempC: '17', calibrationTempC: '17' });
    assert.equal(r.correctedOg, 1.05);
    assert.equal(r.correctedFg, 1.01);
  });
});

describe('the per-reading temperature and sampleTempC together (T28)', () => {
  test('a reading\'s own temperature wins over sampleTempC', () => {
    const both = calculateAbv({ og: '1.050', fg: '1.010', sampleTempC: '10', ogTempC: '30', fgTempC: '20' });
    const own = calculateAbv({ og: '1.050', fg: '1.010', ogTempC: '30', fgTempC: '20' });
    assert.deepEqual(both, own);
  });

  test('a reading with no temperature of its own takes sampleTempC', () => {
    const r = calculateAbv({ og: '1.050', fg: '1.010', sampleTempC: '25', ogTempC: '30' });
    near(r.correctedOg, corrected(1.05, 30), 1e-12, 'OG takes its own 30 °C');
    near(r.correctedFg, corrected(1.01, 25), 1e-12, 'FG takes the shared 25 °C');
  });

  test('both readings at one temperature give exactly what sampleTempC gives', () => {
    for (const t of ['0', '15.6', '20', '30', '40']) {
      for (const calibrationTempC of ['', '15.6', '40']) {
        const shared = calculateAbv({ og: '1.065', fg: '1.012', sampleTempC: t, calibrationTempC });
        assert.deepEqual(calculateAbv({ og: '1.065', fg: '1.012', ogTempC: t, fgTempC: t, calibrationTempC }), shared, `${t} °C, hydrometer ${calibrationTempC || 20}`);
      }
    }
  });

  test('blank per-reading temperatures leave sampleTempC working exactly as before T28', () => {
    for (const sampleTempC of ['', '0', '20', '30', '40']) {
      const before = calculateAbv({ og: '1.080', fg: '1.016', sampleTempC, calibrationTempC: '20' });
      assert.deepEqual(calculateAbv({ og: '1.080', fg: '1.016', sampleTempC, ogTempC: '', fgTempC: '', calibrationTempC: '20' }), before);
    }
  });

  test('the result still holds the same five things', () => {
    assert.deepEqual(Object.keys(calculateAbv({ og: '1.050', fg: '1.010', ogTempC: '30', fgTempC: '20' })).sort(), [
      'abvPercent', 'attenuationPercent', 'corrected', 'correctedFg', 'correctedOg',
    ]);
  });
});

describe('per-reading temperature errors (T28)', () => {
  const GOOD = { og: '1.050', fg: '1.010', ogTempC: '20', fgTempC: '20', calibrationTempC: '20' };
  const NAMES = { ogTempC: 'OG sample temperature', fgTempC: 'FG sample temperature' };

  for (const field of ['ogTempC', 'fgTempC']) {
    test(`${field}: text that is not a plain number gets "${NAMES[field]} must be a number."`, () => {
      for (const bad of ['warm', '2e1', '0x14', '20,5', '20 °C', 'NaN']) {
        expectError(() => calculateAbv({ ...GOOD, [field]: bad }), field, 'not-number', `${NAMES[field]} must be a number.`, {});
      }
    });

    test(`${field}: below 0 or above 40 °C is out of range, with the limits in values`, () => {
      for (const bad of ['-1', '-0.1', '40.1', '45', '100']) {
        expectError(() => calculateAbv({ ...GOOD, [field]: bad }), field, 'out-of-range', `${NAMES[field]} must be between 0 and 40 °C.`, { min: '0', max: '40' });
      }
    });

    test(`${field}: 0 and 40 °C are accepted`, () => {
      for (const ok of ['0', '40', '-0', ' 25 ']) assert.equal(caught(() => calculateAbv({ ...GOOD, [field]: ok })), null, ok);
    });
  }

  test('a bad sampleTempC is reported even when both readings have their own temperature', () => {
    expectError(() => calculateAbv({ ...GOOD, sampleTempC: 'x' }), 'sampleTempC', 'not-number');
  });

  test('a bad calibration temperature is reported even with no sample temperature at all', () => {
    expectError(() => calculateAbv({ og: '1.050', fg: '1.010', calibrationTempC: '41' }), 'calibrationTempC', 'out-of-range');
  });

  test('ERROR_CODES are the same six codes as before T28', () => {
    assert.deepEqual([...ERROR_CODES].sort(), ['above-og', 'corrected-too-low', 'empty', 'not-number', 'out-of-range', 'points']);
  });
});

describe('which error comes first, with every input (T28)', () => {
  const ALL_BAD = { og: 'x', fg: 'x', sampleTempC: 'x', ogTempC: 'x', fgTempC: 'x', calibrationTempC: 'x' };

  test('og, fg, sampleTempC, ogTempC, fgTempC, then calibrationTempC', () => {
    const order = [];
    const trial = { ...ALL_BAD };
    const good = { og: '1.050', fg: '1.010', sampleTempC: '20', ogTempC: '20', fgTempC: '20', calibrationTempC: '20' };
    for (let i = 0; i < 6; i += 1) {
      const err = caught(() => calculateAbv(trial));
      order.push(err.field);
      trial[err.field] = good[err.field];
    }
    assert.deepEqual(order, ['og', 'fg', 'sampleTempC', 'ogTempC', 'fgTempC', 'calibrationTempC']);
    assert.equal(caught(() => calculateAbv(trial)), null);
  });

  test('a final gravity above the starting gravity as typed comes before a bad temperature', () => {
    expectError(() => calculateAbv({ og: '1.050', fg: '1.060', ogTempC: 'x', fgTempC: '99' }), 'fg', 'above-og', "Final gravity can't be higher than the starting gravity.", {});
  });

  test('"corrected-too-low" uses the starting gravity\'s own temperature, after every temperature is checked', () => {
    expectError(() => calculateAbv({ og: '1.005', fg: '1.000', ogTempC: '0', calibrationTempC: '40' }), 'og', 'corrected-too-low', undefined, { min: '1.000' });
    // The FG's temperature doesn't move the OG.
    assert.equal(caught(() => calculateAbv({ og: '1.005', fg: '0.990', fgTempC: '0', calibrationTempC: '40' })), null);
    // A bad FG temperature is reported first.
    expectError(() => calculateAbv({ og: '1.005', fg: '1.000', ogTempC: '0', fgTempC: 'x', calibrationTempC: '40' }), 'fgTempC', 'not-number');
  });

  test('"corrected-too-low" comes before a final gravity the correction puts above the starting gravity', () => {
    expectError(() => calculateAbv({ og: '1.005', fg: '1.005', ogTempC: '0', fgTempC: '40', calibrationTempC: '40' }), 'og', 'corrected-too-low');
  });
});

describe('a final gravity above the starting gravity only once each is corrected (T28)', () => {
  test('OG 1.010 read at 0 °C and FG 1.010 read at 40 °C: "above-og" on fg, with the corrected OG in values', () => {
    const og = corrected(1.01, 0);
    const text = og.toFixed(4);
    expectError(
      () => calculateAbv({ og: '1.010', fg: '1.010', ogTempC: '0', fgTempC: '40' }),
      'fg',
      'above-og',
      `After the temperature correction, the final gravity is higher than the starting gravity (${text}). Check both readings and their temperatures.`,
      { correctedOg: text },
    );
    assert.equal(text, '1.0081');
  });

  test('the error comes exactly when the corrected readings, worked out here, are the wrong way round (OG 1.010 to 1.020, FG every 0.001 below, every 5 °C each)', () => {
    const wrong = [];
    for (let ogPoints = 1010; ogPoints <= 1020; ogPoints += 1) {
      for (let fgPoints = ogPoints - 15; fgPoints <= ogPoints; fgPoints += 1) {
        for (let ogT = 0; ogT <= 40; ogT += 5) {
          for (let fgT = 0; fgT <= 40; fgT += 5) {
            const inputs = { og: (ogPoints / 1000).toFixed(3), fg: (fgPoints / 1000).toFixed(3), ogTempC: String(ogT), fgTempC: String(fgT) };
            const wrongWay = corrected(fgPoints / 1000, fgT) > corrected(ogPoints / 1000, ogT);
            const err = caught(() => calculateAbv(inputs));
            const got = err?.code === 'above-og';
            if (got !== wrongWay) wrong.push(`${JSON.stringify(inputs)}: error ${got}, wrong way round ${wrongWay}`);
          }
        }
      }
    }
    assert.deepEqual(wrong.slice(0, 5), []);
  });

  test('with one temperature for both readings it never happens (every 0.001 of FG at or below OG, every 1 °C)', () => {
    const found = [];
    for (const og of ['1.001', '1.010', '1.050', '1.200']) {
      for (let fgPoints = 980; fgPoints <= Math.round(Number(og) * 1000); fgPoints += 1) {
        for (let t = 0; t <= 40; t += 1) {
          const fg = (fgPoints / 1000).toFixed(3);
          for (const inputs of [{ og, fg, sampleTempC: String(t) }, { og, fg, ogTempC: String(t), fgTempC: String(t) }]) {
            const err = caught(() => calculateAbv(inputs));
            if (err?.code === 'above-og') found.push(JSON.stringify(inputs));
          }
        }
      }
    }
    assert.deepEqual(found.slice(0, 5), []);
  });

  test('corrected readings that come out equal give 0 % ABV and 0 % attenuation, not an error and not -0', () => {
    const r = calculateAbv({ og: '1.050', fg: '1.050', ogTempC: '25', fgTempC: '25' });
    assert.ok(Object.is(r.abvPercent, 0));
    assert.ok(Object.is(r.attenuationPercent, 0));
  });
});

describe('stand-ins for marking every bad field at once (T28)', () => {
  // From calculateAbv()'s JSDoc.
  const STAND_INS = { og: OG_RANGE.max, fg: FG_RANGE.min, ogTempC: '', fgTempC: '', calibrationTempC: DEFAULT_CALIBRATION_C };
  const isCorrectedAboveOg = (err) => err.code === 'above-og' && 'correctedOg' in err.values;
  const VALUES = {
    og: ['', 'x', '1050', '1.000', '1.3', '1.005', '1.010', '1.050', '1.200'],
    fg: ['', 'x', '1010', '0.97', '1.3', '1.060', '1.010', '1.000', '0.980', '1.195'],
    ogTempC: ['', 'x', '-1', '0', '20', '40'],
    fgTempC: ['', 'x', '41', '0', '20', '40'],
    calibrationTempC: ['', 'x', '41', '0', '20', '40'],
  };
  // The field's own problem, without looking at the other fields.
  const ownProblem = (field, value) => {
    const text = String(value).trim();
    if (field === 'og' || field === 'fg') {
      if (text === '') return 'empty';
      if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(text)) return 'not-number';
      const n = Number(text);
      if (n >= 980 && n <= 1200) return 'points';
      if (field === 'og' ? !(n > 1 && n <= 1.2) : !(n >= 0.98 && n <= 1.2)) return 'out-of-range';
      return null;
    }
    if (text === '') return null;
    if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(text)) return 'not-number';
    const n = Number(text);
    return n >= 0 && n <= 40 ? null : 'out-of-range';
  };

  function* everyCombination() {
    for (const og of VALUES.og) for (const fg of VALUES.fg) for (const ogTempC of VALUES.ogTempC) {
      for (const fgTempC of VALUES.fgTempC) for (const calibrationTempC of VALUES.calibrationTempC) {
        yield { og, fg, ogTempC, fgTempC, calibrationTempC };
      }
    }
  }

  test('every field with a problem of its own is marked once, with its own code, and the run always ends', () => {
    const wrong = [];
    let count = 0;
    for (const inputs of everyCombination()) {
      count += 1;
      const trial = { ...inputs };
      const marked = {};
      let end = null;
      for (let i = 0; i <= 5 && end === null; i += 1) {
        const err = caught(() => calculateAbv(trial));
        if (!err) end = 'result';
        else if (err.field in marked) end = `again on ${err.field}`;
        else if (isCorrectedAboveOg(err) && Object.keys(marked).length > 0) end = 'corrected above-og after other marks';
        else {
          marked[err.field] = err.code;
          trial[err.field] = STAND_INS[err.field];
        }
      }
      if (end === null || end.startsWith('again')) wrong.push(`${JSON.stringify(inputs)}: ${end ?? 'never ended'}`);
      for (const field of Object.keys(STAND_INS)) {
        const own = ownProblem(field, inputs[field]);
        if (own && marked[field] !== own) wrong.push(`${JSON.stringify(inputs)}: ${field} should be ${own}, marked ${marked[field]}`);
      }
    }
    assert.equal(count, 9 * 10 * 6 * 6 * 6);
    assert.deepEqual(wrong.slice(0, 10), []);
  });

  test('once the final gravity is swapped for FG_RANGE.min, the correction never puts it above the starting gravity', () => {
    for (const og of ['1.001', '1.005', '1.010', '1.200']) {
      for (let ogT = 0; ogT <= 40; ogT += 1) {
        for (let fgT = 0; fgT <= 40; fgT += 1) {
          const err = caught(() => calculateAbv({ og, fg: FG_RANGE.min, ogTempC: String(ogT), fgTempC: String(fgT), calibrationTempC: '40' }));
          assert.ok(!err || err.code !== 'above-og', `OG ${og} at ${ogT}, FG stand-in at ${fgT}: ${err?.message}`);
        }
      }
    }
  });
});

describe('no figure is Infinity, NaN, negative or in exponent form with per-reading temperatures (T28)', () => {
  test('OG every 0.005, FG every 0.005 at or below it, each read at 0, 10, 20, 30 or 40 °C, hydrometers at 0, 20 and 40 °C', () => {
    const wrong = [];
    const plain = (n, d) => Number.isFinite(n) && n >= 0 && !/e/i.test(n.toFixed(d));
    for (const calibrationTempC of ['0', '20', '40']) {
      for (let ogP = 1005; ogP <= 1200; ogP += 5) {
        for (let fgP = 980; fgP <= ogP; fgP += 5) {
          for (const ogTempC of ['0', '10', '20', '30', '40']) {
            for (const fgTempC of ['0', '10', '20', '30', '40']) {
              const inputs = { og: (ogP / 1000).toFixed(3), fg: (fgP / 1000).toFixed(3), ogTempC, fgTempC, calibrationTempC };
              const err = caught(() => calculateAbv(inputs));
              if (err) {
                if (!['above-og', 'corrected-too-low'].includes(err.code)) wrong.push(`${JSON.stringify(inputs)}: ${err.code}`);
                continue;
              }
              const r = calculateAbv(inputs);
              if (!(plain(r.correctedOg, 4) && plain(r.correctedFg, 4) && plain(r.abvPercent, 2) && plain(r.attenuationPercent, 1))) {
                wrong.push(`${JSON.stringify(inputs)}: ${JSON.stringify(r)}`);
              }
            }
          }
        }
      }
    }
    assert.deepEqual(wrong.slice(0, 5), []);
  });

  test('numbers give the same result as text, and the inputs object is not changed', () => {
    const inputs = { og: '1.050', fg: '1.010', ogTempC: '30', fgTempC: '20', calibrationTempC: '20' };
    const copy = { ...inputs };
    assert.deepEqual(calculateAbv({ og: 1.05, fg: 1.01, ogTempC: 30, fgTempC: 20, calibrationTempC: 20 }), calculateAbv(inputs));
    assert.deepEqual(inputs, copy);
  });
});
