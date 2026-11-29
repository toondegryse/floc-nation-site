/**
 * Page wiring for the priming-sugar calculator (docs/calculator.html).
 *
 * Two parts:
 *   1. computeView(rawValues): pure, no DOM. It takes the raw field values
 *      and returns exactly what the page shows. Node can import it for tests.
 *   2. initPage(document): the DOM code. It runs only in a browser.
 *
 * The maths and the input checks live in priming.js, the style guide
 * text in styles.js, and the words this file writes in i18n.js. This file
 * reads the fields, rounds the numbers for display and decides what to show.
 *
 * Languages: the page's <html lang> picks English or Thai. computeView()
 * takes the language as options.lang ('en' when left out). The numbers are
 * the same in both languages; only the words change.
 *
 * Screen readers: the visible results are not a live region, so they are
 * not re-read on every key press. A short line goes into a hidden live
 * region (#result-announce) instead, ANNOUNCE_DELAY_MS after the brewer
 * stops typing, and only when there is something new to say. announcement()
 * (pure) works out the line.
 *
 * Settings in the address (T27): the settings live in the part of the
 * address after #, so a calculation can be bookmarked or shared. See
 * "Settings in the address" below for the format. Copy link copies that
 * address; Print bottling card prints the page as one card (site.css,
 * @media print). Nothing is stored on the device and nothing is sent.
 */

import {
  calculatePriming,
  PrimingInputError,
  STYLE_PRESETS,
  SUGAR_FACTORS,
  BOTTLE_SIZES_ML,
  DEFAULT_BOTTLE_ML,
  HIGH_PRESSURE_VOLS,
  MAX_BOTTLE_ML,
  MAX_LITRES,
  MAX_TARGET_VOLS,
  TEMP_RANGE_C,
} from './priming.js';
import { guideForStyle } from './styles.js';
import { fill, langOf, textFor } from './i18n.js';

// ---------------------------------------------------------------------------
// Page constants
// ---------------------------------------------------------------------------

/** Value of the "Custom size" option in the bottle size list. */
export const CUSTOM_BOTTLE = 'custom';

/** Beer style picked when the page opens. */
export const DEFAULT_STYLE_ID = 'american-ale-ipa';

/** Safety notes in English, worded exactly as in PROJECT.md. */
export const NOTES = textFor('en').notes;

/**
 * What the fields hold when the page opens. computeView() also uses these
 * for any key it is not given.
 */
export const DEFAULT_VALUES = Object.freeze({
  litres: '',
  bottleSize: String(DEFAULT_BOTTLE_ML),
  customBottleMl: '',
  style: DEFAULT_STYLE_ID,
  targetVols: targetForStyle(DEFAULT_STYLE_ID),
  tempC: '',
  sugar: 'dextrose',
});

/** Fields the brewer types into, in page order. */
const TEXT_FIELDS = Object.freeze(['litres', 'customBottleMl', 'targetVols', 'tempC']);

/** Fields that can carry an error message on the page. */
const ERROR_FIELDS = Object.freeze(['litres', 'bottleSize', 'customBottleMl', 'targetVols', 'tempC', 'sugar']);

/**
 * Stand-in values used while checking the other fields, so each bad field
 * gets its own message. The batch is the largest the calculator takes, so
 * no bottle the calculator takes can be bigger.
 */
const STAND_INS = Object.freeze({
  litres: MAX_LITRES,
  tempC: (TEMP_RANGE_C.min + TEMP_RANGE_C.max) / 2,
  targetVols: 2.4,
  bottleMl: DEFAULT_BOTTLE_ML,
  sugar: 'dextrose',
});

/** The {min} and {max} in each field's range and limit messages (i18n.js). */
const FIELD_LIMITS = Object.freeze({
  tempC: TEMP_RANGE_C,
  litres: Object.freeze({ max: MAX_LITRES }),
  targetVols: Object.freeze({ max: MAX_TARGET_VOLS }),
  bottleMl: Object.freeze({ max: MAX_BOTTLE_ML }),
});

/**
 * How long the page waits after the last key press or pick before the
 * screen-reader line is read out, in ms. Each key press starts the wait
 * again, so typing "20" reads out once, not after each key.
 */
export const ANNOUNCE_DELAY_MS = 1000;

/**
 * toFixed() writes numbers of 1e21 and up in exponent form ("1e+21"), so a
 * figure on the page must be finite and below this. The limits in
 * priming.js keep every figure far below it (under 400,000 g).
 */
const PLAIN_FIGURE_LIMIT = 1e21;

// ---------------------------------------------------------------------------
// Pure part
// ---------------------------------------------------------------------------

/**
 * The target CO2 a style fills in, as text for the target field.
 * @param {string} styleId An id from STYLE_PRESETS.
 * @returns {string|null} e.g. '2.4', or null for Custom or an unknown id.
 */
export function targetForStyle(styleId) {
  const preset = findStyle(styleId);
  return preset && preset.default !== null ? formatVols(preset.default) : null;
}

/** Label of the guide's first line for a style with a range (English). */
export const GUIDE_RANGE_LABEL = textFor('en').guideRangeLabel;

/** Label of the line Custom gets with the usual figures (English). */
export const GUIDE_TYPICAL_LABEL = textFor('en').typicalLabel;

