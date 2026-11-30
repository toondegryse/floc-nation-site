/**
 * Unit maths for the Floc Nation unit converter (T34).
 *
 * Pure functions only: no DOM code, no imports. The figures and formulas
 * follow "Unit converter reference" in PROJECT.md. Nothing is rounded here
 * apart from the limits; the page rounds for display, with the decimals in
 * UNITS.
 *
 * The units come in groups (GROUPS) of things that convert into each other:
 * temperature, volume, weight, pressure and gravity. The first unit of each
 * group is the metric one, and the page shows it first. convert() takes a
 * figure in one unit and gives it in every unit of its group.
 *
 * Gravity and Plato: gravity to Plato is the cubic in PROJECT.md, and Plato
 * to gravity is the refractometer calculator's Brix formula (refractometer.js
 * keeps that formula to itself, behind its own Brix checks, so it is written
 * out here too; a test keeps the two the same). The two formulas are not
 * exact opposites: from about 1.110 up they drift apart a little.
 *
 * Bad input throws a UnitInputError (a RangeError). Its message is plain
 * English and can be shown next to the field as is. Its `field` is the unit
 * the figure was typed in (e.g. 'fahrenheit'), its `code` says what is wrong
 * (see ERROR_CODES), and its `values` hold the figures in the message, so a
 * page in another language can word it.
 *
 * Inputs accept a number or the raw string from a form field. Text must be a
 * plain decimal number: digits with an optional sign and an optional point,
 * such as "68", "-4", ".5" or "1.050". Anything else is a typo, not a
 * number, and gets "... must be a number.": hex, binary and octal ("0x14",
 * "0b1", "0o24"), exponents ("1e3"), thousands commas ("1,000"), decimal
 * commas ("1,5"), units typed in the field ("5 gal"), and Thai, Arabic-Indic
 * or full-width digits. The same rules as abv.js, keg.js and refractometer.js.
 */

/** Litres in 1 US gallon (PROJECT.md). A UK gallon is bigger: 4.54609 litres. */
export const LITRES_PER_US_GALLON = 3.785411784;

/** Grams in 1 pound (PROJECT.md). */
export const GRAMS_PER_POUND = 453.59237;

/**
 * Grams in 1 ounce: 28.349523125 (PROJECT.md), a sixteenth of a pound.
 * Worked out from the pound so that 16 ounces are 1 pound exactly.
 */
export const GRAMS_PER_OUNCE = GRAMS_PER_POUND / 16;

/** Bar in 1 psi (PROJECT.md). */
export const BAR_PER_PSI = 0.0689475729;

/** The units of each group, metric first, in the order the page shows them. */
export const GROUPS = Object.freeze({
  temperature: Object.freeze(['celsius', 'fahrenheit']),
  volume: Object.freeze(['litres', 'usGallons']),
  weight: Object.freeze(['grams', 'ounces', 'pounds']),
  pressure: Object.freeze(['bar', 'psi']),
  gravity: Object.freeze(['sg', 'plato']),
});

/**
 * Each unit: its group, its symbol as recipes print it, and the decimals the
 * page shows it with when it fills it in. Chosen to read like a brewer reads
 * them, and to match the checks in PROJECT.md (18.93 L, 20.0 °C, 0.827 bar,
 * 12.39 °P, 1.0484):
 *   °C and °F 1 decimal, litres and US gallons 2, grams 1 (28.3 g for an
 *   ounce of hops), ounces and pounds 2, bar 3, psi 1 (as on the keg
 *   calculator), specific gravity 4 (as on the ABV and refractometer
 *   calculators), Plato 2.
 */
export const UNITS = Object.freeze({
  celsius: Object.freeze({ group: 'temperature', symbol: '°C', decimals: 1 }),
  fahrenheit: Object.freeze({ group: 'temperature', symbol: '°F', decimals: 1 }),
  litres: Object.freeze({ group: 'volume', symbol: 'L', decimals: 2 }),
  usGallons: Object.freeze({ group: 'volume', symbol: 'gal', decimals: 2 }),
  grams: Object.freeze({ group: 'weight', symbol: 'g', decimals: 1 }),
  ounces: Object.freeze({ group: 'weight', symbol: 'oz', decimals: 2 }),
  pounds: Object.freeze({ group: 'weight', symbol: 'lb', decimals: 2 }),
  bar: Object.freeze({ group: 'pressure', symbol: 'bar', decimals: 3 }),
  psi: Object.freeze({ group: 'pressure', symbol: 'psi', decimals: 1 }),
  sg: Object.freeze({ group: 'gravity', symbol: 'SG', decimals: 4 }),
  plato: Object.freeze({ group: 'gravity', symbol: '°P', decimals: 2 }),
});

