// Tests for the keg carbonation maths (docs/js/keg.js), T32.
// Expected figures come from PROJECT.md ("Keg carbonation reference").
// Node's built-in runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  ERROR_CODES,
  KegInputError,
  PSI_TO_BAR,
  STYLE_PRESETS,
  TEMP_RANGE_C,
  VOLS_RANGE,
  calculateKeg,
  regulatorPsi,
  styleTargetVols,
} from '../docs/js/keg.js';
import { STYLE_PRESETS as PRIMING_STYLE_PRESETS } from '../docs/js/priming.js';

// ==========================================================================
// Expected values, from PROJECT.md ("Keg carbonation reference")
// ==========================================================================

// [keg °C, volumes, psi to 1 decimal, bar to 2 decimals]; null: no extra pressure needed.
const REFERENCE_CASES = [
  ['2.2', '2.0', '5.1', '0.35'],
  ['4', '2.4', '10.8', '0.74'],
  ['4', '2.6', '12.9', '0.89'],
  ['10', '2.4', '16.3', '1.12'],
  ['0', '1.5', null, null],
];

/** The PROJECT.md formula, written out again here, with T in °F. */
const formula = (t, v) =>
  -16.6999 - 0.0101059 * t + 0.00116512 * t * t + 0.173354 * t * v + 4.24267 * v - 0.0684226 * v * v;

/** Runs fn and returns the KegInputError it throws. */
function errorFrom(fn) {
  try {
    fn();
  } catch (err) {
    assert.ok(err instanceof KegInputError, `a KegInputError, got ${err}`);
    return err;
  }
  assert.fail('no error thrown');
}

const GOOD = { targetVols: '2.4', tempC: '4' };

// ==========================================================================

describe('keg.js: the PROJECT.md reference cases (T32)', () => {
  for (const [tempC, vols, psi, bar] of REFERENCE_CASES) {
    if (psi === null) {
      test(`${tempC} °C, ${vols} volumes: no extra pressure needed, and no figure`, () => {
        const r = calculateKeg({ targetVols: vols, tempC });
        assert.equal(r.noPressureNeeded, true);
        assert.equal(r.psi, null);
        assert.equal(r.bar, null);
        assert.equal(regulatorPsi(vols, tempC), null);
        assert.ok(formula(r.tempF, Number(vols)) <= 0, 'the formula gives 0 or less');
      });
    } else {
      test(`${tempC} °C, ${vols} volumes: ${psi} psi, ${bar} bar`, () => {
        const r = calculateKeg({ targetVols: vols, tempC });
        assert.equal(r.noPressureNeeded, false);
        assert.equal(r.psi.toFixed(1), psi);
        assert.equal(r.bar.toFixed(2), bar);
        assert.equal(regulatorPsi(vols, tempC), r.psi);
      });
    }
  }

  test('2.2 °C is 35.96 °F, and the chart\'s 36 °F gives the same 5.1 psi and 0.35 bar', () => {
    const r = calculateKeg({ targetVols: '2.0', tempC: '2.2' });
    assert.ok(Math.abs(r.tempF - 35.96) < 1e-9, `tempF ${r.tempF}`);
    assert.equal(formula(36, 2).toFixed(1), '5.1');
    assert.equal((formula(36, 2) * PSI_TO_BAR).toFixed(2), '0.35');
  });

  test('psi is the PROJECT.md formula with T in °F, and bar is psi × 0.0689476', () => {
    assert.equal(PSI_TO_BAR, 0.0689476);
    for (const [c, v] of [[0, 2.4], [4, 2.5], [12.5, 3.3], [21, 1.8], [30, 4.5]]) {
      const r = calculateKeg({ targetVols: String(v), tempC: String(c) });
      const expected = formula((c * 9) / 5 + 32, v);
      assert.ok(Math.abs(r.psi - expected) < 1e-9, `${c} °C, ${v}: ${r.psi} vs ${expected}`);
      assert.ok(Math.abs(r.bar - expected * 0.0689476) < 1e-12, `${c} °C, ${v}: bar`);
      assert.ok(Math.abs(r.tempF - ((c * 9) / 5 + 32)) < 1e-12, 'tempF');
    }
  });

  test('numbers work as well as text', () => {
    assert.deepEqual(calculateKeg({ targetVols: 2.4, tempC: 4 }), calculateKeg({ targetVols: '2.4', tempC: '4' }));
    assert.equal(regulatorPsi(2.6, 4).toFixed(1), '12.9');
  });
});

