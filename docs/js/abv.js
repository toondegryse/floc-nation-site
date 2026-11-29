/**
 * ABV maths for the Floc Nation ABV calculator.
 *
 * Pure functions only: no DOM code, no dependencies.
 * The formulas follow "ABV reference" in PROJECT.md.
 * Nothing is rounded here. The page rounds for display.
 *
 * Bad input throws an AbvInputError (a RangeError). Its message is plain
 * English and can be shown next to the field as is. Its `field` names the
 * input it is about ('og', 'fg', 'sampleTempC', 'calibrationTempC', or
 * 'reading' for correctGravity() on its own), and its `code` says what is
 * wrong (see ERROR_CODES), so a page in another language can word it.
 *
 * Every input has a lower and an upper limit (OG_RANGE, FG_RANGE,
 * TEMP_RANGE_C). Within them every result is a plain, finite number.
 *
 * Inputs accept a number or the raw string from a form field. Pass the raw
 * string (input.value) so an empty field gets an "Enter ..." message rather
 * than "... must be a number."
 * Text must be a plain decimal number: digits with an optional sign and an
 * optional point, such as "1.050", ".990" or "20". Anything else is a typo,
 * not a number, and gets "... must be a number.": hex, binary and octal
 * ("0x14", "0b1", "0o24"), exponents ("1.05e0"), thousands commas ("1,050")
 * and decimal commas ("1,05"). (priming.js also takes exponents; this module
 * doesn't, because nobody writes a gravity or a temperature that way.)
 */

/** ABV % for each point of gravity drop: ABV % = (OG − FG) × ABV_FACTOR. */
export const ABV_FACTOR = 131.25;

/**
 * Starting gravity (OG) the calculator takes: more than min, at most max.
 * min itself is not allowed: 1.000 is plain water, and attenuation divides
 * by OG − 1.
 */
export const OG_RANGE = Object.freeze({ min: 1.0, max: 1.2 });

/** Final gravity (FG) the calculator takes, inclusive at both ends. */
export const FG_RANGE = Object.freeze({ min: 0.98, max: 1.2 });

/**
 * A gravity typed as a figure in this range (inclusive) is in gravity
 * points, such as 1050 for 1.050. It gets its own message ('points'),
 * which gives the figure written the right way.
 */
export const GRAVITY_POINTS_RANGE = Object.freeze({ min: 980, max: 1200 });

/** Sample and calibration temperatures the calculator takes, in °C (inclusive). */
export const TEMP_RANGE_C = Object.freeze({ min: 0, max: 40 });

/** Temperature the hydrometer is calibrated at unless the brewer gives one, in °C. */
export const DEFAULT_CALIBRATION_C = 20;

/**
 * What can be wrong with an input, as AbvInputError.code:
 *   empty              nothing typed in a gravity reading
 *   not-number         not a plain decimal number
 *   points             gravity typed in points (1050, not 1.050)
 *   out-of-range       outside OG_RANGE, FG_RANGE or TEMP_RANGE_C
 *   above-og           final gravity higher than the starting gravity
 *   corrected-too-low  starting gravity at 1.000 or less once the
 *                      temperature correction is applied
 */
export const ERROR_CODES = Object.freeze([
  'empty', 'not-number', 'points', 'out-of-range', 'above-og', 'corrected-too-low',
]);

/**
 * Error for input the calculator can't use.
 *
 * `values` holds the figures in the message, as the text the message shows,
 * so a page in another language can put them in its own words:
 *   points             { gravity: '1.050', points: '1050' }
 *   out-of-range       { min, max }, e.g. { min: '0.980', max: '1.200' }
 *                      or { min: '0', max: '40' } for a temperature
 *   corrected-too-low  { min: '1.000' }
 *   any other code     {}
 */
export class AbvInputError extends RangeError {
  /**
   * @param {string} message Plain-English message, fine to show on the page.
   * @param {string} field   The input it is about, e.g. 'fg'.
   * @param {string} code    What is wrong, one of ERROR_CODES.
   * @param {Object<string, string>} [values] The figures in the message.
   */
  constructor(message, field, code, values = {}) {
    super(message);
    this.name = 'AbvInputError';
    this.field = field;
    this.code = code;
    this.values = Object.freeze({ ...values });
  }
}