/**
 * The lines of the style guide shown under the style menu.
 *
 * A style with a range leads with "Usual range: <min> to <max> volumes.",
 * built from STYLE_PRESETS, followed on the same line by how it should feel
 * in the glass (styles.js). Its other lines follow. Custom has no range, so
 * it shows its own lines, with a "Typical beers" line after the first one.
 * That line's figures come from STYLE_PRESETS too.
 *
 * @param {string} styleId An id from STYLE_PRESETS.
 * @param {'en'|'th'} [lang='en'] Language of the page.
 * @returns {{ points: ReadonlyArray<{ label: string, text: string }> }|null}
 *   One { label, text } per line, shown as "label: text", or null for an
 *   unknown id.
 */
export function styleGuideView(styleId, lang = 'en') {
  const t = textFor(lang);
  const guide = guideForStyle(styleId, lang);
  const preset = findStyle(styleId);
  if (!guide || !preset) return null;
  if (!hasRange(preset)) {
    const [first, ...rest] = guide.points;
    const typical = { label: t.typicalLabel, text: typicalText(lang) };
    return { points: first ? [first, typical, ...rest] : [typical] };
  }
  const rangeLine = fill(t.guideRangeLine, { range: rangeText(preset, lang) });
  return {
    points: [{ label: t.guideRangeLabel, text: [rangeLine, guide.feel].filter(Boolean).join(' ') }, ...guide.points],
  };
}

/**
 * The words for an input error, in the page's language.
 *
 * Limits are filled in as plain digits (10000, not 10,000), the way the
 * fields take them, so a brewer can type the figure the message gives.
 *
 * @param {PrimingInputError} err From priming.js.
 * @param {'en'|'th'} [lang='en']
 * @returns {string} English: the module's own message (i18n.js has no
 *   English error words). Thai: the message for the error's field and code
 *   from i18n.js, with the field's limits filled in, and a catch-all for any
 *   other error.
 */
export function errorMessage(err, lang = 'en') {
  const t = textFor(lang);
  const template = ownValue(t.errors, `${err.field}.${err.code}`) ?? t.errorFallback;
  if (typeof template !== 'string') return err.message;
  const limits = ownValue(FIELD_LIMITS, err.field) ?? {};
  const values = {};
  for (const key of ['min', 'max']) {
    if (typeof limits[key] === 'number') values[key] = plainNumber(limits[key]);
  }
  return fill(template, values);
}

/**
 * A style's name in the page's language.
 * @param {string} styleId An id from STYLE_PRESETS.
 * @param {'en'|'th'} [lang='en']
 * @returns {string|null} null for an unknown id.
 */
export function styleName(styleId, lang = 'en') {
  const preset = findStyle(styleId);
  if (!preset) return null;
  return (lang === 'th' ? ownValue(textFor('th').styleNames, preset.id) : null) ?? preset.name;
}

/**
 * Everything the page shows for the given field values.
 *
 * @param {object} raw Raw field values, as strings from input.value.
 *   Missing keys take their DEFAULT_VALUES value.
 * @param {string} [raw.litres]         Beer volume in litres.
 * @param {string} [raw.bottleSize]     '330', '500', '620', '640' or 'custom'.
 * @param {string} [raw.customBottleMl] Bottle size in ml, used when bottleSize is 'custom'.
 * @param {string} [raw.style]          A STYLE_PRESETS id. Changes the target hint and the style guide.
 * @param {string} [raw.targetVols]     Target CO2 in volumes.
 * @param {string} [raw.tempC]          Highest temperature after fermentation, in °C.
 * @param {string} [raw.sugar]          'dextrose' or 'table'.
 * @param {object} [options]
 * @param {'en'|'th'} [options.lang='en'] Language of the words in the result.
 * @param {Set<string>|string[]} [options.touched] Text fields the brewer has
 *   typed in or left. An empty field that is not touched yet gets no error
 *   message; the results area asks for it instead. Leave this out to get
 *   every error message.
 * @returns {{
 *   hasResult: boolean,
 *   batchLabel: string,
 *   batchText: string,
 *   perBottleLabel: string,
 *   perBottleText: string,
 *   residualText: string,
 *   notes: string[],
 *   errors: Object<string, string>,
 *   prompt: string,
 *   targetHint: string,
 *   styleGuide: { points: ReadonlyArray<{ label: string, text: string }> }|null,
 *   showCustomBottle: boolean,
 *   result: object|null
 * }}
 *   batchText is grams to 1 decimal and perBottleText grams to 2 decimals,
 *   without the unit. Both are '' when there is no result, and never
 *   Infinity, NaN or in exponent form.
 *   notes holds the safety notes to show, word for word.
 *   errors maps a field (litres, bottleSize, customBottleMl, targetVols,
 *   tempC, sugar) to the message shown next to it.
 *   prompt is the line shown in the results area when there is no result:
 *   fix the marked fields, fill in the missing ones, or (with nothing to
 *   mark) check the numbers.
 *   styleGuide is styleGuideView() for the picked style: the lines shown
 *   under the style menu, or null (no guide shown) for an unknown style id.
 *   card is what the printed bottling card lists (T27), or null when there
 *   is no result: { litres, tempC, targetVols } as plain numbers without
 *   their unit (the page has the unit), and { style, bottle, sugar } as
 *   words, e.g. 'American ales and IPA', '330 ml', 'Dextrose'.
 *   result is what calculatePriming() returned, or null.
 */
