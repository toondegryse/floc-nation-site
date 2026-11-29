/**
 * Refractometer maths for the Floc Nation refractometer calculator (T33).
 *
 * Pure functions only: no DOM code. The formulas follow "Refractometer
 * reference" in PROJECT.md. ABV and apparent attenuation come from abv.js,
 * so both calculators give the same figures for the same gravities.
 * Nothing is rounded here. The page rounds for display.
 *
 * A refractometer reads Brix. Each reading is divided by the wort correction
 * factor (1.04 unless the brewer changes it) before it goes into a formula.
 * Before fermentation the corrected Brix converts straight to a gravity.
 * Once there is alcohol in the beer, the final gravity comes from both
 * readings (Terrill's cubic), because alcohol bends light too.
 *
 * Bad input throws a RefractometerInputError (a RangeError). Its message is
 * plain English and can be shown next to the field as is. Its `field` names
 * the input it is about ('originalBrix', 'finalBrix' or 'correctionFactor'),
 * and its `code` says what is wrong (see ERROR_CODES), so a page in another
 * language can word it.
 *
 * Every input has a lower and an upper limit (ORIGINAL_BRIX_RANGE,
 * FINAL_BRIX_RANGE, CORRECTION_FACTOR_RANGE). Within them every result is a
 * plain, finite number, or one of the two errors for a final gravity the
 * cubic can't sensibly give ('fg-too-low', 'fg-above-og').
 *
 * Inputs accept a number or the raw string from a form field. Pass the raw
 * string (input.value) so an empty field is handled as blank rather than as
 * "... must be a number."
 * Text must be a plain decimal number: digits with an optional sign and an
 * optional point, such as "12.5", ".5" or "6". Anything else is a typo, not
 * a number, and gets "... must be a number.": hex, binary and octal ("0x14",
 * "0b1", "0o24"), exponents ("1.25e1"), thousands commas ("1,000"), decimal
 * commas ("12,5"), and Thai, Arabic-Indic or full-width digits. These are
 * the same rules as abv.js.
 */

import { abvPercent, attenuationPercent } from './abv.js';

/**
 * Original Brix the calculator takes: more than min, at most max.
 * min itself is not allowed: 0 Brix is plain water, and attenuation divides
 * by OG − 1. A figure so small (under about 0.00000000000003) that its
 * gravity would work out at exactly 1 counts as 0 too.
 */
export const ORIGINAL_BRIX_RANGE = Object.freeze({ min: 0, max: 40 });

/** Final Brix the calculator takes, inclusive at both ends. */
export const FINAL_BRIX_RANGE = Object.freeze({ min: 0, max: 40 });

/** Wort correction factor the calculator takes, inclusive at both ends. */
export const CORRECTION_FACTOR_RANGE = Object.freeze({ min: 1.0, max: 1.1 });

/** Wort correction factor unless the brewer gives one. */
export const DEFAULT_CORRECTION_FACTOR = 1.04;

/**
 * A Brix field holding a figure in this range (inclusive) most likely holds
 * a gravity reading, such as 1.050. It gets its own message ('gravity').
 */
export const GRAVITY_LOOKALIKE_RANGE = Object.freeze({ min: 0.98, max: 1.2 });

/**
 * The lowest final gravity the calculator gives. Terrill's cubic goes below
 * it when the final Brix is very low for the original Brix ('fg-too-low').
 * The same as the lowest final gravity abv.js takes.
 */
export const MIN_FINAL_GRAVITY = 0.98;

/**
 * What can be wrong with an input, as RefractometerInputError.code:
 *   empty           nothing typed in a Brix reading that is needed
 *   not-number      not a plain decimal number
 *   gravity         a Brix field holds a gravity reading (GRAVITY_LOOKALIKE_RANGE)
 *   out-of-range    outside ORIGINAL_BRIX_RANGE, FINAL_BRIX_RANGE or
 *                   CORRECTION_FACTOR_RANGE
 *   above-original  final Brix higher than the original Brix
 *   fg-too-low      the readings give a final gravity below MIN_FINAL_GRAVITY
 *   fg-above-og     the readings give a final gravity above the starting gravity
 */
