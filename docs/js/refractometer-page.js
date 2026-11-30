/**
 * Page wiring for the refractometer calculator (docs/refractometer.html and
 * docs/th/refractometer.html), T33.
 *
 * Built like abv-page.js and keg-page.js, in two parts:
 *   1. computeRefractometerView(rawValues): pure, no DOM. It takes the raw
 *      field values and returns exactly what the page shows. Node can import
 *      it for tests.
 *   2. initPage(document): the DOM code. It runs only in a browser.
 *
 * The maths and the input checks live in refractometer.js, the words this
 * file writes in i18n.js (under `refractometer`). This file reads the
 * fields, rounds the numbers for display and decides what to show.
 *
 * Before fermentation (no final Brix) the page shows the starting gravity
 * only. With a final Brix it also shows the final gravity, ABV and apparent
 * attenuation, and the ABV page's "check your readings" note when the
 * attenuation shown is below 50 % or above 100 % (T36). The note's words
 * are the ABV page's own, from i18n.js (`abv.notes`).
 *
 * Languages: the page's <html lang> picks English or Thai. The numbers are
 * the same in both languages; only the words change. English error messages
 * are refractometer.js's own; Thai ones are built from the error's field,
 * code and values.
 *
 * Screen readers: the visible results are not a live region, so they are
 * not re-read on every key press. A short line goes into a hidden live
 * region (#result-announce) instead, ANNOUNCE_DELAY_MS after the brewer
 * stops typing, and only when there is something new to say (as on the ABV
 * and keg pages). refractometerAnnouncement() (pure) works out the line.
 *
 * Nothing is stored and nothing is sent: the page has no settings link.
 */

import {
  DEFAULT_CORRECTION_FACTOR,
  ORIGINAL_BRIX_RANGE,
  RefractometerInputError,
  calculateRefractometer,
} from './refractometer.js';
import { fill, langOf, textFor } from './i18n.js';

// ---------------------------------------------------------------------------
// Page constants
// ---------------------------------------------------------------------------

/**
 * Apparent attenuation (as shown, to 1 decimal) below this gets the "check
 * your readings" note. The same bound as LOW_ATTENUATION_PERCENT in
 * abv-page.js (a test keeps the two equal); it is written out here because
 * this file imports only refractometer.js and i18n.js.
 */
export const LOW_ATTENUATION_PERCENT = 50;

/**
 * Apparent attenuation (as shown, to 1 decimal) above this gets the "check
 * your readings" note. The same bound as HIGH_ATTENUATION_PERCENT in
 * abv-page.js.
 */
export const HIGH_ATTENUATION_PERCENT = 100;

/**
 * What the fields hold when the page opens. computeRefractometerView() also
 * uses these for any key it is not given. The correction factor opens at
 * 1.04, written with 2 decimals like the module's limits (1.00 to 1.10).
 */
export const DEFAULT_VALUES = Object.freeze({
  originalBrix: '',
  finalBrix: '',
  correctionFactor: DEFAULT_CORRECTION_FACTOR.toFixed(2),
});

/** The fields, in page order. Each one can carry an error message. */
export const FIELDS = Object.freeze(['originalBrix', 'finalBrix', 'correctionFactor']);

/**
 * Fields that must be filled in. The final Brix waits for fermentation, and
 * a blank correction factor is 1.04.
 */
const REQUIRED = Object.freeze(['originalBrix']);

/**
 * Stand-in values used while checking the other fields, so each bad field
 * gets its own message. From calculateRefractometer()'s JSDoc in
 * refractometer.js: no final Brix is above the highest original Brix, a
 * blank final Brix means "before fermentation", a blank factor is 1.04.
 */
const STAND_INS = Object.freeze({
  originalBrix: ORIGINAL_BRIX_RANGE.max,
  finalBrix: '',
  correctionFactor: '',
});

/**
 * Errors that come from both Brix readings and the factor together
 * (Terrill's cubic), not from one field on its own. A stand-in for another
 * field can bring them about, so they show only when no other field is
 * marked (refractometer.js's JSDoc).
 */
const CUBIC_CODES = Object.freeze(['fg-too-low', 'fg-above-og']);

/**
 * How long the page waits after the last key press before the screen-reader
 * line is read out, in ms. Each key press starts the wait again.
 */
export const ANNOUNCE_DELAY_MS = 1000;

