/**
 * Keg carbonation maths for the Floc Nation keg calculator (T32).
 *
 * Pure functions only: no DOM code. The formula follows "Keg carbonation
 * reference" in PROJECT.md. Nothing is rounded here. The page rounds for
 * display.
 *
 * The style targets are the priming calculator's: STYLE_PRESETS comes from
 * priming.js (imported, not copied) and is passed on from here, so both
 * calculators always offer the same styles and targets.
 *
 * Bad input throws a KegInputError (a RangeError). Its message is plain
 * English and can be shown next to the field as is. Its `field` names the
 * input it is about ('targetVols' or 'tempC'), its `code` says what is wrong
 * (see ERROR_CODES), and its `values` hold the figures in the message, so a
 * page in another language can word it.
 *
 * Every input has a lower and an upper limit (VOLS_RANGE, TEMP_RANGE_C).
 * Within them every figure is a plain, finite number.
 *
 * Inputs accept a number or the raw string from a form field. Pass the raw
 * string (input.value) so an empty field gets an "Enter ..." message rather
 * than "... must be a number."
 * Text must be a plain decimal number: digits with an optional sign and an
 * optional point, such as "4", "2.4", ".5" or "-0". Anything else is a typo,
 * not a number, and gets "... must be a number.": hex, binary and octal
 * ("0x4", "0b1", "0o4"), exponents ("2.4e0"), thousands commas and decimal
 * commas ("2,4"), and units typed in the field ("4 °C"). Same rule as abv.js.
 */

import { STYLE_PRESETS } from './priming.js';

export { STYLE_PRESETS };

/** Keg temperatures the calculator takes, in °C (inclusive). */
export const TEMP_RANGE_C = Object.freeze({ min: 0, max: 30 });

/**
 * Target CO2 the calculator takes, in volumes (inclusive): the range the
 * formula is meant for. Every style target in STYLE_PRESETS sits inside it.
 */
export const VOLS_RANGE = Object.freeze({ min: 1.0, max: 4.5 });

/** bar for each psi: bar = psi × PSI_TO_BAR (PROJECT.md). */
export const PSI_TO_BAR = 0.0689476;

/**
 * What can be wrong with an input, as KegInputError.code:
 *   empty         nothing typed
 *   not-number    not a plain decimal number
 *   out-of-range  outside VOLS_RANGE or TEMP_RANGE_C
 */
export const ERROR_CODES = Object.freeze(['empty', 'not-number', 'out-of-range']);

/**
 * Error for input the calculator can't use.
 *
 * `values` holds the figures in the message, as the text the message shows:
 *   out-of-range  { min, max }: { min: '1.0', max: '4.5' } for targetVols,
 *                 { min: '0', max: '30' } for tempC
 *   any other code {}
 */
export class KegInputError extends RangeError {
  /**
   * @param {string} message Plain-English message, fine to show on the page.
   * @param {string} field   The input it is about: 'targetVols' or 'tempC'.
   * @param {string} code    What is wrong, one of ERROR_CODES.
   * @param {Object<string, string>} [values] The figures in the message.
   */
  constructor(message, field, code, values = {}) {
    super(message);
    this.name = 'KegInputError';
    this.field = field;
    this.code = code;
    this.values = Object.freeze({ ...values });
  }
}

/**
 * The usual target CO2 for a beer style, from STYLE_PRESETS.
 * @param {string} styleId An id from STYLE_PRESETS, e.g. 'lager-pilsner'.
 * @returns {number|null} Volumes, e.g. 2.5, or null for Custom or an unknown id.
 */
export function styleTargetVols(styleId) {
  const preset = STYLE_PRESETS.find((p) => p.id === styleId);
  return preset && preset.default !== null ? preset.default : null;
}

/**
 * Regulator pressure for beer at a temperature to hold a CO2 level:
 *   psi (gauge) = −16.6999 − 0.0101059·T + 0.00116512·T² + 0.173354·T·V
 *                 + 4.24267·V − 0.0684226·V²
 * with T the temperature in °F and V the target in volumes.
 * @param {number|string} targetVols Target CO2 in volumes, 1.0 to 4.5.
 * @param {number|string} tempC Keg temperature in °C, 0 to 30.
 * @returns {number|null} psi, more than 0. null when the formula gives 0 or
 *   less: no extra pressure is needed, so there is no figure to set.
 */
export function regulatorPsi(targetVols, tempC) {
  const vols = readVols(targetVols);
  const c = readTempC(tempC);
  const psi = pressureFormula(celsiusToFahrenheit(c), vols);
  return psi > 0 ? psi : null;
}