export function computeView(raw = {}, options = {}) {
  const lang = options.lang === 'th' ? 'th' : 'en';
  const t = textFor(lang);
  const values = { ...DEFAULT_VALUES, ...definedOnly(raw) };
  const isTouched = touchedCheck(options.touched);
  const showCustomBottle = values.bottleSize === CUSTOM_BOTTLE;
  const bottleMl = showCustomBottle ? values.customBottleMl : values.bottleSize;

  const { result, fieldErrors } = runCalculator({
    litres: values.litres,
    tempC: values.tempC,
    targetVols: values.targetVols,
    bottleMl,
    sugar: values.sugar,
  });

  // Put each message on the page field it is about. Hold back "Enter ..."
  // messages for empty fields the brewer hasn't reached yet.
  const errors = {};
  const waiting = [];
  for (const [field, err] of Object.entries(fieldErrors)) {
    const key = field === 'bottleMl' ? (showCustomBottle ? 'customBottleMl' : 'bottleSize') : field;
    if (TEXT_FIELDS.includes(key) && isEmpty(values[key]) && !isTouched(key)) {
      waiting.push(key);
    } else {
      errors[key] = errorMessage(err, lang);
    }
  }

  let prompt = '';
  if (!result) {
    const missing = TEXT_FIELDS.filter((key) => waiting.includes(key));
    if (Object.keys(errors).length > 0) {
      prompt = t.promptFix;
    } else if (missing.length > 0) {
      prompt = fill(t.promptFill, { fields: joinList(missing.map((key) => t.fieldNames[key]), t) });
    } else {
      // No field to mark and none to fill in, yet no result: the module
      // could not work with the numbers (see runCalculator).
      prompt = t.promptCheck;
    }
  }

  const sugarName = ownValue(t.sugarNames, values.sugar) ?? t.sugarFallback;
  const notes = [];
  if (result?.highPressure) notes.push(t.notes.highPressure);
  if (result?.noSugarNeeded) notes.push(t.notes.noSugarNeeded);

  return {
    hasResult: result !== null,
    batchLabel: fill(t.batchLabel, { sugar: sugarName }),
    batchText: result ? fixed(result.batchGrams, 1) : '',
    perBottleLabel: result ? fill(t.perBottleLabel, { sugar: sugarName, ml: plainNumber(Number(bottleMl)) }) : '',
    perBottleText: result ? fixed(result.perBottleGrams, 2) : '',
    residualText: result ? fill(t.residual, { vols: fixed(result.residual, 2) }) : '',
    notes,
    errors,
    prompt,
    targetHint: targetHint(values.style, values.targetVols, !('targetVols' in fieldErrors), lang),
    styleGuide: styleGuideView(values.style, lang),
    showCustomBottle,
    card: result
      ? {
          litres: plainNumber(Number(values.litres)),
          tempC: plainNumber(Number(values.tempC)),
          style: styleName(values.style, lang) ?? '',
          targetVols: plainNumber(Number(values.targetVols)),
          bottle: fill(t.bottleOption, { ml: plainNumber(Number(bottleMl)) }),
          sugar: sugarName,
        }
      : null,
    result,
  };
}

/**
 * The short line a screen reader reads out once the brewer stops typing.
 * It says only what changed since the last line was worked out:
 *
 *   - Field errors that are new or worded differently, word for word, in
 *     page order. When a marked field was fixed and others are still
 *     marked, the "fix the marked fields" prompt.
 *   - With figures: "{batch} grams for the whole batch, {perBottle} grams
 *     per bottle.", plus the high-pressure note when it has just appeared.
 *     When no sugar is needed, only that note.
 *   - Otherwise the prompt in the results area (fill in, or check the numbers).
 *
 * The page writes the line into its live region only when it differs from
 * the line already there, so the same words are never read out twice in a row.
 *
 * @param {object} view computeView() for the page now.
 * @param {object|null} [before] computeView() when the last line was worked
 *   out (or when the page opened). null: nothing before.
 * @param {'en'|'th'} [lang='en'] Language of the page.
 * @returns {string} The line, or '' when there is nothing new to say.
 */
export function announcement(view, before = null, lang = 'en') {
  const t = textFor(lang);
  const errorsBefore = before?.errors ?? {};
  const marked = ERROR_FIELDS.filter((key) => hasOwn(view.errors, key));
  if (marked.length > 0) {
    const fresh = marked.filter((key) => ownValue(errorsBefore, key) !== view.errors[key]);
    if (fresh.length > 0) return fresh.map((key) => view.errors[key]).join(' ');
    const fixed = Object.keys(errorsBefore).some((key) => !hasOwn(view.errors, key));
    return fixed ? t.promptFix : '';
  }
  if (view.hasResult) {
    if (view.notes.includes(t.notes.noSugarNeeded)) return t.notes.noSugarNeeded;
    const line = fill(t.announceResult, { batch: view.batchText, perBottle: view.perBottleText });
    const newHighPressure =
      view.notes.includes(t.notes.highPressure) && !(before?.notes ?? []).includes(t.notes.highPressure);
    return newHighPressure ? `${line} ${t.notes.highPressure}` : line;
  }
  return view.prompt;
}

/**
 * Runs calculatePriming() and collects one error per bad field. The module
 * stops at the first bad field, so each bad field is swapped for a stand-in
 * and the call is tried again.
 *
 * The result is null unless every field is good and every figure can be
 * shown as plain digits. An input error about a value that is not a page
 * field (the bottle in litres, the batch sugar) ends the run with no result
 * instead of throwing, so the page never keeps old figures.
 */