/**
 * toFixed() writes numbers of 1e21 and up in exponent form ("1e+21"), so a
 * figure on the page must be finite and below this. The limits in
 * refractometer.js keep every figure far below it.
 */
const PLAIN_FIGURE_LIMIT = 1e21;

// ---------------------------------------------------------------------------
// Pure part
// ---------------------------------------------------------------------------

/**
 * The words for an input error, in the page's language.
 * @param {RefractometerInputError} err From refractometer.js.
 * @param {'en'|'th'} [lang='en']
 * @returns {string} English: the module's own message. Thai: the message for
 *   the error's field and code from i18n.js, filled with the error's values,
 *   or a catch-all for any other error.
 */
export function refractometerErrorMessage(err, lang = 'en') {
  const t = textFor(lang);
  const template = ownValue(t.refractometer.errors, `${err.field}.${err.code}`) ?? t.errorFallback;
  if (typeof template !== 'string') return err.message;
  return fill(template, { ...err.values });
}

/**
 * Everything the page shows for the given field values.
 *
 * @param {object} raw Raw field values, as strings from input.value.
 *   Missing keys take their DEFAULT_VALUES value.
 * @param {string} [raw.originalBrix]     Brix read before fermentation, e.g. '12.5'.
 * @param {string} [raw.finalBrix]        Brix read once the beer has fermented, e.g. '6.5'. Optional.
 * @param {string} [raw.correctionFactor] Wort correction factor, e.g. '1.04'. Blank: 1.04.
 * @param {object} [options]
 * @param {'en'|'th'} [options.lang='en'] Language of the words.
 * @param {Set<string>|string[]} [options.touched] Fields the brewer has typed
 *   in or left. An empty original Brix that is not touched yet gets no error
 *   message; the results area asks for it instead. Leave this out to get
 *   every error message.
 * @returns {{
 *   hasResult: boolean,
 *   hasFinal: boolean,
 *   ogText: string,
 *   fgText: string,
 *   abvText: string,
 *   attenuationText: string,
 *   notes: string[],
 *   errors: Object<string, string>,
 *   prompt: string,
 *   result: object|null
 * }}
 *   hasResult is true when there is a starting gravity to show, hasFinal
 *   when there is also a final reading (so FG, ABV and attenuation show).
 *   ogText and fgText are gravities to 4 decimals, abvText ABV to 2 decimals
 *   and attenuationText apparent attenuation to 1 decimal, without the unit.
 *   Each is '' when it isn't shown, and never Infinity, NaN, -0 or in
 *   exponent form.
 *   notes holds the ABV page's attenuation note when attenuationText is
 *   below LOW_ATTENUATION_PERCENT or above HIGH_ATTENUATION_PERCENT, as on
 *   the ABV page. Empty without a final reading.
 *   errors maps a field (originalBrix, finalBrix, correctionFactor) to the
 *   message shown next to it, one per field.
 *   prompt is the line shown in the results area when there is no result.
 *   result is what calculateRefractometer() returned, or null.
 */