export const ERROR_CODES = Object.freeze([
  'empty', 'not-number', 'gravity', 'out-of-range', 'above-original', 'fg-too-low', 'fg-above-og',
]);

/**
 * Error for input the calculator can't use.
 *
 * `values` holds the figures in the message, as the text the message shows,
 * so a page in another language can put them in its own words:
 *   out-of-range    { min, max }: { min: '0', max: '40' } for a Brix reading,
 *                   { min: '1.00', max: '1.10' } for the correction factor
 *   fg-too-low      { min: '0.980' }
 *   any other code  {}
 */
export class RefractometerInputError extends RangeError {
  /**
   * @param {string} message Plain-English message, fine to show on the page.
   * @param {string} field   The input it is about, e.g. 'finalBrix'.
   * @param {string} code    What is wrong, one of ERROR_CODES.
   * @param {Object<string, string>} [values] The figures in the message.
   */
  constructor(message, field, code, values = {}) {
    super(message);
    this.name = 'RefractometerInputError';
    this.field = field;
    this.code = code;
    this.values = Object.freeze({ ...values });
  }
}

/**
 * Gravity from a Brix reading taken before fermentation:
 * SG = 1 + B ÷ (258.6 − (B ÷ 258.2 × 227.1)), where B = reading ÷ factor.
 * Checks its inputs like calculateRefractometer() with no final reading.
 * @param {number|string} brix Original Brix as read, e.g. '12.5'. More than 0, at most 40.
 * @param {number|string|null} [correctionFactor=1.04] Wort correction factor,
 *   1.00 to 1.10. Left out, null or blank: 1.04.
 * @returns {number} The gravity, e.g. 1.0485 for 12.5 Brix at 1.04.
 */
export function brixToGravity(brix, correctionFactor) {
  return calculateRefractometer({ originalBrix: brix, correctionFactor }).og;
}

/**
 * Final gravity once alcohol is present, from Terrill's cubic:
 * FG = 1.0000 − 0.0044993·Bo + 0.011774·Bf + 0.00027581·Bo²
 *      − 0.0012717·Bf² − 0.0000072800·Bo³ + 0.000063293·Bf³,
 * where Bo and Bf are the original and final Brix readings, each ÷ the factor.
 * Checks its inputs like calculateRefractometer(), and the final Brix is
 * needed here ('empty' when it is blank).
 * @param {number|string} originalBrix Original Brix as read, e.g. '12.5'. More than 0, at most 40.
 * @param {number|string} finalBrix Final Brix as read, e.g. '6.5'. 0 to 40, and not above originalBrix.
 * @param {number|string|null} [correctionFactor=1.04] Wort correction factor,
 *   1.00 to 1.10. Left out, null or blank: 1.04.
 * @returns {number} The final gravity, from MIN_FINAL_GRAVITY up to the starting gravity.
 */
export function finalGravity(originalBrix, finalBrix, correctionFactor) {
  if (isBlank(finalBrix)) {
    throw new RefractometerInputError(INPUTS.finalBrix.enter, 'finalBrix', 'empty');
  }
  return calculateRefractometer({ originalBrix, finalBrix, correctionFactor }).fg;
}