/**
 * Everything the keg page shows, in one call. Pass the raw field values.
 *
 * Checks the inputs in page order and throws a KegInputError for the first
 * problem it finds:
 *   1. targetVols: empty, not a number, outside VOLS_RANGE
 *   2. tempC: empty, not a number, outside TEMP_RANGE_C
 *
 * The two inputs never clash, so to mark every bad field at once the page
 * can swap each field it gets an error for with a stand-in value inside its
 * range (for example 2.4 volumes and 4 °C) and call again.
 *
 * @param {object} inputs
 * @param {number|string} inputs.targetVols Target CO2 in volumes, 1.0 to 4.5, e.g. '2.4'.
 * @param {number|string} inputs.tempC Keg temperature in °C, 0 to 30, e.g. '4'.
 * @returns {{
 *   tempF: number,
 *   psi: number|null,
 *   bar: number|null,
 *   noPressureNeeded: boolean
 * }} tempF is the keg temperature in °F, the figure the formula uses.
 *    psi and bar are the regulator setting, both more than 0, or both null
 *    when noPressureNeeded is true: the formula gives 0 psi or less, so beer
 *    this cold takes up at least the target with the gauge at 0. Set the
 *    regulator as low as it goes and the beer ends a little above the
 *    target. It does not mean the beer already holds that CO2: it still
 *    needs gas connected (PROJECT.md, "Keg carbonation reference"). Never
 *    negative, never -0, never Infinity or NaN.
 */
export function calculateKeg(inputs) {
  const { targetVols, tempC } = readInputs(inputs);
  const vols = readVols(targetVols);
  const c = readTempC(tempC);
  const tempF = celsiusToFahrenheit(c);
  const psi = pressureFormula(tempF, vols);
  if (!(psi > 0)) {
    return { tempF, psi: null, bar: null, noPressureNeeded: true };
  }
  return { tempF, psi, bar: psi * PSI_TO_BAR, noPressureNeeded: false };
}

// ---------------------------------------------------------------------------
// Formulas (not exported; they take inputs that are already checked)
// ---------------------------------------------------------------------------

/** psi (gauge) from PROJECT.md, T in °F, V in volumes. Can be 0 or less. */
function pressureFormula(t, v) {
  return (
    -16.6999 -
    0.0101059 * t +
    0.00116512 * t * t +
    0.173354 * t * v +
    4.24267 * v -
    0.0684226 * v * v
  );
}

/** F = C × 9/5 + 32. Adding 0 first turns -0 (typed "-0") into 0. */
function celsiusToFahrenheit(c) {
  return ((c + 0) * 9) / 5 + 32;
}

// ---------------------------------------------------------------------------
// Input checks (not exported)
// ---------------------------------------------------------------------------

// min and max are the limits as the messages write them: the volumes with
// one decimal, as the style targets are written; the temperatures as whole
// degrees. Both are plain digits a brewer can type into the field.
const INPUTS = {
  targetVols: {
    name: 'Target CO2',
    enter: 'Enter a target CO2 level in volumes.',
    range: VOLS_RANGE,
    min: VOLS_RANGE.min.toFixed(1),
    max: VOLS_RANGE.max.toFixed(1),
    rangeText: (min, max) => `between ${min} and ${max} volumes, the range the formula covers`,
  },
  tempC: {
    name: 'Keg temperature',
    enter: 'Enter the keg temperature in °C.',
    range: TEMP_RANGE_C,
    min: String(TEMP_RANGE_C.min),
    max: String(TEMP_RANGE_C.max),
    rangeText: (min, max) => `between ${min} and ${max} °C`,
  },
};

function readInputs(inputs) {
  if (inputs === null || typeof inputs !== 'object') {
    throw new TypeError('Pass the calculator inputs as an object.');
  }
  return inputs;
}

function readVols(value) {
  return readInRange(value, 'targetVols');
}

function readTempC(value) {
  return readInRange(value, 'tempC');
}

/** The input as a number within its range, or a KegInputError. */
function readInRange(value, field) {
  const { name, enter, range, min, max, rangeText } = INPUTS[field];
  if (isBlank(value)) {
    throw new KegInputError(enter, field, 'empty');
  }
  const n = toNumber(value);
  if (Number.isNaN(n)) {
    throw new KegInputError(`${name} must be a number.`, field, 'not-number');
  }
  // Plain decimal text too long for a double (400 nines) reads as Infinity:
  // a real number, just far too big, so it is out of range like 1000 is.
  if (!(n >= range.min && n <= range.max)) {
    throw new KegInputError(`${name} must be ${rangeText(min, max)}.`, field, 'out-of-range', { min, max });
  }
  return n;
}

function isBlank(value) {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

// Plain decimal text: an optional sign, then digits with an optional point.
// No exponent. Number() alone would also read "0x4", "0b100", "0o4" and
// "4e0" as 4. Digits after the point only count when the point is there, so
// a long run of digits has one way to match and a failed check stays linear
// in its length.
const DECIMAL_TEXT = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;

/**
 * A finite number as is, plain decimal text as its value, anything else
 * (other text, NaN, Infinity, other types) as NaN.
 */
function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value === 'string') {
    const text = value.trim();
    if (DECIMAL_TEXT.test(text)) return Number(text);
  }
  return NaN;
}