/**
 * The figures each unit takes, inclusive at both ends.
 *
 * The metric limits are round figures, wide enough for any home brew:
 *   temperature -20 to 110 °C (a freezer up to the boil),
 *   volume 0 to 1000 litres, weight 0 to 200000 grams (200 kg),
 *   pressure 0 to 10 bar (a keg is rated to about 9),
 *   gravity 0.980 to 1.200 (the readings the ABV calculator takes).
 * No negative volumes, weights or pressures. The other units' limits are the
 * same amounts, converted and rounded the way the page shows that unit. They
 * are chosen so that every limit, typed in its own field, fills in figures
 * the other fields take as well, so a figure the page fills in is never
 * turned down when the brewer types it back (a test checks this).
 */
export const RANGES = Object.freeze({
  celsius: Object.freeze({ min: -20, max: 110 }),
  fahrenheit: Object.freeze({ min: -4, max: 230 }),
  litres: Object.freeze({ min: 0, max: 1000 }),
  usGallons: Object.freeze({ min: 0, max: 264.17 }),
  grams: Object.freeze({ min: 0, max: 200000 }),
  ounces: Object.freeze({ min: 0, max: 7054.79 }),
  pounds: Object.freeze({ min: 0, max: 440.92 }),
  bar: Object.freeze({ min: 0, max: 10 }),
  psi: Object.freeze({ min: 0, max: 145 }),
  sg: Object.freeze({ min: 0.98, max: 1.2 }),
  plato: Object.freeze({ min: -5.26, max: 43.91 }),
});

/**
 * A specific gravity typed as a figure in this range (inclusive) is in
 * gravity points, such as 1050 for 1.050. It gets its own message
 * ('points'), as on the ABV calculator.
 */
export const GRAVITY_POINTS_RANGE = Object.freeze({ min: 980, max: 1200 });

/**
 * What can be wrong with an input, as UnitInputError.code:
 *   empty         nothing typed
 *   not-number    not a plain decimal number
 *   out-of-range  outside the unit's RANGES
 *   points        a specific gravity typed in points (1050, not 1.050)
 */
export const ERROR_CODES = Object.freeze(['empty', 'not-number', 'out-of-range', 'points']);

/**
 * Error for input the converter can't use.
 *
 * `values` holds the figures in the message, as the text the message shows,
 * written so the brewer can type them into the field as they are:
 *   out-of-range  { min, max }, e.g. { min: '-20', max: '110' } for celsius,
 *                 { min: '0.980', max: '1.200' } for sg
 *   points        { gravity: '1.050', points: '1050' }
 *   any other code {}
 */
export class UnitInputError extends RangeError {
  /**
   * @param {string} message Plain-English message, fine to show on the page.
   * @param {string} field   The unit it is about, e.g. 'usGallons'.
   * @param {string} code    What is wrong, one of ERROR_CODES.
   * @param {Object<string, string>} [values] The figures in the message.
   */
  constructor(message, field, code, values = {}) {
    super(message);
    this.name = 'UnitInputError';
    this.field = field;
    this.code = code;
    this.values = Object.freeze({ ...values });
  }
}

/**
 * A figure in every unit of its group.
 * @param {string} unit A key of UNITS, e.g. 'fahrenheit'.
 * @param {number|string} value The figure in that unit, e.g. '68'. Within RANGES[unit].
 * @returns {Object<string, number>} Every unit of the group, e.g.
 *   { celsius: 20, fahrenheit: 68 }. The unit given holds the figure as
 *   read (with -0 as 0); the others are converted, not rounded.
 * @throws {UnitInputError} for input it can't use, and a TypeError for a
 *   unit that isn't in UNITS.
 */
export function convert(unit, value) {
  const { group } = unitInfo(unit);
  const n = readFigure(unit, value);
  const base = FORMULAS[unit].toBase(n);
  const out = {};
  for (const other of GROUPS[group]) {
    out[other] = other === unit ? n : FORMULAS[other].fromBase(base);
  }
  return out;
}