describe('keg.js: no extra pressure needed (T32)', () => {
  test('a result of 0 psi or less gives the flag, never a negative figure', () => {
    for (let c = 0; c <= 30; c += 0.5) {
      for (let v = 1.0; v <= 4.5 + 1e-9; v += 0.05) {
        const raw = formula((c * 9) / 5 + 32, v);
        const r = calculateKeg({ targetVols: v, tempC: c });
        if (raw <= 0) {
          assert.deepEqual([r.noPressureNeeded, r.psi, r.bar], [true, null, null], `${c} °C, ${v}`);
        } else {
          assert.equal(r.noPressureNeeded, false, `${c} °C, ${v}`);
          assert.ok(r.psi > 0 && r.bar > 0, `${c} °C, ${v}: ${r.psi}`);
        }
      }
    }
  });

  test('low targets in a cold keg need no extra pressure: 1.0 and 1.5 volumes at 0 °C', () => {
    assert.equal(calculateKeg({ targetVols: '1.0', tempC: '0' }).noPressureNeeded, true);
    assert.equal(calculateKeg({ targetVols: '1.5', tempC: '0' }).noPressureNeeded, true);
    assert.equal(calculateKeg({ targetVols: '1.5', tempC: '20' }).noPressureNeeded, false);
  });

  test('the pressure rises with the temperature and with the target, across the limits', () => {
    for (let v = 1.0; v <= 4.5 + 1e-9; v += 0.1) {
      let last = -Infinity;
      for (let c = 0; c <= 30; c += 1) {
        const p = formula((c * 9) / 5 + 32, v);
        assert.ok(p > last, `${v} volumes: ${c} °C`);
        last = p;
      }
    }
    for (let c = 0; c <= 30; c += 1) {
      let last = -Infinity;
      for (let v = 1.0; v <= 4.5 + 1e-9; v += 0.1) {
        const p = formula((c * 9) / 5 + 32, v);
        assert.ok(p > last, `${c} °C: ${v} volumes`);
        last = p;
      }
    }
  });
});

describe('keg.js: every figure within the limits is plain (T32)', () => {
  test('no Infinity, NaN, -0 or exponent figure, at the edges and on a fine grid', () => {
    const temps = ['0', '-0', '0.0', '+0', '0.0001', '2.2', '4', '15', '29.9999', '30', '30.0'];
    const vols = ['1', '1.0', '1.0001', '2.4', '3.3', '4.4999', '4.5', '4.50'];
    const values = [];
    for (const tempC of temps) for (const targetVols of vols) values.push({ tempC, targetVols });
    for (let c = 0; c <= 30; c += 0.25) for (let v = 1; v <= 4.5; v += 0.01) values.push({ tempC: c, targetVols: v });
    for (const input of values) {
      const r = calculateKeg(input);
      assert.ok(Number.isFinite(r.tempF) && !Object.is(r.tempF, -0), `tempF for ${JSON.stringify(input)}`);
      if (r.noPressureNeeded) continue;
      for (const [n, digits] of [[r.psi, 1], [r.bar, 2]]) {
        assert.ok(Number.isFinite(n) && n > 0, `${JSON.stringify(input)}: ${n}`);
        assert.match(n.toFixed(digits), /^\d+\.\d+$/, `${JSON.stringify(input)}: ${n}`);
      }
    }
  });

  test('"-0" °C works as 0 °C, with 32 °F, not -0', () => {
    const r = calculateKeg({ targetVols: '2.4', tempC: '-0' });
    assert.equal(r.tempF, 32);
    assert.deepEqual(r, calculateKeg({ targetVols: '2.4', tempC: '0' }));
    assert.deepEqual(calculateKeg({ targetVols: 2.4, tempC: -0 }), r);
  });

  test('the highest pressure within the limits is about 75.8 psi, 5.23 bar (30 °C, 4.5 volumes)', () => {
    const r = calculateKeg({ targetVols: '4.5', tempC: '30' });
    assert.equal(r.psi.toFixed(1), '75.8');
    assert.equal(r.bar.toFixed(2), '5.23');
  });
});