/**
 * Everything the refractometer page shows, in one call. Pass the raw field
 * values. With no final Brix the readings are from before fermentation, and
 * only the starting gravity comes back.
 *
 * Checks the inputs in this order and throws a RefractometerInputError for
 * the first problem it finds:
 *   1. originalBrix: empty, not a number, a gravity, out of range
 *   2. finalBrix (blank is fine: before fermentation): not a number, a
 *      gravity, out of range, then above originalBrix as typed
 *      ('above-original')
 *   3. correctionFactor (blank is fine: 1.04): not a number, out of range
 *   4. the final gravity from the cubic below MIN_FINAL_GRAVITY
 *      ('fg-too-low', on finalBrix)
 *   5. the final gravity from the cubic above the starting gravity
 *      ('fg-above-og', on finalBrix). Equal readings can get here: the
 *      cubic is made for fermented beer.
 * Steps 4 and 5 only run with a final Brix.
 *
 * To mark every bad field at once, the page can swap each field it gets an
 * error for with a stand-in value and call again (as calculator.js does for
 * calculatePriming). Stand-ins that can't clash with any good field:
 * originalBrix ORIGINAL_BRIX_RANGE.max (no final Brix is above it),
 * finalBrix '' (no final reading, so steps 4 and 5 don't run) and
 * correctionFactor '' (1.04). Steps 4 and 5 work on all three fields
 * together, so a stand-in for another field can bring them about: show a
 * 'fg-too-low' or 'fg-above-og' error only when no other field is marked.
 *
 * @param {object} inputs
 * @param {number|string} inputs.originalBrix Brix read before fermentation,
 *   e.g. '12.5'. More than 0, at most 40.
 * @param {number|string|null} [inputs.finalBrix] Brix read once the beer has
 *   fermented, e.g. '6.5'. 0 to 40, and not above originalBrix. Left out,
 *   null or blank: before fermentation.
 * @param {number|string|null} [inputs.correctionFactor=1.04] Wort correction
 *   factor, 1.00 to 1.10. Left out, null or blank: 1.04.
 * @returns {{
 *   og: number,
 *   fg: number|null,
 *   abvPercent: number|null,
 *   attenuationPercent: number|null
 * }} og is the starting gravity, more than 1. With a final Brix, fg is the
 *    final gravity (from MIN_FINAL_GRAVITY up to og), and abvPercent and
 *    attenuationPercent come from og and fg with abv.js's formulas: both 0
 *    when fg equals og, never negative. With no final Brix, fg, abvPercent
 *    and attenuationPercent are null.
 */
export function calculateRefractometer(inputs) {
  const { originalBrix, finalBrix, correctionFactor } = readInputs(inputs);
  const original = readBrix(originalBrix, 'originalBrix');
  const final = isBlank(finalBrix) ? null : readBrix(finalBrix, 'finalBrix');
  if (final !== null && final > original) {
    throw new RefractometerInputError("Final Brix can't be higher than the original Brix.", 'finalBrix', 'above-original');
  }
  const factor = readCorrectionFactor(correctionFactor);

  const bo = original / factor;
  const og = gravityFrom(bo);
  if (final === null) {
    return { og, fg: null, abvPercent: null, attenuationPercent: null };
  }

  const fg = terrillFrom(bo, final / factor);
  if (fg < MIN_FINAL_GRAVITY) {
    const min = MIN_FINAL_GRAVITY.toFixed(3);
    throw new RefractometerInputError(
      `These readings give a final gravity below ${min}. Check both Brix readings.`,
      'finalBrix',
      'fg-too-low',
      { min },
    );
  }
  if (fg > og) {
    throw new RefractometerInputError(
      'These readings give a final gravity above the starting gravity. Check both Brix readings.',
      'finalBrix',
      'fg-above-og',
    );
  }

  return { og, fg, abvPercent: abvPercent(og, fg), attenuationPercent: attenuationPercent(og, fg) };
}

// ---------------------------------------------------------------------------
// Formulas (not exported; they take Brix already divided by the factor)
// ---------------------------------------------------------------------------

/** SG from PROJECT.md. The divisor stays above 223 for B up to 40, so never 0. */
function gravityFrom(b) {
  return 1 + b / (258.6 - (b / 258.2) * 227.1);
}

/** Terrill's cubic from PROJECT.md. */
function terrillFrom(bo, bf) {
  return 1.0
    - 0.0044993 * bo
    + 0.011774 * bf
    + 0.00027581 * bo * bo
    - 0.0012717 * bf * bf
    - 0.0000072800 * bo * bo * bo
    + 0.000063293 * bf * bf * bf;
}

// ---------------------------------------------------------------------------
// Input checks (not exported)
// ---------------------------------------------------------------------------

/**
 * More than min (not min itself), at most max, and with a gravity of more
 * than 1 at the highest factor. Brix ÷ factor and the gravity formula never
 * go down as the Brix goes up or the factor goes down, so every factor in
 * CORRECTION_FACTOR_RANGE then gives a gravity of more than 1 too.
 */