/**
 * ABV from two readings: (OG − FG) × 131.25.
 * Takes readings as typed. For readings that need a temperature correction,
 * use calculateAbv(), which corrects them first.
 * @param {number|string} og Starting gravity, e.g. 1.050. More than 1.000, at most 1.200.
 * @param {number|string} fg Final gravity, e.g. 1.010. 0.980 to 1.200, and not above og.
 * @returns {number} ABV in %. 0 when the readings are equal.
 */
export function abvPercent(og, fg) {
  const { ogSg, fgSg } = readReadings(og, fg);
  return abvFrom(ogSg, fgSg);
}

/**
 * Apparent attenuation from two readings: (OG − FG) ÷ (OG − 1) × 100.
 * Takes readings as typed. For readings that need a temperature correction,
 * use calculateAbv(), which corrects them first.
 * @param {number|string} og Starting gravity, e.g. 1.050. More than 1.000, at most 1.200.
 * @param {number|string} fg Final gravity, e.g. 1.010. 0.980 to 1.200, and not above og.
 * @returns {number} Apparent attenuation in %. 0 when the readings are
 *   equal. Above 100 when fg is below 1.000 (alcohol is lighter than water).
 */
export function attenuationPercent(og, fg) {
  const { ogSg, fgSg } = readReadings(og, fg);
  return attenuationFrom(ogSg, fgSg);
}

/**
 * A hydrometer reading corrected for the temperature of the sample:
 * reading × k(sample) ÷ k(calibration), with both temperatures in °F and
 * k(F) = 1.00130346 − 0.000134722124·F + 0.00000204052596·F²
 *        − 0.00000000232820948·F³.
 * A warm sample reads low, so its reading goes up; a cold one goes down.
 * @param {number|string} reading Gravity as read, 0.980 to 1.200.
 * @param {number|string|null} [sampleTempC] Temperature of the sample in °C,
 *   0 to 40. Left out, null or blank: no correction, the reading as it is.
 * @param {number|string|null} [calibrationTempC=20] Temperature the
 *   hydrometer is calibrated at in °C, 0 to 40. Left out, null or blank: 20 °C.
 * @returns {number} The corrected gravity.
 */
export function correctGravity(reading, sampleTempC, calibrationTempC) {
  const sg = readGravity(reading, 'reading');
  return sg * readCorrection(sampleTempC, calibrationTempC).factor;
}

/**
 * Everything the ABV page shows, in one call. Pass the raw field values.
 *
 * Checks the inputs in this order and throws an AbvInputError for the first
 * problem it finds:
 *   1. og: empty, not a number, in points, out of range
 *   2. fg: the same, then above og ('above-og')
 *   3. sampleTempC: not a number, out of range (blank is fine: no correction)
 *   4. calibrationTempC: the same (blank is fine: 20 °C). It is checked even
 *      when there is no sample temperature, so a bad figure is never left
 *      on the page unmarked.
 *   5. og once corrected: 1.000 or less ('corrected-too-low', on og). Only a
 *      starting gravity below about 1.008, read colder than the hydrometer's
 *      calibration temperature, can get here.
 * The correction multiplies both readings by the same figure, so it never
 * changes which one is higher: step 2 gives the same answer before and
 * after it.
 *
 * To mark every bad field at once, the page can swap each field it gets an
 * error for with a stand-in value and call again (as calculator.js does for
 * calculatePriming). Stand-ins that can't clash with any good field:
 * og OG_RANGE.max (no fg is above it), fg 1.000 (no og is at or below it),
 * sampleTempC '' and calibrationTempC DEFAULT_CALIBRATION_C.
 *
 * @param {object} inputs
 * @param {number|string} inputs.og Starting gravity as read, e.g. '1.050'. More than 1.000, at most 1.200.
 * @param {number|string} inputs.fg Final gravity as read, e.g. '1.010'. 0.980 to 1.200, and not above og.
 * @param {number|string|null} [inputs.sampleTempC] Temperature both samples
 *   were read at, in °C, 0 to 40. Left out, null or blank: no correction.
 * @param {number|string|null} [inputs.calibrationTempC=20] Temperature the
 *   hydrometer is calibrated at, in °C, 0 to 40. Left out, null or blank: 20 °C.
 * @returns {{
 *   correctedOg: number,
 *   correctedFg: number,
 *   abvPercent: number,
 *   attenuationPercent: number,
 *   corrected: boolean
 * }} correctedOg and correctedFg are the readings after the temperature
 *    correction (exactly as typed when there is no sample temperature, or
 *    when it equals the calibration temperature). abvPercent and
 *    attenuationPercent come from the corrected readings: both 0 when the
 *    readings are equal, never negative. corrected is true when a sample
 *    temperature was given.
 */