export function computeRefractometerView(raw = {}, options = {}) {
  const lang = options.lang === 'th' ? 'th' : 'en';
  const t = textFor(lang);
  const values = { ...DEFAULT_VALUES, ...definedOnly(raw) };
  const isTouched = touchedCheck(options.touched);

  const { result, fieldErrors } = runCalculator({
    originalBrix: values.originalBrix,
    finalBrix: values.finalBrix,
    correctionFactor: values.correctionFactor,
  });

  // Hold back the "Enter ..." message for an empty original Brix the brewer hasn't reached yet.
  const errors = {};
  const waiting = [];
  for (const key of FIELDS) {
    const err = fieldErrors[key];
    if (!err) continue;
    if (REQUIRED.includes(key) && isEmpty(values[key]) && !isTouched(key)) waiting.push(key);
    else errors[key] = refractometerErrorMessage(err, lang);
  }

  let prompt = '';
  if (!result) {
    if (Object.keys(errors).length > 0) {
      prompt = t.promptFix;
    } else if (waiting.length > 0) {
      prompt = fill(t.refractometer.promptFill, {
        fields: joinList(waiting.map((key) => t.refractometer.fieldNames[key]), t),
      });
    } else {
      // Nothing to mark and nothing to fill in, yet no result (see runCalculator).
      prompt = t.promptCheck;
    }
  }

  const hasFinal = result !== null && result.fg !== null;
  const attenuationText = hasFinal ? fixed(result.attenuationPercent, 1) : '';
  // Judged on the figure shown, as on the ABV page: 49.97 shows as 50.0, so no note.
  const notes = [];
  if (hasFinal) {
    const shown = Number(attenuationText);
    if (shown < LOW_ATTENUATION_PERCENT) notes.push(fill(t.abv.notes.lowAttenuation, { percent: LOW_ATTENUATION_PERCENT }));
    if (shown > HIGH_ATTENUATION_PERCENT) notes.push(fill(t.abv.notes.highAttenuation, { percent: HIGH_ATTENUATION_PERCENT }));
  }

  return {
    hasResult: result !== null,
    hasFinal,
    ogText: result ? fixed(result.og, 4) : '',
    fgText: hasFinal ? fixed(result.fg, 4) : '',
    abvText: hasFinal ? fixed(result.abvPercent, 2) : '',
    attenuationText,
    notes,
    errors,
    prompt,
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
 *   - Before fermentation: "Starting gravity {og}."
 *   - With a final reading: "Starting gravity {og}, final gravity {fg},
 *     {abv} % ABV, {attenuation} % apparent attenuation.", plus the
 *     attenuation note when it has just appeared (as on the ABV page).
 *   - Otherwise the prompt in the results area.
 *
 * The page writes the line into its live region only when it differs from
 * the line already there, so the same words are never read out twice in a row.
 *
 * @param {object} view computeRefractometerView() for the page now.
 * @param {object|null} [before] computeRefractometerView() when the last
 *   line was worked out (or when the page opened). null: nothing before.
 * @param {'en'|'th'} [lang='en'] Language of the page.
 * @returns {string} The line, or '' when there is nothing new to say.
 */
export function refractometerAnnouncement(view, before = null, lang = 'en') {
  const t = textFor(lang);
  const errorsBefore = before?.errors ?? {};
  const marked = FIELDS.filter((key) => hasOwn(view.errors, key));
  if (marked.length > 0) {
    const fresh = marked.filter((key) => ownValue(errorsBefore, key) !== view.errors[key]);
    if (fresh.length > 0) return fresh.map((key) => view.errors[key]).join(' ');
    const fixedOne = Object.keys(errorsBefore).some((key) => !hasOwn(view.errors, key));
    return fixedOne ? t.promptFix : '';
  }
  if (view.hasFinal) {
    const line = fill(t.refractometer.announceResult, {
      og: view.ogText,
      fg: view.fgText,
      abv: view.abvText,
      attenuation: view.attenuationText,
    });
    const notesBefore = before?.notes ?? [];
    const newNotes = (view.notes ?? []).filter((note) => !notesBefore.includes(note));
    return [line, ...newNotes].join(' ');
  }
  if (view.hasResult) return fill(t.refractometer.announceOg, { og: view.ogText });
  return view.prompt;
}

/**
 * Runs calculateRefractometer() and collects one error per bad field. The
 * module stops at the first bad field, so each bad field is swapped for a
 * stand-in and the call is tried again.
 *
 * An error from Terrill's cubic ('fg-too-low', 'fg-above-og') is marked only
 * when no other field is: once the marked fields are fixed, it shows if it
 * is still there.
 *
 * The result is null unless every field is good and every figure can be
 * shown as plain digits.
 */
function runCalculator(inputs) {
  const trial = { ...inputs };
  const fieldErrors = {};
  for (let i = 0; i <= Object.keys(STAND_INS).length; i += 1) {
    try {
      const result = calculateRefractometer(trial);
      const usable = Object.keys(fieldErrors).length === 0 && hasPlainFigures(result);
      return { result: usable ? result : null, fieldErrors };
    } catch (err) {
      if (!(err instanceof RefractometerInputError)) throw err; // a bug, not bad input
      if (!hasOwn(STAND_INS, err.field)) break; // not a page field: nothing to mark
      if (hasOwn(fieldErrors, err.field)) break; // a stand-in clashed: the field has its message
      if (CUBIC_CODES.includes(err.code) && Object.keys(fieldErrors).length > 0) break;
      fieldErrors[err.field] = err;
      trial[err.field] = STAND_INS[err.field];
    }
  }
  return { result: null, fieldErrors };
}

/** True when every figure the page shows is finite and below PLAIN_FIGURE_LIMIT. */
function hasPlainFigures(result) {
  const figures = result.fg === null ? [result.og] : [result.og, result.fg, result.abvPercent, result.attenuationPercent];
  return figures.every((n) => Number.isFinite(n) && Math.abs(n) < PLAIN_FIGURE_LIMIT);
}

/** Rounds for display. Adding 0 turns -0 into 0. */
function fixed(n, digits) {
  return (n + 0).toFixed(digits);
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
// DOM part (browser only)
// ---------------------------------------------------------------------------

/** Element ids on refractometer.html for each field. Each has an error slot, '<id>-error'. */
const FIELD_IDS = Object.freeze({
  originalBrix: 'original-brix',
  finalBrix: 'final-brix',
  correctionFactor: 'correction-factor',
});

function initPage(doc) {
  const byId = (id) => doc.getElementById(id);
  const field = (key) => byId(FIELD_IDS[key]);
  if (!field('originalBrix') || !field('finalBrix') || !byId('og-value')) return; // not the refractometer page
  const lang = langOf(doc);
  const t = textFor(lang);

  const out = {
    prompt: byId('result-prompt'),
    note: byId('note-attenuation'),
    values: byId('result-values'),
    og: byId('og-value'),
    finalRows: ['result-fg', 'result-abv', 'result-attenuation'].map(byId),
    fg: byId('fg-value'),
    abv: byId('abv-percent'),
    attenuation: byId('attenuation-percent'),
    announcer: byId('result-announce'),
  };

  field('correctionFactor').value = DEFAULT_VALUES.correctionFactor;

  // Hint ids from the HTML; the error id is added only while there is an error.
  const baseDescribedBy = new Map(FIELDS.map((key) => [key, field(key).getAttribute('aria-describedby') ?? '']));
  const touched = new Set();
  const readValues = () => Object.fromEntries(FIELDS.map((key) => [key, field(key).value]));

  const paint = (view) => {
    for (const key of FIELDS) {
      const message = view.errors[key] ?? '';
      const control = field(key);
      const errorEl = byId(`${FIELD_IDS[key]}-error`);
      setText(errorEl, message);
      setHidden(errorEl, message === '');
      setAttr(control, 'aria-invalid', message ? 'true' : null);
      const ids = [baseDescribedBy.get(key), message ? errorEl.id : ''].filter(Boolean).join(' ');
      setAttr(control, 'aria-describedby', ids || null);
    }

    setText(out.prompt, view.prompt);
    setHidden(out.prompt, view.prompt === '');
    const note = view.notes.join(' ');
    setText(out.note, note);
    setHidden(out.note, note === '');
    setHidden(out.values, !view.hasResult);
    for (const row of out.finalRows) setHidden(row, !view.hasFinal);
    if (view.hasResult) setText(out.og, view.ogText);
    if (view.hasFinal) {
      setText(out.fg, view.fgText);
      setText(out.abv, view.abvText);
      setText(out.attenuation, view.attenuationText);
    }
  };

  // Screen-reader line: worked out ANNOUNCE_DELAY_MS after the last change,
  // from what changed since the last time (refractometerAnnouncement()). The
  // page's own window runs the timer.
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
      const line = refractometerAnnouncement(pending, announced, lang);
      announced = pending;
      if (line !== '') setText(out.announcer, line);
    }, ANNOUNCE_DELAY_MS);
  };

  // Last resort for a bug: hide the figures and the note rather than leave
  // old ones on screen, then let the error through so the browser logs it.
  // The opening render reads nothing out; it is what the first line compares with.
  const render = ({ announce = true } = {}) => {
    let view;
    try {
      view = computeRefractometerView(readValues(), { touched, lang });
      paint(view);
    } catch (err) {
      setHidden(out.values, true);
      setHidden(out.note, true);
      setText(out.prompt, t.promptCheck);
      setHidden(out.prompt, false);
      if (announce) announceLater({ hasResult: false, hasFinal: false, errors: {}, notes: [], prompt: t.promptCheck });
      throw err;
    }
    if (announce) announceLater(view);
    else announced = view;
  };

  for (const key of FIELDS) {
    const markAndRender = () => {
      touched.add(key);
      render();
    };
    field(key).addEventListener('input', markAndRender);
    field(key).addEventListener('blur', markAndRender);
  }

  render({ announce: false });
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