describe('keg.js: limits and errors (T32)', () => {
  test('the limits are 0 to 30 °C and 1.0 to 4.5 volumes', () => {
    assert.deepEqual({ ...TEMP_RANGE_C }, { min: 0, max: 30 });
    assert.deepEqual({ ...VOLS_RANGE }, { min: 1.0, max: 4.5 });
    assert.ok(Object.isFrozen(TEMP_RANGE_C) && Object.isFrozen(VOLS_RANGE));
    assert.deepEqual([...ERROR_CODES], ['empty', 'not-number', 'out-of-range']);
  });

  test('both limits are inclusive', () => {
    for (const tempC of ['0', '30']) for (const targetVols of ['1.0', '4.5']) {
      assert.doesNotThrow(() => calculateKeg({ targetVols, tempC }), `${tempC} °C, ${targetVols}`);
    }
  });

  // [field, input, code, message, values]
  const CASES = [
    ['targetVols', { targetVols: '' }, 'empty', 'Enter a target CO2 level in volumes.', {}],
    ['targetVols', { targetVols: '   ' }, 'empty', 'Enter a target CO2 level in volumes.', {}],
    ['targetVols', { targetVols: undefined }, 'empty', 'Enter a target CO2 level in volumes.', {}],
    ['targetVols', { targetVols: null }, 'empty', 'Enter a target CO2 level in volumes.', {}],
    ['targetVols', { targetVols: 'abc' }, 'not-number', 'Target CO2 must be a number.', {}],
    ['targetVols', { targetVols: '0.99' }, 'out-of-range', 'Target CO2 must be between 1.0 and 4.5 volumes, the range the formula covers.', { min: '1.0', max: '4.5' }],
    ['targetVols', { targetVols: '4.51' }, 'out-of-range', 'Target CO2 must be between 1.0 and 4.5 volumes, the range the formula covers.', { min: '1.0', max: '4.5' }],
    ['targetVols', { targetVols: '-2.4' }, 'out-of-range', 'Target CO2 must be between 1.0 and 4.5 volumes, the range the formula covers.', { min: '1.0', max: '4.5' }],
    ['tempC', { tempC: '' }, 'empty', 'Enter the keg temperature in °C.', {}],
    ['tempC', { tempC: 'cold' }, 'not-number', 'Keg temperature must be a number.', {}],
    ['tempC', { tempC: '-0.1' }, 'out-of-range', 'Keg temperature must be between 0 and 30 °C.', { min: '0', max: '30' }],
    ['tempC', { tempC: '30.01' }, 'out-of-range', 'Keg temperature must be between 0 and 30 °C.', { min: '0', max: '30' }],
    ['tempC', { tempC: '38' }, 'out-of-range', 'Keg temperature must be between 0 and 30 °C.', { min: '0', max: '30' }],
  ];

  for (const [field, input, code, message, values] of CASES) {
    test(`${field} ${JSON.stringify(input)}: ${code}, "${message}"`, () => {
      const err = errorFrom(() => calculateKeg({ ...GOOD, ...input }));
      assert.equal(err.name, 'KegInputError');
      assert.ok(err instanceof RangeError);
      assert.equal(err.field, field);
      assert.equal(err.code, code);
      assert.equal(err.message, message);
      assert.deepEqual({ ...err.values }, values);
      assert.ok(Object.isFrozen(err.values));
      assert.ok(ERROR_CODES.includes(err.code));
    });
  }

  test('every error code is reached by a case above, on both fields', () => {
    for (const field of ['targetVols', 'tempC']) {
      assert.deepEqual([...new Set(CASES.filter((c) => c[0] === field).map((c) => c[2]))].sort(), [...ERROR_CODES].sort(), field);
    }
  });

  test('the limits in the messages are figures the field takes', () => {
    for (const [field, input] of CASES.filter((c) => c[2] === 'out-of-range')) {
      const err = errorFrom(() => calculateKeg({ ...GOOD, ...input }));
      for (const figure of [err.values.min, err.values.max]) {
        assert.ok(err.message.includes(` ${figure} `), `${err.message} has ${figure}`);
        assert.doesNotThrow(() => calculateKeg({ ...GOOD, [field]: figure }), `${field} = ${figure}`);
      }
    }
  });

  test('the first bad field in page order is the one reported: target CO2, then temperature', () => {
    assert.equal(errorFrom(() => calculateKeg({ targetVols: 'x', tempC: 'y' })).field, 'targetVols');
    assert.equal(errorFrom(() => calculateKeg({ targetVols: '9', tempC: '' })).field, 'targetVols');
    assert.equal(errorFrom(() => calculateKeg({ targetVols: '2.4', tempC: '' })).field, 'tempC');
  });

  test('stand-ins inside the limits let each bad field be found on its own: the fields never clash', () => {
    const err = errorFrom(() => calculateKeg({ targetVols: '2.4', tempC: '99' }));
    assert.equal(err.field, 'tempC');
    assert.doesNotThrow(() => calculateKeg({ targetVols: '2.4', tempC: '4' }));
  });

  test('regulatorPsi checks its inputs the same way', () => {
    assert.equal(errorFrom(() => regulatorPsi('', '4')).field, 'targetVols');
    assert.equal(errorFrom(() => regulatorPsi('2.4', '31')).code, 'out-of-range');
  });

  test('inputs that are not an object are a TypeError, not an input error', () => {
    for (const bad of [undefined, null, '2.4', 4]) {
      assert.throws(() => calculateKeg(bad), (err) => err instanceof TypeError && !(err instanceof KegInputError));
    }
  });
});