/** °C = (°F − 32) × 5 ÷ 9. Checks its input like convert('fahrenheit', f). */
export function fahrenheitToCelsius(f) {
  return convert('fahrenheit', f).celsius;
}

/** °F = °C × 9 ÷ 5 + 32. Checks its input like convert('celsius', c). */
export function celsiusToFahrenheit(c) {
  return convert('celsius', c).fahrenheit;
}

/** Litres from US gallons. Checks its input like convert('usGallons', gal). */
export function usGallonsToLitres(gal) {
  return convert('usGallons', gal).litres;
}

/** US gallons from litres. Checks its input like convert('litres', l). */
export function litresToUsGallons(l) {
  return convert('litres', l).usGallons;
}

/** Grams from ounces. Checks its input like convert('ounces', oz). */
export function ouncesToGrams(oz) {
  return convert('ounces', oz).grams;
}

/** Ounces from grams. Checks its input like convert('grams', g). */
export function gramsToOunces(g) {
  return convert('grams', g).ounces;
}

/** Grams from pounds. Checks its input like convert('pounds', lb). */
export function poundsToGrams(lb) {
  return convert('pounds', lb).grams;
}

/** Pounds from grams. Checks its input like convert('grams', g). */
export function gramsToPounds(g) {
  return convert('grams', g).pounds;
}

/** Bar from psi. Checks its input like convert('psi', psi). */
export function psiToBar(psi) {
  return convert('psi', psi).bar;
}

/** psi from bar. Checks its input like convert('bar', bar). */
export function barToPsi(bar) {
  return convert('bar', bar).psi;
}

/**
 * Degrees Plato from a specific gravity:
 * °P = −616.868 + 1111.14·SG − 630.272·SG² + 135.997·SG³.
 * Checks its input like convert('sg', sg).
 * @returns {number} e.g. 12.3876 for 1.050. Below 0 for a gravity below about 1.000.
 */
export function gravityToPlato(sg) {
  return convert('sg', sg).plato;
}

/**
 * Specific gravity from degrees Plato, as Brix on the refractometer
 * calculator: SG = 1 + P ÷ (258.6 − (P ÷ 258.2 × 227.1)).
 * Checks its input like convert('plato', p).
 * @returns {number} e.g. 1.04838 for 12.
 */
export function platoToGravity(p) {
  return convert('plato', p).sg;
}

// ---------------------------------------------------------------------------
// Formulas (not exported; they take figures that are already checked)
// ---------------------------------------------------------------------------

const same = (n) => n;

/** °P from SG, PROJECT.md. Rises steadily from 0.980 to 1.200. */
function platoFrom(sg) {
  return -616.868 + 1111.14 * sg - 630.272 * sg * sg + 135.997 * sg * sg * sg;
}

/**
 * SG from °P, PROJECT.md (the refractometer formula). The divisor stays
 * above 219 from -5.26 to 43.91 °P, so never 0.
 */
function gravityFrom(p) {
  return 1 + p / (258.6 - (p / 258.2) * 227.1);
}

// Each unit to and from the first unit of its group (°C, litres, grams, bar, SG).
const FORMULAS = {
  celsius: { toBase: same, fromBase: same },
  fahrenheit: { toBase: (f) => ((f - 32) * 5) / 9, fromBase: (c) => (c * 9) / 5 + 32 },
  litres: { toBase: same, fromBase: same },
  usGallons: { toBase: (gal) => gal * LITRES_PER_US_GALLON, fromBase: (l) => l / LITRES_PER_US_GALLON },
  grams: { toBase: same, fromBase: same },
  ounces: { toBase: (oz) => oz * GRAMS_PER_OUNCE, fromBase: (g) => g / GRAMS_PER_OUNCE },
  pounds: { toBase: (lb) => lb * GRAMS_PER_POUND, fromBase: (g) => g / GRAMS_PER_POUND },
  bar: { toBase: same, fromBase: same },
  psi: { toBase: (psi) => psi * BAR_PER_PSI, fromBase: (bar) => bar / BAR_PER_PSI },
  sg: { toBase: same, fromBase: same },
  plato: { toBase: gravityFrom, fromBase: platoFrom },
};