export function calculateAbv(inputs) {
  const { og, fg, sampleTempC, calibrationTempC } = readInputs(inputs);
  const { ogSg, fgSg } = readReadings(og, fg);
  const { factor, corrected } = readCorrection(sampleTempC, calibrationTempC);

  const correctedOg = ogSg * factor;
  const correctedFg = fgSg * factor;
  if (!(correctedOg > OG_RANGE.min)) {
    const min = gravityText(OG_RANGE.min);
    throw new AbvInputError(
      `Starting gravity must be more than ${min} after the temperature correction.`,
      'og',
      'corrected-too-low',
      { min },
    );
  }

  return {
    correctedOg,
    correctedFg,
    abvPercent: abvFrom(correctedOg, correctedFg),
    attenuationPercent: attenuationFrom(correctedOg, correctedFg),
    corrected,
  };
}

// ---------------------------------------------------------------------------
// Formulas (not exported; they take readings that are already checked)
// ---------------------------------------------------------------------------

function abvFrom(og, fg) {
  return (og - fg) * ABV_FACTOR;
}

function attenuationFrom(og, fg) {
  return ((og - fg) / (og - 1)) * 100;
}

/** k(F) from PROJECT.md. Between about 0.999 and 1.007 from 0 to 40 °C, so never 0. */
function hydrometerK(f) {
  return 1.00130346 - 0.000134722124 * f + 0.00000204052596 * f * f - 0.00000000232820948 * f * f * f;
}

function celsiusToFahrenheit(c) {
  return (c * 9) / 5 + 32;
}

// ---------------------------------------------------------------------------
// Input checks (not exported)
// ---------------------------------------------------------------------------

/** A gravity as text for messages, e.g. 1 as '1.000'. */
function gravityText(sg) {
  return sg.toFixed(3);
}

/** More than min (not min itself), at most max. */
const OG_LIMITS = {
  fits: (sg) => sg > OG_RANGE.min && sg <= OG_RANGE.max,
  min: gravityText(OG_RANGE.min),
  max: gravityText(OG_RANGE.max),
  rangeText: (min, max) => `more than ${min} and at most ${max}`,
};

/** min to max, both included. */
const FG_LIMITS = {
  fits: (sg) => sg >= FG_RANGE.min && sg <= FG_RANGE.max,
  min: gravityText(FG_RANGE.min),
  max: gravityText(FG_RANGE.max),
  rangeText: (min, max) => `between ${min} and ${max}`,
};

/** min to max °C, both included. */
const TEMP_LIMITS = {
  fits: (c) => c >= TEMP_RANGE_C.min && c <= TEMP_RANGE_C.max,
  min: String(TEMP_RANGE_C.min),
  max: String(TEMP_RANGE_C.max),
  rangeText: (min, max) => `between ${min} and ${max} °C`,
};