describe('keg.js: strict number parsing, like abv.js (T32)', () => {
  test('plain decimals are read, with spaces around them trimmed', () => {
    for (const [text, n] of [['4', 4], [' 4 ', 4], ['4.', 4], ['.5', 0.5], ['+4', 4], ['04', 4], ['4.000', 4], ['\t2.4\n', 2.4]]) {
      assert.deepEqual(calculateKeg({ targetVols: '2.4', tempC: text }), calculateKeg({ targetVols: 2.4, tempC: n }), JSON.stringify(text));
    }
  });

  test('hex, binary, octal, exponents, commas, units and other text are not numbers', () => {
    const typos = ['0x4', '0X4', '0b100', '0o4', '4e0', '4E0', '2.4e0', '1e1', '2,4', '1,000', '4 °C', '4C', '4.4.4', '.', '+', '-', '--4', '+-4', '4-', 'Infinity', '-Infinity', 'NaN', '٤', '４', '4_0', '0.0.1'];
    for (const text of typos) {
      const err = errorFrom(() => calculateKeg({ targetVols: '2.4', tempC: text }));
      assert.equal(err.code, 'not-number', JSON.stringify(text));
      const errV = errorFrom(() => calculateKeg({ targetVols: text, tempC: '4' }));
      assert.equal(errV.code, 'not-number', JSON.stringify(text));
    }
  });

  test('numbers that are not finite, and other types, are not numbers', () => {
    for (const value of [NaN, Infinity, -Infinity, true, {}, [], [4]]) {
      assert.equal(errorFrom(() => calculateKeg({ targetVols: '2.4', tempC: value })).code, 'not-number', String(value));
    }
  });

  test('decimal text too long for a double is out of range, not a crash', () => {
    const err = errorFrom(() => calculateKeg({ targetVols: '2.4', tempC: '9'.repeat(400) }));
    assert.equal(err.code, 'out-of-range');
    assert.equal(errorFrom(() => calculateKeg({ targetVols: `-${'9'.repeat(400)}`, tempC: '4' })).code, 'out-of-range');
  });

  test('long pasted text is checked in linear time', () => {
    const long = [
      `${'1'.repeat(200000)}x`,
      `${'1'.repeat(100000)}.${'1'.repeat(100000)}.`,
      `.${'1'.repeat(200000)}e`,
      `${' '.repeat(100000)}4${' '.repeat(100000)}x`,
      `+${'0'.repeat(200000)}-`,
    ];
    for (const text of long) {
      const start = process.hrtime.bigint();
      const err = errorFrom(() => calculateKeg({ targetVols: '2.4', tempC: text }));
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      assert.equal(err.code, 'not-number');
      assert.ok(ms < 250, `${text.length} characters took ${ms.toFixed(1)} ms`);
    }
  });
});

describe('keg.js: style targets come from priming.js (T32)', () => {
  test('STYLE_PRESETS is priming.js\'s own list, not a copy', () => {
    assert.equal(STYLE_PRESETS, PRIMING_STYLE_PRESETS);
  });

  test('every style default and range sits inside the limits the formula takes', () => {
    for (const p of STYLE_PRESETS.filter((x) => x.default !== null)) {
      for (const n of [p.min, p.max, p.default]) {
        assert.ok(n >= VOLS_RANGE.min && n <= VOLS_RANGE.max, `${p.id}: ${n}`);
      }
      assert.doesNotThrow(() => calculateKeg({ targetVols: p.default, tempC: '4' }), p.id);
    }
  });

  test('styleTargetVols gives each style\'s default, and null for Custom or an unknown id', () => {
    for (const p of STYLE_PRESETS) assert.equal(styleTargetVols(p.id), p.default, p.id);
    assert.equal(styleTargetVols('custom'), null);
    for (const id of ['no-such-style', '', undefined, '__proto__', 'toString']) assert.equal(styleTargetVols(id), null, String(id));
  });

  test('the default style, American ales and IPA, at 4 °C is the 2.4 volume reference case', () => {
    const r = calculateKeg({ targetVols: styleTargetVols('american-ale-ipa'), tempC: '4' });
    assert.equal(r.psi.toFixed(1), '10.8');
    assert.equal(r.bar.toFixed(2), '0.74');
  });
});