// ---------------------------------------------------------------------------
// Input checks (not exported)
// ---------------------------------------------------------------------------

// name: the figure in a message. example: a figure the field takes.
// enter: what to type, for an empty field.
const WORDS = {
  celsius: { name: 'Temperature in °C', example: '20', enter: 'Enter a temperature in °C.' },
  fahrenheit: { name: 'Temperature in °F', example: '68', enter: 'Enter a temperature in °F.' },
  litres: { name: 'Volume in litres', example: '23', enter: 'Enter a volume in litres.' },
  usGallons: { name: 'Volume in US gallons', example: '5.5', enter: 'Enter a volume in US gallons.' },
  grams: { name: 'Weight in grams', example: '28', enter: 'Enter a weight in grams.' },
  ounces: { name: 'Weight in ounces', example: '1.5', enter: 'Enter a weight in ounces.' },
  pounds: { name: 'Weight in pounds', example: '10', enter: 'Enter a weight in pounds.' },
  bar: { name: 'Pressure in bar', example: '0.8', enter: 'Enter a pressure in bar.' },
  psi: { name: 'Pressure in psi', example: '12', enter: 'Enter a pressure in psi.' },
  sg: { name: 'Specific gravity', example: '1.050', enter: 'Enter a specific gravity, like 1.050.' },
  plato: { name: 'Degrees Plato', example: '12.5', enter: 'Enter a gravity in degrees Plato.' },
};

function unitInfo(unit) {
  if (typeof unit !== 'string' || !Object.prototype.hasOwnProperty.call(UNITS, unit)) {
    throw new TypeError(`Unknown unit: ${String(unit).slice(0, 40)}`);
  }
  return UNITS[unit];
}

/** A limit as the message writes it: gravity with 3 decimals like 1.050, the rest as plain digits. */
function limitText(unit, n) {
  return unit === 'sg' ? n.toFixed(3) : String(n);
}

/** The figure as a number within the unit's range, or a UnitInputError. */
function readFigure(unit, value) {
  const { name, example, enter } = WORDS[unit];
  if (isBlank(value)) {
    throw new UnitInputError(enter, unit, 'empty');
  }
  const n = toNumber(value);
  if (Number.isNaN(n)) {
    throw new UnitInputError(`${name} must be a number, like ${example}.`, unit, 'not-number');
  }
  if (unit === 'sg' && n >= GRAVITY_POINTS_RANGE.min && n <= GRAVITY_POINTS_RANGE.max) {
    // Rounded to a whole point first, so 1012.5 is 1.013, as on the ABV
    // calculator. The figure typed is given as a number, not as the text:
    // plain digits in this range, never a long pasted text.
    const gravity = (Math.round(n) / 1000).toFixed(3);
    const points = String(n);
    throw new UnitInputError(`Write gravity as ${gravity}, not ${points}.`, unit, 'points', { gravity, points });
  }
  // Plain decimal text too long for a double (400 nines) reads as Infinity:
  // a real number, just far too big, so it is out of range like 1e6 is.
  const range = RANGES[unit];
  if (!(n >= range.min && n <= range.max)) {
    const min = limitText(unit, range.min);
    const max = limitText(unit, range.max);
    throw new UnitInputError(`${name} must be between ${min} and ${max}.`, unit, 'out-of-range', { min, max });
  }
  // Adding 0 turns -0 (typed "-0") into 0.
  return n + 0;
}

function isBlank(value) {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

// Plain decimal text: an optional sign, then digits with an optional point.
// No exponent. Number() alone would also read "0x14", "0b10100", "0o24" and
// "2e1" as 20. \d is ASCII 0 to 9 only (no u flag), so Thai, Arabic-Indic and
// full-width digits don't match. Digits after the point only count when the
// point is there, so a long run of digits has one way to match and a failed
// check stays linear in its length. The same pattern as abv.js.
const DECIMAL_TEXT = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;

/**
 * A finite number as is, plain decimal text as its value (Infinity for one
 * too long for a double), anything else (other text, NaN, Infinity, other
 * types) as NaN. As in keg.js.
 */
function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value === 'string') {
    const text = value.trim();
    if (DECIMAL_TEXT.test(text)) return Number(text);
  }
  return NaN;
}