// limits: the figures the input takes. 'reading' (correctGravity on its own)
// takes any reading: FG_RANGE holds every OG and every FG.
// example: added to "... must be a number" to show the way to write it.
const INPUTS = {
  og: {
    name: 'Starting gravity',
    enter: 'Enter the starting gravity, like 1.050.',
    example: ', like 1.050',
    limits: OG_LIMITS,
  },
  fg: {
    name: 'Final gravity',
    enter: 'Enter the final gravity, like 1.010.',
    example: ', like 1.010',
    limits: FG_LIMITS,
  },
  reading: {
    name: 'Gravity reading',
    enter: 'Enter the gravity reading, like 1.050.',
    example: ', like 1.050',
    limits: FG_LIMITS,
  },
  sampleTempC: { name: 'Sample temperature', example: '', limits: TEMP_LIMITS },
  calibrationTempC: { name: 'Calibration temperature', example: '', limits: TEMP_LIMITS },
};

function readInputs(inputs) {
  if (inputs === null || typeof inputs !== 'object') {
    throw new TypeError('Pass the calculator inputs as an object.');
  }
  return inputs;
}

/** Both readings, checked, with fg not above og. */
function readReadings(og, fg) {
  const ogSg = readGravity(og, 'og');
  const fgSg = readGravity(fg, 'fg');
  if (fgSg > ogSg) {
    throw new AbvInputError("Final gravity can't be higher than the starting gravity.", 'fg', 'above-og');
  }
  return { ogSg, fgSg };
}

/**
 * The figure both readings are multiplied by, k(sample) ÷ k(calibration),
 * and whether there is a sample temperature at all. With none, or with the
 * sample at the calibration temperature, the figure is exactly 1.
 */
function readCorrection(sampleTempC, calibrationTempC) {
  const sample = isBlank(sampleTempC) ? null : readTempC(sampleTempC, 'sampleTempC');
  const calibration = isBlank(calibrationTempC)
    ? DEFAULT_CALIBRATION_C
    : readTempC(calibrationTempC, 'calibrationTempC');
  if (sample === null) return { factor: 1, corrected: false };
  const factor =
    hydrometerK(celsiusToFahrenheit(sample)) / hydrometerK(celsiusToFahrenheit(calibration));
  return { factor, corrected: true };
}

function readGravity(value, field) {
  if (isBlank(value)) {
    throw new AbvInputError(INPUTS[field].enter, field, 'empty');
  }
  const sg = readNumber(value, field);
  if (sg >= GRAVITY_POINTS_RANGE.min && sg <= GRAVITY_POINTS_RANGE.max) {
    // Rounded to a whole point first, so 1012.5 is 1.013 (not the 1.012 that
    // 1.0125.toFixed(3) gives). The figure they typed is given as a number,
    // not as the text: plain digits in this range (String() only writes
    // exponents below 0.000001 or from 1e21), and never a long pasted text.
    const gravity = gravityText(Math.round(sg) / 1000);
    const points = String(sg);
    throw new AbvInputError(`Write gravity as ${gravity}, not ${points}.`, field, 'points', { gravity, points });
  }
  return checkRange(sg, field);
}

function readTempC(value, field) {
  return checkRange(readNumber(value, field), field);
}

/** n as it is, or an 'out-of-range' error when it is outside the input's limits. */
function checkRange(n, field) {
  const { name, limits } = INPUTS[field];
  if (!limits.fits(n)) {
    const { min, max } = limits;
    throw new AbvInputError(`${name} must be ${limits.rangeText(min, max)}.`, field, 'out-of-range', { min, max });
  }
  return n;
}

/** The input as a finite number, or a 'not-number' error. Call it on input that isn't blank. */
function readNumber(value, field) {
  const n = toNumber(value);
  if (!Number.isFinite(n)) {
    const { name, example } = INPUTS[field];
    throw new AbvInputError(`${name} must be a number${example}.`, field, 'not-number');
  }
  return n;
}

function isBlank(value) {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

// Plain decimal text: an optional sign, then digits with an optional point.
// No exponent. Number() alone would also read "0x14", "0b10100", "0o24" and
// "2e1" as 20. Digits after the point only count when the point is there, so
// a long run of digits has one way to match and a failed check stays linear
// in its length.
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