function runCalculator(inputs) {
  const trial = { ...inputs };
  const fieldErrors = {};
  for (let i = 0; i <= Object.keys(STAND_INS).length; i += 1) {
    try {
      const result = calculatePriming(trial);
      const usable = Object.keys(fieldErrors).length === 0 && hasPlainFigures(result);
      return { result: usable ? result : null, fieldErrors };
    } catch (err) {
      if (!(err instanceof PrimingInputError)) throw err; // a bug, not bad input
      // Not a page field: there is nothing to mark, so stop with no result.
      if (!hasOwn(STAND_INS, err.field)) break;
      // A stand-in clashed with another field (a bottle bigger than a tiny
      // batch). The field already has its own message, so stop here.
      if (hasOwn(fieldErrors, err.field)) break;
      fieldErrors[err.field] = err;
      trial[err.field] = STAND_INS[err.field];
    }
  }
  return { result: null, fieldErrors };
}

/** True when every figure the page shows is finite and below PLAIN_FIGURE_LIMIT. */
function hasPlainFigures(result) {
  return [result.batchGrams, result.perBottleGrams, result.residual].every(
    (n) => Number.isFinite(n) && Math.abs(n) < PLAIN_FIGURE_LIMIT,
  );
}

function targetHint(styleId, targetRaw, targetIsValid, lang) {
  const t = textFor(lang);
  const preset = findStyle(styleId);
  if (!preset || !hasRange(preset)) return t.customTargetHint;
  const range = fill(t.targetHint, { style: styleName(preset.id, lang), range: rangeText(preset, lang) });
  const target = Number(targetRaw);
  const outside = targetIsValid && !isEmpty(targetRaw) && (target < preset.min || target > preset.max);
  return outside ? `${range} ${t.targetOutside}` : range;
}

/**
 * Custom's "Typical beers" line: the range most styles sit in (those that
 * stay at or under the high-pressure limit), and how high the highest goes.
 */
function typicalText(lang) {
  const ranged = STYLE_PRESETS.filter(hasRange);
  const usual = ranged.filter((p) => p.max <= HIGH_PRESSURE_VOLS);
  const highest = ranged.reduce((top, p) => (p.max > top.max ? p : top));
  return fill(textFor(lang).typicalText, {
    min: formatVols(Math.min(...usual.map((p) => p.min))),
    max: formatVols(Math.max(...usual.map((p) => p.max))),
    high: styleName(highest.id, lang),
    highMax: formatVols(highest.max),
  });
}

function findStyle(styleId) {
  return STYLE_PRESETS.find((preset) => preset.id === styleId) ?? null;
}

function hasRange(preset) {
  return preset.min !== null && preset.max !== null;
}

/** A preset's usual range, e.g. '3.3 to 4.5 volumes'. */
function rangeText(preset, lang = 'en') {
  return fill(textFor(lang).range, { min: formatVols(preset.min), max: formatVols(preset.max) });
}

function formatVols(vols) {
  return vols.toFixed(1);
}

/** Rounds for display. Adding 0 turns -0 into 0. */
function fixed(n, digits) {
  return (n + 0).toFixed(digits);
}

/**
 * A number as plain decimal text, never in exponent form. String() writes
 * numbers under 0.000001 as e.g. '1e-7'; this writes '0.0000001'. (String()
 * also uses exponents from 1e21 up, but MAX_BOTTLE_ML keeps bottle sizes far
 * below that.)
 */
function plainNumber(n) {
  const m = /^(\d)(?:\.(\d+))?e-(\d+)$/.exec(String(n));
  return m ? `0.${'0'.repeat(Number(m[3]) - 1)}${m[1]}${m[2] ?? ''}` : String(n);
}