const ORIGINAL_LIMITS = {
  fits: (b) => b > ORIGINAL_BRIX_RANGE.min && b <= ORIGINAL_BRIX_RANGE.max && gravityFrom(b / CORRECTION_FACTOR_RANGE.max) > 1,
  min: String(ORIGINAL_BRIX_RANGE.min),
  max: String(ORIGINAL_BRIX_RANGE.max),
  rangeText: (min, max) => `more than ${min} and at most ${max}`,
};

/** min to max, both included. */
const FINAL_LIMITS = {
  fits: (b) => b >= FINAL_BRIX_RANGE.min && b <= FINAL_BRIX_RANGE.max,
  min: String(FINAL_BRIX_RANGE.min),
  max: String(FINAL_BRIX_RANGE.max),
  rangeText: (min, max) => `between ${min} and ${max}`,
};

/** min to max, both included, written with 2 decimals like the default 1.04. */
const FACTOR_LIMITS = {
  fits: (k) => k >= CORRECTION_FACTOR_RANGE.min && k <= CORRECTION_FACTOR_RANGE.max,
  min: CORRECTION_FACTOR_RANGE.min.toFixed(2),
  max: CORRECTION_FACTOR_RANGE.max.toFixed(2),
  rangeText: (min, max) => `between ${min} and ${max}`,
};

// limits: the figures the input takes.
// example: added to "... must be a number" to show the way to write it.
const INPUTS = {
  originalBrix: {
    name: 'Original Brix',
    enter: 'Enter the original Brix reading, like 12.5.',
    example: ', like 12.5',
    limits: ORIGINAL_LIMITS,
  },
  finalBrix: {
    name: 'Final Brix',
    enter: 'Enter the final Brix reading, like 6.5.',
    example: ', like 6.5',
    limits: FINAL_LIMITS,
  },
  correctionFactor: {
    name: 'Correction factor',
    example: ', like 1.04',
    limits: FACTOR_LIMITS,
  },
};

const GRAVITY_HINT = 'That looks like a gravity reading. Enter the Brix figure, for example 12.5.';

function readInputs(inputs) {
  if (inputs === null || typeof inputs !== 'object') {
    throw new TypeError('Pass the calculator inputs as an object.');
  }
  return inputs;
}

/** A Brix reading, checked: 'empty' when it is blank, so call it for a reading that is needed. */
function readBrix(value, field) {
  if (isBlank(value)) {
    throw new RefractometerInputError(INPUTS[field].enter, field, 'empty');
  }
  const brix = readNumber(value, field);
  if (brix >= GRAVITY_LOOKALIKE_RANGE.min && brix <= GRAVITY_LOOKALIKE_RANGE.max) {
    throw new RefractometerInputError(GRAVITY_HINT, field, 'gravity');
  }
  return checkRange(brix, field);
}

/** The correction factor, checked: DEFAULT_CORRECTION_FACTOR when it is blank. */
function readCorrectionFactor(value) {
  if (isBlank(value)) return DEFAULT_CORRECTION_FACTOR;
  return checkRange(readNumber(value, 'correctionFactor'), 'correctionFactor');
}

/** n as it is, or an 'out-of-range' error when it is outside the input's limits. */
function checkRange(n, field) {
  if (!INPUTS[field].limits.fits(n)) throw rangeError(field);
  return n;
}

function rangeError(field) {
  const { name, limits } = INPUTS[field];
  const { min, max } = limits;
  return new RefractometerInputError(`${name} must be ${limits.rangeText(min, max)}.`, field, 'out-of-range', { min, max });
}

/** The input as a finite number, or a 'not-number' error. Call it on input that isn't blank. */
function readNumber(value, field) {
  const n = toNumber(value);
  if (!Number.isFinite(n)) {
    const { name, example } = INPUTS[field];
    throw new RefractometerInputError(`${name} must be a number${example}.`, field, 'not-number');
  }
  return n;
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

/** A number as is, plain decimal text as its value, anything else as NaN. */
function toNumber(value) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const text = value.trim();
    if (DECIMAL_TEXT.test(text)) return Number(text);
  }
  return NaN;
}
