// Tests for the unit converter maths (docs/js/units.js), T34.
//
// The checks and the conversion figures come from PROJECT.md ("Unit
// converter reference"). Besides those: every unit pair both ways, round
// trips, the limits (and that a figure the page fills in is always one the
// other box takes), strict input, and the decimals each unit is shown with.
// Node's built-in runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  BAR_PER_PSI,
  ERROR_CODES,
  GRAMS_PER_OUNCE,
  GRAMS_PER_POUND,
  GRAVITY_POINTS_RANGE,
  GROUPS,
  LITRES_PER_US_GALLON,
  RANGES,
  UNITS,
  UnitInputError,
  barToPsi,
  celsiusToFahrenheit,
  convert,
  fahrenheitToCelsius,
  gramsToOunces,
  gramsToPounds,
  gravityToPlato,
  litresToUsGallons,
  ouncesToGrams,
  platoToGravity,
  poundsToGrams,
  psiToBar,
  usGallonsToLitres,
} from '../docs/js/units.js';
import { GRAVITY_LOOKALIKE_RANGE, brixToGravity } from '../docs/js/refractometer.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const PROJECT = read('../PROJECT.md');
const UNITS_JS = read('../docs/js/units.js');

const ALL = Object.keys(UNITS);
const close = (actual, expected, tolerance, label) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} is not within ${tolerance} of ${expected}`);
/** A figure as the page shows it (units-page.js has the same rule, tested there). */
const shown = (unit, n) => {
  const text = (n + 0).toFixed(UNITS[unit].decimals);
  return /^-0(\.0*)?$/.test(text) ? text.slice(1) : text;
};
const errorOf = (fn) => {
  try {
    fn();
  } catch (err) {
    return err;
  }
  assert.fail('expected an error');
};

// ==========================================================================
// PROJECT.md
// ==========================================================================

describe('units.js: the figures and checks in PROJECT.md ("Unit converter reference")', () => {
  const from = PROJECT.indexOf('### Unit converter reference');
  const section = PROJECT.slice(from, PROJECT.indexOf('\n## ', from));

  test('PROJECT.md has the section', () => {
    assert.ok(from >= 0);
  });

  test('the conversion figures are PROJECT.md\'s, to the last digit', () => {
    assert.match(section, /1 US gallon = 3\.785411784 L/);
    assert.match(section, /1 oz = 28\.349523125 g/);
    assert.match(section, /1 lb = 453\.59237 g/);
    assert.match(section, /1 psi = 0\.0689475729 bar/);
    assert.equal(LITRES_PER_US_GALLON, 3.785411784);
    assert.equal(GRAMS_PER_POUND, 453.59237);
    assert.equal(BAR_PER_PSI, 0.0689475729);
    close(GRAMS_PER_OUNCE, 28.349523125, 1e-12, 'grams per ounce');
  });

  test('16 ounces are exactly 1 pound', () => {
    assert.equal(GRAMS_PER_OUNCE * 16, GRAMS_PER_POUND);
    assert.equal(convert('pounds', '1').ounces, 16);
    assert.equal(convert('ounces', '16').pounds, 1);
  });

  // [as PROJECT.md writes it, unit typed, figure typed, unit filled in, figure shown]
  const CHECKS = [
    ['5 US gal = 18.93 L', 'usGallons', '5', 'litres', '18.93'],
    ['68 °F = 20.0 °C', 'fahrenheit', '68', 'celsius', '20.0'],
    ['12 psi = 0.827 bar', 'psi', '12', 'bar', '0.827'],
    ['SG 1.050 = 12.39 °P', 'sg', '1.050', 'plato', '12.39'],
    ['12 °P = SG 1.0484', 'plato', '12', 'sg', '1.0484'],
  ];

  test('the five checks here are the checks in PROJECT.md, in its order', () => {
    const line = section.split('\n').find((l) => l.includes('Checks:'));
    assert.ok(line, 'PROJECT.md has the checks line');
    assert.deepEqual(line.replace(/^- Checks: /, '').split(' · '), CHECKS.map((c) => c[0]));
  });

  for (const [label, unit, typed, other, expected] of CHECKS) {
    test(`${label}: ${typed} in ${unit} shows ${expected} in ${other}`, () => {
      assert.equal(shown(other, convert(unit, typed)[other]), expected);
    });
  }

  test('the formulas are PROJECT.md\'s: °C = (°F − 32) × 5 ÷ 9, the Plato cubic and the refractometer formula', () => {
    assert.match(section, /°C = \(°F − 32\) × 5 ÷ 9/);
    assert.match(section, /°P = −616\.868 \+ 1111\.14·SG − 630\.272·SG² \+ 135\.997·SG³/);
    assert.match(section, /gravity from Plato as in the refractometer formula/);
    for (const f of [-4, 0, 32, 50, 68, 98.6, 152, 212, 230]) assert.equal(fahrenheitToCelsius(f), ((f - 32) * 5) / 9, `${f} °F`);
    for (const sg of [0.98, 1.0, 1.012, 1.05, 1.1, 1.2]) {
      assert.equal(gravityToPlato(sg), -616.868 + 1111.14 * sg - 630.272 * sg * sg + 135.997 * sg * sg * sg, `SG ${sg}`);
    }
    for (const p of [-5, 0, 6.5, 12, 20, 43.9]) assert.equal(platoToGravity(p), 1 + p / (258.6 - (p / 258.2) * 227.1), `${p} °P`);
  });
});

// ==========================================================================
// Every pair, both ways
// ==========================================================================

describe('units.js: every pair converts both ways', () => {
  // [function, input, expected, tolerance]
  const CASES = [
    [celsiusToFahrenheit, 0, 32, 0], [celsiusToFahrenheit, 100, 212, 0], [celsiusToFahrenheit, -20, -4, 0],
    [celsiusToFahrenheit, 20, 68, 0], [celsiusToFahrenheit, -18, -0.4, 1e-12],
    [fahrenheitToCelsius, 32, 0, 0], [fahrenheitToCelsius, 212, 100, 0], [fahrenheitToCelsius, -4, -20, 0], [fahrenheitToCelsius, 0, -160 / 9, 1e-12],
    [usGallonsToLitres, 1, 3.785411784, 0], [usGallonsToLitres, 5, 18.92705892, 1e-12], [usGallonsToLitres, 0, 0, 0],
    [litresToUsGallons, 3.785411784, 1, 1e-15], [litresToUsGallons, 20, 5.283441047, 1e-9], [litresToUsGallons, 23, 6.075957204, 1e-9],
    [ouncesToGrams, 1, 28.349523125, 1e-12], [ouncesToGrams, 0.5, 14.1747615625, 1e-12],
    [gramsToOunces, 28.349523125, 1, 1e-15], [gramsToOunces, 100, 3.527396195, 1e-9],
    [poundsToGrams, 1, 453.59237, 0], [poundsToGrams, 10, 4535.9237, 1e-9],
    [gramsToPounds, 453.59237, 1, 0], [gramsToPounds, 1000, 2.204622622, 1e-9],
    [psiToBar, 1, 0.0689475729, 0], [psiToBar, 12, 0.8273708748, 1e-12],
    [barToPsi, 0.0689475729, 1, 1e-15], [barToPsi, 1, 14.503773773, 1e-8],
    [gravityToPlato, 1.05, 12.387647125, 1e-9],
    [platoToGravity, 12, 1.048378242, 1e-9],
  ];
  for (const [fn, input, expected, tolerance] of CASES) {
    test(`${fn.name}(${input}) is ${expected}`, () => {
      close(fn(input), expected, tolerance, fn.name);
      close(fn(String(input)), expected, tolerance, `${fn.name} from text`);
    });
  }

  test('convert() gives every unit of the group, with the typed one as read', () => {
    for (const [group, units] of Object.entries(GROUPS)) {
      for (const unit of units) {
        const value = (RANGES[unit].min + RANGES[unit].max) / 2;
        const out = convert(unit, String(value));
        assert.deepEqual(Object.keys(out), [...units], `${group}: ${unit}`);
        assert.equal(out[unit], value, `${unit} as typed`);
        for (const n of Object.values(out)) assert.ok(Number.isFinite(n));
      }
    }
  });

  test('weight: grams, ounces and pounds all fill in from each other', () => {
    assert.deepEqual(Object.keys(convert('grams', '1000')), ['grams', 'ounces', 'pounds']);
    close(convert('ounces', '8').pounds, 0.5, 1e-15, 'ounces to pounds');
    close(convert('pounds', '0.25').ounces, 4, 1e-15, 'pounds to ounces');
    close(convert('grams', '1000').ounces, 35.27396195, 1e-8, 'grams to ounces');
    close(convert('grams', '1000').pounds, 2.204622622, 1e-9, 'grams to pounds');
  });

  test('-0 typed comes back as 0, not -0', () => {
    for (const unit of ['celsius', 'fahrenheit', 'litres', 'usGallons', 'grams', 'bar', 'psi', 'plato']) {
      assert.ok(Object.is(convert(unit, '-0')[unit], 0), unit);
    }
  });
});

// ==========================================================================
// Round trips
// ==========================================================================

describe('units.js: round trips', () => {
  const STEPS = 400;
  const sweep = (unit) => Array.from({ length: STEPS + 1 }, (_, i) => RANGES[unit].min + ((RANGES[unit].max - RANGES[unit].min) * i) / STEPS);

  for (const [group, units] of Object.entries(GROUPS).filter(([g]) => g !== 'gravity')) {
    for (const from of units) {
      for (const to of units.filter((u) => u !== from)) {
        test(`${group}: ${from} to ${to} and back gives the figure again (to 1e-9 of it)`, () => {
          for (const value of sweep(from)) {
            const there = convert(from, value)[to];
            const clamped = Math.min(Math.max(there, RANGES[to].min), RANGES[to].max);
            if (clamped !== there) {
              // Only a hair over the rounded limit: the exact figure, before rounding.
              close(there, clamped, 10 ** -UNITS[to].decimals / 2, `${from} ${value} -> ${to}`);
              continue;
            }
            close(convert(to, there)[from], value, 1e-9 * Math.max(1, Math.abs(value)), `${from} ${value} -> ${to} ${there}`);
          }
        });
      }
    }
  }

  test('gravity: SG to Plato and back comes within 0.0004 over the whole range, and to the figure shown up to 1.100', () => {
    for (let i = 9800; i <= 12000; i += 1) {
      const sg = i / 10000;
      // At the ends the exact Plato is a hair outside the rounded limits
      // (-5.2647 for 0.980, 43.9111 for 1.200): use the limits there.
      const plato = Math.min(Math.max(gravityToPlato(sg), RANGES.plato.min), RANGES.plato.max);
      const back = platoToGravity(plato);
      close(back, sg, 0.0004, `SG ${sg}`);
      if (sg <= 1.1) {
        // As the page shows them: SG 4 decimals, Plato 2.
        const shownPlato = shown('plato', gravityToPlato(sg));
        assert.equal(shown('sg', platoToGravity(shownPlato)), shown('sg', sg), `SG ${sg} -> ${shownPlato} °P`);
      }
    }
  });

  test('gravity: Plato to SG and back comes within 0.08 °P over the whole range, and within 0.01 °P up to 25 °P', () => {
    for (let i = -526; i <= 4391; i += 1) {
      const p = i / 100;
      const back = gravityToPlato(platoToGravity(p));
      close(back, p, 0.08, `${p} °P`);
      if (p <= 25) close(back, p, 0.01, `${p} °P`);
    }
  });

  test('the page note is right: from about 1.110 up, a gravity converted to Plato and back can come out different', () => {
    const comesBack = (sg) => shown('sg', platoToGravity(shown('plato', gravityToPlato(sg)))) === shown('sg', sg);
    const grid = Array.from({ length: 2201 }, (_, i) => (9800 + i) / 10000);
    const firstOff = grid.find((sg) => !comesBack(sg));
    assert.ok(firstOff > 1.1 && firstOff < 1.12, `first gravity that comes back different: ${firstOff}`);
  });

  test('Plato to gravity is the refractometer calculator\'s Brix formula, at a correction factor of 1.00', () => {
    for (let i = 1; i <= 400; i += 1) {
      const p = i / 10;
      if (p >= GRAVITY_LOOKALIKE_RANGE.min && p <= GRAVITY_LOOKALIKE_RANGE.max) continue; // refractometer.js reads those as a gravity
      assert.equal(platoToGravity(p), brixToGravity(p, 1.0), `${p}`);
    }
  });
});

// ==========================================================================
// Decimals and limits
// ==========================================================================

describe('units.js: the decimals each unit is shown with', () => {
  test('°C and °F 1, litres and US gallons 2, grams 1, ounces and pounds 2, bar 3, psi 1, SG 4, Plato 2', () => {
    assert.deepEqual(Object.fromEntries(ALL.map((u) => [u, UNITS[u].decimals])), {
      celsius: 1, fahrenheit: 1, litres: 2, usGallons: 2, grams: 1, ounces: 2, pounds: 2, bar: 3, psi: 1, sg: 4, plato: 2,
    });
  });

  test('each unit has a group, and the groups list every unit once, metric first', () => {
    assert.deepEqual(Object.keys(GROUPS), ['temperature', 'volume', 'weight', 'pressure', 'gravity']);
    assert.deepEqual(Object.values(GROUPS).flat().sort(), [...ALL].sort());
    for (const [group, units] of Object.entries(GROUPS)) for (const u of units) assert.equal(UNITS[u].group, group, u);
    assert.deepEqual(Object.values(GROUPS).map((units) => units[0]), ['celsius', 'litres', 'grams', 'bar', 'sg']);
  });

  test('the symbols are the ones recipes and gauges print', () => {
    assert.deepEqual(Object.fromEntries(ALL.map((u) => [u, UNITS[u].symbol])), {
      celsius: '°C', fahrenheit: '°F', litres: 'L', usGallons: 'gal', grams: 'g', ounces: 'oz', pounds: 'lb', bar: 'bar', psi: 'psi', sg: 'SG', plato: '°P',
    });
  });

  test('UNITS, GROUPS and RANGES are frozen', () => {
    for (const obj of [UNITS, GROUPS, RANGES, ...Object.values(UNITS), ...Object.values(GROUPS), ...Object.values(RANGES)]) assert.ok(Object.isFrozen(obj));
  });
});

describe('units.js: limits', () => {
  test('the metric limits are round figures wide enough for home brewing, with no negative volume, weight or pressure', () => {
    assert.deepEqual({ ...RANGES.celsius }, { min: -20, max: 110 });
    assert.deepEqual({ ...RANGES.litres }, { min: 0, max: 1000 });
    assert.deepEqual({ ...RANGES.grams }, { min: 0, max: 200000 });
    assert.deepEqual({ ...RANGES.bar }, { min: 0, max: 10 });
    assert.deepEqual({ ...RANGES.sg }, { min: 0.98, max: 1.2 });
    for (const u of ['litres', 'usGallons', 'grams', 'ounces', 'pounds', 'bar', 'psi']) assert.equal(RANGES[u].min, 0, u);
  });

  test('gravity takes the readings the ABV calculator takes (0.980 to 1.200) and covers the refractometer\'s Brix range in Plato', () => {
    assert.ok(RANGES.plato.min < 0 && RANGES.plato.max >= 40);
  });

  test('a freezer and the boil are both in range, in °C and °F', () => {
    for (const [unit, v] of [['celsius', '-18'], ['celsius', '100'], ['fahrenheit', '0'], ['fahrenheit', '212']]) assert.doesNotThrow(() => convert(unit, v), `${v} ${unit}`);
  });

  test('every other unit\'s limits are the metric limits converted and rounded the way the page shows that unit', () => {
    for (const [group, [base, ...others]] of Object.entries(GROUPS)) {
      for (const unit of others) {
        for (const end of ['min', 'max']) {
          const exact = convert(base, RANGES[base][end])[unit];
          assert.equal(RANGES[unit][end], Number(shown(unit, exact)), `${group}: ${unit}.${end}`);
        }
      }
    }
  });

  // The property that matters on the page: whatever the brewer types in one
  // box, the figures the page fills in are figures the other boxes take.
  for (const unit of ALL) {
    test(`${unit}: every figure the page fills in from a figure in range is one its box takes too`, () => {
      const { min, max } = RANGES[unit];
      const values = [min, max, ...Array.from({ length: 999 }, (_, i) => min + ((max - min) * (i + 1)) / 1000)];
      for (const value of values) {
        const out = convert(unit, value);
        for (const other of GROUPS[UNITS[unit].group].filter((u) => u !== unit)) {
          const text = shown(other, out[other]);
          assert.doesNotThrow(() => convert(other, text), `${value} ${unit} fills in ${text} ${other}`);
        }
      }
    });
  }

  for (const unit of ALL) {
    test(`${unit}: takes ${RANGES[unit].min} and ${RANGES[unit].max}, and turns down figures just outside with the limits in the message`, () => {
      const { min, max } = RANGES[unit];
      assert.doesNotThrow(() => convert(unit, min));
      assert.doesNotThrow(() => convert(unit, max));
      const step = 10 ** -(UNITS[unit].decimals + 1);
      for (const outside of [min - step, max + step, max * 10 + 1]) {
        if (unit === 'sg' && outside >= GRAVITY_POINTS_RANGE.min) continue; // points: own message, below
        const err = errorOf(() => convert(unit, outside));
        assert.ok(err instanceof UnitInputError, `${unit} ${outside}`);
        assert.equal(err.code, 'out-of-range');
        assert.equal(err.field, unit);
        assert.ok(err.message.includes(` ${err.values.min} and ${err.values.max}.`), err.message);
        assert.equal(Number(err.values.min), min);
        assert.equal(Number(err.values.max), max);
      }
    });
  }

  test('the limits in the messages can be typed into the box as they are: plain digits, a hyphen for minus, gravity with 3 decimals', () => {
    const limits = (unit) => errorOf(() => convert(unit, '1000000')).values;
    assert.deepEqual({ ...limits('celsius') }, { min: '-20', max: '110' });
    assert.deepEqual({ ...limits('fahrenheit') }, { min: '-4', max: '230' });
    assert.deepEqual({ ...limits('usGallons') }, { min: '0', max: '264.17' });
    assert.deepEqual({ ...limits('grams') }, { min: '0', max: '200000' });
    assert.deepEqual({ ...limits('ounces') }, { min: '0', max: '7054.79' });
    assert.deepEqual({ ...limits('pounds') }, { min: '0', max: '440.92' });
    assert.deepEqual({ ...limits('psi') }, { min: '0', max: '145' });
    assert.deepEqual({ ...limits('sg') }, { min: '0.980', max: '1.200' });
    assert.deepEqual({ ...limits('plato') }, { min: '-5.26', max: '43.91' });
    for (const unit of ALL) {
      const { min, max } = limits(unit);
      assert.doesNotThrow(() => convert(unit, min), `${unit} ${min}`);
      assert.doesNotThrow(() => convert(unit, max), `${unit} ${max}`);
    }
  });

  test('the figures at the limits are plain, finite numbers', () => {
    for (const unit of ALL) {
      for (const end of ['min', 'max']) {
        for (const n of Object.values(convert(unit, RANGES[unit][end]))) {
          assert.ok(Number.isFinite(n) && Math.abs(n) < 1e6, `${unit}.${end}: ${n}`);
          assert.doesNotMatch(shown(unit, n), /e/);
        }
      }
    }
  });
});

// ==========================================================================
// Strict input
// ==========================================================================

describe('units.js: strict input, as abv.js, keg.js and refractometer.js', () => {
  test('plain decimal text works: a sign, a point, spaces around it', () => {
    assert.equal(convert('celsius', ' 20 ').celsius, 20);
    assert.equal(convert('celsius', '+20').celsius, 20);
    assert.equal(convert('celsius', '-4.5').celsius, -4.5);
    assert.equal(convert('litres', '.5').litres, 0.5);
    assert.equal(convert('litres', '5.').litres, 5);
    assert.equal(convert('sg', '1.050').sg, 1.05);
    assert.equal(convert('grams', 28).grams, 28);
  });

  const NOT_NUMBERS = [
    '0x14', '0b10100', '0o24', '1e3', '2E1', '1,000', '1,5', '5 gal', '68°F', '68 F', '20C', '--5', '+-5', '5-', '1.2.3', '.', '-', '+',
    '½', '1/2', 'five', 'NaN', 'Infinity', '-Infinity', '๒๐', '٢٠', '２０', '20 000', '−4',
  ];
  for (const text of NOT_NUMBERS) {
    test(`"${text}" is not a number`, () => {
      for (const unit of ['celsius', 'usGallons', 'sg']) {
        const err = errorOf(() => convert(unit, text));
        assert.ok(err instanceof UnitInputError, unit);
        assert.equal(err.code, 'not-number', `${unit}: ${err.message}`);
        assert.deepEqual({ ...err.values }, {});
      }
    });
  }

  test('NaN, Infinity and other types are not numbers', () => {
    for (const value of [NaN, Infinity, -Infinity, true, {}, [], [20], () => 20]) {
      assert.equal(errorOf(() => convert('celsius', value)).code, 'not-number', String(value));
    }
  });

  test('blank is "empty", with a message saying what to type', () => {
    for (const value of ['', '   ', null, undefined]) {
      const err = errorOf(() => convert('usGallons', value));
      assert.equal(err.code, 'empty');
      assert.equal(err.message, 'Enter a volume in US gallons.');
    }
  });

  test('a huge pasted figure is out of range, a huge pasted text is not a number, and neither takes long', () => {
    const start = Date.now();
    assert.equal(errorOf(() => convert('litres', '9'.repeat(100000))).code, 'out-of-range');
    assert.equal(errorOf(() => convert('litres', `${'9'.repeat(100000)}x`)).code, 'not-number');
    assert.equal(errorOf(() => convert('litres', `${'1.'.repeat(50000)}`)).code, 'not-number');
    assert.ok(Date.now() - start < 1000, 'linear time');
    // The message never repeats what was typed.
    assert.ok(errorOf(() => convert('litres', '9'.repeat(100000))).message.length < 100);
  });

  test('a gravity typed in points (980 to 1200) gets the ABV calculator\'s message, with the figure written the right way', () => {
    const err = errorOf(() => convert('sg', '1050'));
    assert.equal(err.code, 'points');
    assert.equal(err.message, 'Write gravity as 1.050, not 1050.');
    assert.deepEqual({ ...err.values }, { gravity: '1.050', points: '1050' });
    assert.deepEqual({ ...errorOf(() => convert('sg', '1012.5')).values }, { gravity: '1.013', points: '1012.5' });
    assert.equal(errorOf(() => convert('sg', '980')).code, 'points');
    assert.equal(errorOf(() => convert('sg', '1200')).code, 'points');
    assert.equal(errorOf(() => convert('sg', '979')).code, 'out-of-range');
    assert.equal(errorOf(() => convert('sg', '1201')).code, 'out-of-range');
    assert.equal(errorOf(() => convert('plato', '1050')).code, 'out-of-range', 'only the gravity box reads points');
  });

  test('the English messages are plain and name the box', () => {
    assert.equal(errorOf(() => convert('fahrenheit', 'abc')).message, 'Temperature in °F must be a number, like 68.');
    assert.equal(errorOf(() => convert('celsius', '111')).message, 'Temperature in °C must be between -20 and 110.');
    assert.equal(errorOf(() => convert('usGallons', '-1')).message, 'Volume in US gallons must be between 0 and 264.17.');
    assert.equal(errorOf(() => convert('ounces', 'x')).message, 'Weight in ounces must be a number, like 1.5.');
    assert.equal(errorOf(() => convert('psi', '200')).message, 'Pressure in psi must be between 0 and 145.');
    assert.equal(errorOf(() => convert('sg', '2')).message, 'Specific gravity must be between 0.980 and 1.200.');
    assert.equal(errorOf(() => convert('plato', '50')).message, 'Degrees Plato must be between -5.26 and 43.91.');
  });

  test('every unit has its own words for each message, with an example the box takes', () => {
    for (const unit of ALL) {
      const notNumber = errorOf(() => convert(unit, 'abc')).message;
      const example = notNumber.match(/, like (.+)\.$/)?.[1];
      assert.ok(example, `${unit}: ${notNumber}`);
      assert.doesNotThrow(() => convert(unit, example), `${unit}: the example ${example}`);
      assert.match(errorOf(() => convert(unit, '')).message, /^Enter /);
    }
    const names = ALL.map((u) => errorOf(() => convert(u, 'abc')).message.split(' must ')[0]);
    assert.equal(new Set(names).size, names.length, 'each name is different');
  });

  test('an unknown unit is a programming error (TypeError), not bad input', () => {
    for (const unit of ['kelvin', '', '__proto__', 'toString', 'constructor', null, undefined, 5]) {
      assert.throws(() => convert(unit, '1'), TypeError, String(unit));
    }
  });

  test('UnitInputError is a RangeError with the unit, a code from ERROR_CODES and frozen values', () => {
    const err = errorOf(() => convert('celsius', '200'));
    assert.ok(err instanceof RangeError);
    assert.equal(err.name, 'UnitInputError');
    assert.ok(Object.isFrozen(err.values));
    assert.deepEqual([...ERROR_CODES], ['empty', 'not-number', 'out-of-range', 'points']);
    const codes = new Set();
    for (const unit of ALL) for (const v of ['', 'x', '1000000', '-1000000', '1050']) {
      try { convert(unit, v); } catch (e) { codes.add(e.code); }
    }
    assert.deepEqual([...codes].sort(), [...ERROR_CODES].sort());
  });
});

describe('units.js stays pure', () => {
  test('no DOM, no storage, no network and no imports', () => {
    const code = UNITS_JS.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(code, /\b(document|window|localStorage|sessionStorage|fetch|XMLHttpRequest|navigator)\b/);
    assert.doesNotMatch(code, /^\s*import\b/m);
  });
});