function isEmpty(value) {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

function definedOnly(raw) {
  const out = {};
  if (raw && typeof raw === 'object') {
    for (const [key, value] of Object.entries(raw)) {
      if (value !== undefined) out[key] = value;
    }
  }
  return out;
}

function touchedCheck(touched) {
  if (touched === undefined || touched === null) return () => true;
  if (typeof touched.has === 'function') return (key) => touched.has(key);
  if (Array.isArray(touched)) return (key) => touched.includes(key);
  return (key) => Boolean(touched[key]);
}

function joinList(items, t) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(t.listSeparator)}${t.listLast}${items[items.length - 1]}`;
}

// The built-in hasOwn check needs iOS 15.4 or Chrome 93; this works on older phones too.
function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/** obj[key] if obj has key as its own property, otherwise undefined. */
function ownValue(obj, key) {
  return obj && typeof key === 'string' && hasOwn(obj, key) ? obj[key] : undefined;
}

// ---------------------------------------------------------------------------
// Settings in the address (T27), pure
// ---------------------------------------------------------------------------
//
// The settings live in the address after the #, the fragment. Browsers never
// send the fragment to a server, and nothing is stored on the device. The
// English and Thai pages read the same fragment.
//
//   calculator.html#l=20&t=20&s=american&v=2.4&b=330&sugar=dextrose
//   calculator.html#l=23&t=30&s=custom&v=3.5&b=custom&ml=750&sugar=table
//
//   l      beer volume in litres, as typed
//   t      highest temperature after fermentation in °C, as typed
//   s      beer style: british, stout, american, lager, wheat or custom
//   v      target CO2 in volumes, as typed
//   b      bottle size: 330, 500, 620, 640 or custom
//   ml     custom bottle size in ml, as typed (only with b=custom)
//   sugar  dextrose or table
//
// Writing (settingsFragment): the keys in that order, empty fields left out,
// values percent-encoded.
//
// Reading (readSettingsFragment) treats an odd address like bad typing, so
// it never breaks the page:
//   - Unknown keys are ignored. If a key comes twice, the first one counts.
//   - l, t, v and ml must be 1 to MAX_SETTING_LENGTH characters of
//     0-9 . , + - e E. They go into the field as they are, so 0, 45 or 2,4
//     shows the field's own error message, as if typed. Anything else
//     (letters, hex such as 0x14, script-looking text, very long text) is
//     left out, and the field keeps the value it opens with.
//   - s, b and sugar must be one of the values listed above (s also takes a
//     STYLE_PRESETS id), or the field keeps the value it opens with.
//   - A fragment longer than MAX_FRAGMENT_LENGTH is ignored as a whole, so
//     a value cut short can never be read as a different number.
//   - Fields the fragment leaves out keep the values they open with.

/** Key in the address for each field, in the order they are written. */
export const SETTINGS_KEYS = Object.freeze({
  litres: 'l',
  tempC: 't',
  style: 's',
  targetVols: 'v',
  bottleSize: 'b',
  customBottleMl: 'ml',
  sugar: 'sugar',
});

/** Short name in the address for each style in STYLE_PRESETS. */
export const STYLE_CODES = Object.freeze({
  'british-ales': 'british',
  'stout-porter': 'stout',
  'american-ale-ipa': 'american',
  'lager-pilsner': 'lager',
  wheat: 'wheat',
  custom: 'custom',
});

/** Longest number value the address takes, in characters. */
export const MAX_SETTING_LENGTH = 24;

/** Longest fragment the page reads, in characters (after the #). */
export const MAX_FRAGMENT_LENGTH = 1000;

/** Characters a number value in the address may have. */
const NUMBER_SETTING = /^[0-9.,+\-eE]+$/;

/** Field for each key in the address. A Map, so '__proto__' is just an unknown key. */
const FIELD_FOR_KEY = new Map(Object.entries(SETTINGS_KEYS).map(([fieldKey, key]) => [key, fieldKey]));

/** Style id for each short name in the address. */
const STYLE_FOR_CODE = new Map(Object.entries(STYLE_CODES).map(([id, code]) => [code, id]));

/**
 * The fragment for the given field values, without the #.
 * @param {object} raw Raw field values, as computeView() takes them. Missing
 *   keys take their DEFAULT_VALUES value.
 * @returns {string} e.g. 'l=20&t=20&s=american&v=2.4&b=330&sugar=dextrose'.
 *   A value the address can't hold (empty, too long, letters) is left out.
 */
export function settingsFragment(raw = {}) {
  const values = { ...DEFAULT_VALUES, ...definedOnly(raw) };
  const bottleSize = bottleSetting(values.bottleSize);
  const settings = {
    litres: numberSetting(values.litres),
    tempC: numberSetting(values.tempC),
    style: ownValue(STYLE_CODES, values.style) ?? null,
    targetVols: numberSetting(values.targetVols),
    bottleSize,
    customBottleMl: bottleSize === CUSTOM_BOTTLE ? numberSetting(values.customBottleMl) : null,
    sugar: sugarSetting(values.sugar),
  };
  return Object.entries(SETTINGS_KEYS)
    .filter(([fieldKey]) => settings[fieldKey] !== null)
    .map(([fieldKey, key]) => `${key}=${encodeURIComponent(settings[fieldKey])}`)
    .join('&');
}

/**
 * Reads the settings from a fragment. Never throws.
 * @param {string} hash location.hash, with or without the leading #.
 * @returns {{ found: boolean, values: object }}
 *   found is true when the fragment names at least one setting, even one
 *   with a value the page can't use (so '#main', the skip link, is not
 *   settings). values holds the fields to fill in, as raw field values
 *   (style as its STYLE_PRESETS id); fields left out keep their opening values.
 */
export function readSettingsFragment(hash) {
  const text = typeof hash === 'string' ? hash.replace(/^#/, '') : '';
  const values = {};
  let found = false;
  if (text.length > MAX_FRAGMENT_LENGTH) return { found, values };
  const seen = new Set();
  for (const part of text.split('&')) {
    const eq = part.indexOf('=');
    const fieldKey = FIELD_FOR_KEY.get(eq < 0 ? part : part.slice(0, eq));
    if (fieldKey === undefined) continue;
    found = true;
    if (seen.has(fieldKey)) continue;
    seen.add(fieldKey);
    const value = eq < 0 ? null : decodeSetting(part.slice(eq + 1));
    const setting = value === null ? null : readSetting(fieldKey, value);
    if (setting !== null) values[fieldKey] = setting;
  }
  if (values.bottleSize !== CUSTOM_BOTTLE) delete values.customBottleMl;
  return { found, values };
}

/**
 * An address with its fragment swapped for the given one.
 * @param {string} href e.g. 'th/calculator.html' or a full address.
 * @param {string} fragment Without the #. '' leaves the address with none.
 */
export function withFragment(href, fragment) {
  const base = String(href ?? '').split('#')[0];
  return fragment ? `${base}#${fragment}` : base;
}

/**
 * The address Copy link copies: the page address without any ?query (other
 * sites add trackers there), with the settings after the #.
 * @param {string} pageHref location.href.
 * @param {string} fragment settingsFragment() for the page now.
 */
export function shareLink(pageHref, fragment) {
  return withFragment(String(pageHref ?? '').split(/[?#]/)[0], fragment);
}

function readSetting(fieldKey, value) {
  if (fieldKey === 'style') return STYLE_FOR_CODE.get(value) ?? findStyle(value)?.id ?? null;
  if (fieldKey === 'bottleSize') return bottleSetting(value);
  if (fieldKey === 'sugar') return sugarSetting(value);
  return numberSetting(value);
}

/** Percent-decoded text, or null for text too long to be a setting or badly encoded. */
function decodeSetting(text) {
  if (text.length > MAX_SETTING_LENGTH * 3) return null; // '%2C' is three characters for one
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}

/** Number text the address can hold, trimmed, or null. */
function numberSetting(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  return text.length <= MAX_SETTING_LENGTH && NUMBER_SETTING.test(text) ? text : null;
}

function bottleSetting(value) {
  return value === CUSTOM_BOTTLE || BOTTLE_SIZES_ML.some((ml) => String(ml) === value) ? value : null;
}

function sugarSetting(value) {
  return typeof value === 'string' && hasOwn(SUGAR_FACTORS, value) ? value : null;
}

// ---------------------------------------------------------------------------
// DOM part (browser only)
// ---------------------------------------------------------------------------

/** Element ids on calculator.html for each field. */
const FIELD_IDS = Object.freeze({
  litres: 'litres',
  bottleSize: 'bottle-size',
  customBottleMl: 'custom-bottle-ml',
  style: 'style',
  targetVols: 'target-vols',
  tempC: 'temp-c',
  sugar: 'sugar',
});

/** Lines in the style guide panel on calculator.html (#style-guide-1 to -4). */
const GUIDE_SLOTS = 4;

/** Element ids on the printed bottling card for each computeView().card line (T27). */
const CARD_IDS = Object.freeze({
  litres: 'card-litres',
  tempC: 'card-temp-c',
  style: 'card-style',
  targetVols: 'card-target-vols',
  bottle: 'card-bottle',
  sugar: 'card-sugar',
});

/**
 * When the screen-reader line must say the same words again (Copy link
 * pressed twice), the live region is emptied first and the words go back in
 * after this many ms, so screen readers notice the change.
 */
export const REPEAT_DELAY_MS = 100;

function initPage(doc) {
  const byId = (id) => doc.getElementById(id);
  const field = (key) => byId(FIELD_IDS[key]);
  if (!field('litres')) return; // not the calculator page
  const lang = langOf(doc);
  const t = textFor(lang);

  const sugarRadios = Array.from(doc.querySelectorAll('input[type="radio"][name="sugar"]'));
  const controlsFor = (key) => (key === 'sugar' ? sugarRadios : [field(key)]);
  const out = {
    customBottle: byId('custom-bottle'),
    targetHint: byId('target-vols-hint'),
    prompt: byId('result-prompt'),
    noteHighPressure: byId('note-high-pressure'),
    noteNoSugar: byId('note-no-sugar'),
    values: byId('result-values'),
    batchLabel: byId('batch-label'),
    batchGrams: byId('batch-grams'),
    perBottleLabel: byId('per-bottle-label'),
    perBottleGrams: byId('per-bottle-grams'),
    residual: byId('result-residual'),
    announcer: byId('result-announce'),
    guide: byId('style-guide'),
    guideLines: Array.from({ length: GUIDE_SLOTS }, (_, i) => ({
      line: byId(`style-guide-${i + 1}`),
      label: byId(`style-guide-${i + 1}-label`),
      text: byId(`style-guide-${i + 1}-text`),
    })),
    card: byId('bottling-card'),
    cardLines: Object.entries(CARD_IDS).map(([key, id]) => ({ key, el: byId(id) })).filter((line) => line.el),
  };

  // Copy link, Print bottling card and what they show (T27). Any of these
  // can be missing; the calculator still works without them.
  const share = {
    block: byId('share'),
    copy: byId('copy-link'),
    print: byId('print-card'),
    unavailable: byId('share-unavailable'),
    status: byId('share-status'),
    fallback: byId('share-fallback'),
    link: byId('share-link'),
  };
  const shareButtons = [share.copy, share.print].filter(Boolean);
  const langLink = byId('lang-switch');
  const langBase = withFragment(langLink?.getAttribute('href') ?? '', '');

  // Lists come from priming.js, so the page and the maths always agree.
  const bottleSelect = field('bottleSize');
  for (const ml of BOTTLE_SIZES_ML) addOption(bottleSelect, String(ml), fill(t.bottleOption, { ml }));
  addOption(bottleSelect, CUSTOM_BOTTLE, t.customBottleOption);
  const styleSelect = field('style');
  for (const preset of STYLE_PRESETS) addOption(styleSelect, preset.id, styleName(preset.id, lang));

  bottleSelect.value = DEFAULT_VALUES.bottleSize;
  styleSelect.value = DEFAULT_VALUES.style;
  field('targetVols').value = DEFAULT_VALUES.targetVols;
  setText(out.noteHighPressure, t.notes.highPressure);
  setText(out.noteNoSugar, t.notes.noSugarNeeded);

  // Hint ids from the HTML; the error id is added only while there is an error.
  const baseDescribedBy = new Map();
  for (const key of ERROR_FIELDS) {
    for (const control of controlsFor(key)) {
      baseDescribedBy.set(control, control.getAttribute('aria-describedby') ?? '');
    }
  }

  const touched = new Set();

  const readValues = () => ({
    litres: field('litres').value,
    bottleSize: bottleSelect.value,
    customBottleMl: field('customBottleMl').value,
    style: styleSelect.value,
    targetVols: field('targetVols').value,
    tempC: field('tempC').value,
    sugar: sugarRadios.find((radio) => radio.checked)?.value ?? '',
  });

  const paint = (view) => {
    for (const key of ERROR_FIELDS) {
      const message = view.errors[key] ?? '';
      const errorEl = byId(`${FIELD_IDS[key]}-error`);
      setText(errorEl, message);
      setHidden(errorEl, message === '');
      for (const control of controlsFor(key)) {
        setAttr(control, 'aria-invalid', message ? 'true' : null);
        const ids = [baseDescribedBy.get(control), message ? errorEl.id : ''].filter(Boolean).join(' ');
        setAttr(control, 'aria-describedby', ids || null);
      }
    }

    setHidden(out.customBottle, !view.showCustomBottle);
    setText(out.targetHint, view.targetHint);

    // Style guide: not a live region, so a new style doesn't interrupt the
    // results. The style menu's aria-describedby points to it.
    const points = view.styleGuide?.points ?? [];
    setHidden(out.guide, points.length === 0);
    out.guideLines.forEach((slot, i) => {
      const point = points[i];
      setHidden(slot.line, !point);
      setText(slot.label, point ? point.label : '');
      setText(slot.text, point ? point.text : '');
    });

    setText(out.prompt, view.prompt);
    setHidden(out.prompt, view.prompt === '');
    setHidden(out.noteHighPressure, !view.notes.includes(t.notes.highPressure));
    setHidden(out.noteNoSugar, !view.notes.includes(t.notes.noSugarNeeded));
    setHidden(out.values, !view.hasResult);
    if (view.hasResult) {
      setText(out.batchLabel, view.batchLabel);
      setText(out.batchGrams, view.batchText);
      setText(out.perBottleLabel, view.perBottleLabel);
      setText(out.perBottleGrams, view.perBottleText);
      setText(out.residual, view.residualText);
    }
    paintCard(view.card);
  };

  // The settings list on the printed bottling card (print only, T27). It is
  // filled in only while there is a result.
  function paintCard(card) {
    if (out.card) setHidden(out.card, !card);
    for (const line of out.cardLines) setText(line.el, card ? card[line.key] : '');
  }

  // Screen-reader line: worked out ANNOUNCE_DELAY_MS after the last change,
  // from what changed since the last time (announcement()). The page's own
  // window runs the timer.
  const win = doc.defaultView ?? globalThis;
  let announced = null; // the view the last line was worked out from
  let pending = null;
  let timer = null;
  const announceLater = (view) => {
    if (!out.announcer) return;
    pending = view;
    if (timer !== null) win.clearTimeout(timer);
    timer = win.setTimeout(() => {
      timer = null;
      const line = announcement(pending, announced, lang);
      announced = pending;
      if (line !== '') setText(out.announcer, line);
    }, ANNOUNCE_DELAY_MS);
  };

  // A line read out at once, outside the pause: "Link copied." (T27). The
  // same words twice in a row are put back after REPEAT_DELAY_MS, so a
  // screen reader reads them again.
  const say = (line) => {
    const region = out.announcer;
    if (!region) return;
    if (region.textContent !== line) {
      region.textContent = line;
      return;
    }
    region.textContent = '';
    win.setTimeout(() => setText(region, line), REPEAT_DELAY_MS);
  };

  // --- Settings in the address (T27) --------------------------------------
  // The address is changed with history.replaceState only: no new history
  // entry per key press, no page load, nothing sent. Only a changed fragment
  // is written. If the browser refuses (Safari limits how often a page may
  // change its address), the address catches up on the next change; Copy
  // link always uses the fields as they are.
  const history = win.history;
  const currentHash = () => String(win.location?.hash ?? '').replace(/^#/, '');
  let fragmentNow = ''; // settingsFragment() for the fields now
  let written = null; // the fragment last put in the address

  const putInAddress = (fragment) => {
    if (!history || typeof history.replaceState !== 'function') return false;
    if (currentHash() === fragment) return true;
    try {
      history.replaceState(history.state, '', `#${fragment}`);
      return true;
    } catch {
      return false;
    }
  };

  // The language switch carries the settings, so switching language keeps the calculation.
  const writeAddress = (fragment) => {
    if (langLink) setAttr(langLink, 'href', withFragment(langBase, fragment));
    if (putInAddress(fragment)) written = fragment;
  };

  // Fields not in the settings go back to the values the page opens with.
  const applySettings = (settings) => {
    const style = settings.style ?? DEFAULT_VALUES.style;
    styleSelect.value = style;
    field('targetVols').value = settings.targetVols ?? targetForStyle(style) ?? DEFAULT_VALUES.targetVols;
    bottleSelect.value = settings.bottleSize ?? DEFAULT_VALUES.bottleSize;
    field('customBottleMl').value = settings.customBottleMl ?? DEFAULT_VALUES.customBottleMl;
    field('litres').value = settings.litres ?? DEFAULT_VALUES.litres;
    field('tempC').value = settings.tempC ?? DEFAULT_VALUES.tempC;
    const sugar = settings.sugar ?? DEFAULT_VALUES.sugar;
    for (const radio of sugarRadios) radio.checked = radio.value === sugar;
    touched.clear();
    for (const key of TEXT_FIELDS) if (hasOwn(settings, key)) touched.add(key);
  };

  // --- Copy link and Print bottling card (T27) ----------------------------
  // Both need a result. Without one they stay focusable but marked
  // aria-disabled, and #share-unavailable says why.
  let canShare = false;
  let copyRun = 0; // a change or a new press makes an older copy's answer stale
  let paintedLink = null; // the link the status and fallback field are about

  const currentLink = () => shareLink(win.location?.href ?? '', fragmentNow);

  const setShareAvailable = (available) => {
    canShare = available;
    for (const button of shareButtons) {
      setAttr(button, 'aria-disabled', available ? null : 'true');
      setAttr(button, 'aria-describedby', available || !share.unavailable ? null : share.unavailable.id);
    }
    if (share.unavailable) setHidden(share.unavailable, available);
  };

  const clearShareFeedback = () => {
    copyRun += 1;
    if (share.status) {
      setText(share.status, '');
      setHidden(share.status, true);
    }
    if (share.fallback) setHidden(share.fallback, true);
  };

  const showCopied = () => {
    if (share.fallback) setHidden(share.fallback, true);
    if (share.status) {
      setText(share.status, t.linkCopied);
      setHidden(share.status, false);
    }
    say(t.linkCopied);
  };

  // No clipboard (an http:// address, an old browser) or the browser said
  // no: show the link in a read-only field, selected, ready to copy.
  const showLinkField = (link) => {
    if (share.status) setHidden(share.status, true);
    if (!share.fallback || !share.link) return;
    share.link.value = link;
    setHidden(share.fallback, false);
    if (typeof share.link.focus === 'function') share.link.focus();
    if (typeof share.link.select === 'function') share.link.select();
    if (typeof share.link.setSelectionRange === 'function') share.link.setSelectionRange(0, link.length);
  };

  const copyLink = () => {
    if (!canShare) return;
    const link = currentLink();
    copyRun += 1;
    const run = copyRun;
    const answer = (copied) => {
      if (run !== copyRun) return;
      if (copied) showCopied();
      else showLinkField(link);
    };
    const clipboard = win.navigator?.clipboard;
    if (!clipboard || typeof clipboard.writeText !== 'function') {
      answer(false);
      return;
    }
    try {
      Promise.resolve(clipboard.writeText(link)).then(() => answer(true), () => answer(false));
    } catch {
      answer(false);
    }
  };

  const printCard = () => {
    if (canShare && typeof win.print === 'function') win.print();
  };

  const paintShare = (view) => {
    setShareAvailable(view.hasResult);
    const link = currentLink();
    if (!view.hasResult || link !== paintedLink) clearShareFeedback();
    paintedLink = link;
  };

  // Last resort for a bug: hide the figures and notes rather than leave old
  // ones on screen, then let the error through so the browser logs it.
  // The opening render reads nothing out; it is what the first line compares with.
  // write: false leaves the address as it is (a fresh page, no settings in it).
  const render = ({ announce = true, write = true } = {}) => {
    let view;
    try {
      const values = readValues();
      view = computeView(values, { touched, lang });
      paint(view);
      fragmentNow = settingsFragment(values);
      paintShare(view);
      if (write) writeAddress(fragmentNow);
    } catch (err) {
      setHidden(out.values, true);
      setHidden(out.noteHighPressure, true);
      setHidden(out.noteNoSugar, true);
      setText(out.prompt, t.promptCheck);
      setHidden(out.prompt, false);
      paintCard(null);
      setShareAvailable(false);
      clearShareFeedback();
      if (announce) announceLater({ hasResult: false, errors: {}, notes: [], prompt: t.promptCheck });
      throw err;
    }
    if (announce) announceLater(view);
    else announced = view;
  };

  for (const key of TEXT_FIELDS) {
    const markAndRender = () => {
      touched.add(key);
      render();
    };
    field(key).addEventListener('input', markAndRender);
    field(key).addEventListener('blur', markAndRender);
  }

  bottleSelect.addEventListener('change', () => render());

  // Picking a style fills in its usual target. Custom leaves the target as is.
  styleSelect.addEventListener('change', () => {
    const target = targetForStyle(styleSelect.value);
    if (target !== null) {
      field('targetVols').value = target;
      touched.add('targetVols');
    }
    render();
  });

  for (const radio of sugarRadios) radio.addEventListener('change', () => render());

  // The buttons need JavaScript, so the block only shows once it runs.
  if (share.block) setHidden(share.block, false);
  if (share.copy) share.copy.addEventListener('click', copyLink);
  if (share.print) share.print.addEventListener('click', printCard);

  // A new fragment typed into the address bar (or Back to an older one)
  // fills the fields in again and reads the result out after the pause.
  // A fragment with no settings, such as #main from the skip link, gets the
  // settings put back, so the address keeps the calculation.
  if (typeof win.addEventListener === 'function') {
    win.addEventListener('hashchange', () => {
      const settings = readSettingsFragment(win.location?.hash);
      if (settings.found) {
        applySettings(settings.values);
        render();
      } else if (written !== null) {
        putInAddress(written);
      }
    });
  }

  // Opening an address with settings fills the fields and shows the result.
  // Nothing is read out, the same as when the page opens without settings.
  // The address is then written out again in full, without anything it ignored.
  const opening = readSettingsFragment(win.location?.hash);
  if (opening.found) applySettings(opening.values);
  render({ announce: false, write: opening.found });
}

function addOption(select, value, text) {
  const option = select.ownerDocument.createElement('option');
  option.value = value;
  option.textContent = text;
  select.append(option);
}

// Only touch the DOM when something changes. In the live region this also
// keeps a screen reader from reading the same line out twice in a row.
function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function setHidden(el, hidden) {
  if (el.hidden !== hidden) el.hidden = hidden;
}

function setAttr(el, name, value) {
  if (value === null) {
    if (el.hasAttribute(name)) el.removeAttribute(name);
  } else if (el.getAttribute(name) !== value) {
    el.setAttribute(name, value);
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initPage(document), { once: true });
  } else {
    initPage(document);
  }
}
