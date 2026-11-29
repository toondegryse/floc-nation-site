/**
 * Page wiring for the ABV calculator (docs/abv.html and docs/th/abv.html), T28.
 *
 * Built like calculator.js, in two parts:
 *   1. computeAbvView(rawValues): pure, no DOM. It takes the raw field values
 *      and returns exactly what the page shows. Node can import it for tests.
 *   2. initPage(document): the DOM code. It runs only in a browser.
 *
 * The maths and the input checks live in abv.js, the words this file writes
 * in i18n.js (under `abv`). This file reads the fields, rounds the numbers
 * for display and decides what to show.
 *
 * Languages: the page's <html lang> picks English or Thai. The numbers are
 * the same in both languages; only the words change. English error messages
 * are abv.js's own; Thai ones are built from the error's field, code and
 * values.
 *
 * Screen readers: the visible results are not a live region, so they are
 * not re-read on every key press. A short line goes into a hidden live
 * region (#result-announce) instead, ANNOUNCE_DELAY_MS after the brewer
 * stops typing, and only when there is something new to say (T22's
 * approach). abvAnnouncement() (pure) works out the line.
 *
 * Nothing is stored and nothing is sent: the page has no settings link.
 */

import { AbvInputError, DEFAULT_CALIBRATION_C, FG_RANGE, OG_RANGE, calculateAbv } from './abv.js';
import { fill, langOf, textFor } from './i18n.js';

// ---------------------------------------------------------------------------
// Page constants
// ---------------------------------------------------------------------------

/**
 * Apparent attenuation (as shown, to 1 decimal) below this gets the "check
 * your readings" note. Most beers finish between about 65 and 85 %; under
 * 50 % usually means a misread or a fermentation that hasn't finished.
 */
export const LOW_ATTENUATION_PERCENT = 50;

/**
 * Apparent attenuation (as shown, to 1 decimal) above this gets the "check
 * your readings" note. Above 100 % the final gravity is below 1.000: very
 * dry beers can get there, but it is worth a second look.
 */
export const HIGH_ATTENUATION_PERCENT = 100;

/**
 * What the fields hold when the page opens. computeAbvView() also uses
 * these for any key it is not given.
 */
export const DEFAULT_VALUES = Object.freeze({
  og: '',
  ogTempC: '',
  fg: '',
  fgTempC: '',
  calibrationTempC: String(DEFAULT_CALIBRATION_C),
});

/** The fields, in page order. Each one can carry an error message. */
export const FIELDS = Object.freeze(['og', 'ogTempC', 'fg', 'fgTempC', 'calibrationTempC']);

/** Fields that must be filled in. The temperatures are optional. */
const REQUIRED = Object.freeze(['og', 'fg']);

/**
 * Stand-in values used while checking the other fields, so each bad field
 * gets its own message. From calculateAbv()'s JSDoc in abv.js.
 */
const STAND_INS = Object.freeze({
  og: OG_RANGE.max,
  fg: FG_RANGE.min,
  ogTempC: '',
  fgTempC: '',
  calibrationTempC: DEFAULT_CALIBRATION_C,
});

/**
 * How long the page waits after the last key press before the screen-reader
 * line is read out, in ms. Each key press starts the wait again.
 */
export const ANNOUNCE_DELAY_MS = 1000;

/**
 * toFixed() writes numbers of 1e21 and up in exponent form ("1e+21"), so a
 * figure on the page must be finite and below this. The limits in abv.js
 * keep every figure far below it.
 */
const PLAIN_FIGURE_LIMIT = 1e21;

// ---------------------------------------------------------------------------
// Pure part
// ---------------------------------------------------------------------------

/**
 * The words for an input error, in the page's language.
 * @param {AbvInputError} err From abv.js.
 * @param {'en'|'th'} [lang='en']
 * @returns {string} English: the module's own message. Thai: the message for
 *   the error's field and code from i18n.js, filled with the error's values,
 *   or a catch-all for any other error.
 */
export function abvErrorMessage(err, lang = 'en') {
  const t = textFor(lang);
  const key = `${err.field}.${err.code}${isCorrectedAboveOg(err) ? '.corrected' : ''}`;
  const template = ownValue(t.abv.errors, key) ?? t.errorFallback;
  if (typeof template !== 'string') return err.message;
  return fill(template, { ...err.values });
}

/**
 * Everything the page shows for the given field values.
 *
 * @param {object} raw Raw field values, as strings from input.value.
 *   Missing keys take their DEFAULT_VALUES value.
 * @param {string} [raw.og]               Starting gravity, e.g. '1.050'.
 * @param {string} [raw.ogTempC]          Temperature the OG sample was read at, °C. Optional.
 * @param {string} [raw.fg]               Final gravity, e.g. '1.010'.
 * @param {string} [raw.fgTempC]          Temperature the FG sample was read at, °C. Optional.
 * @param {string} [raw.calibrationTempC] Hydrometer calibration temperature, °C. Blank: 20.
 * @param {object} [options]
 * @param {'en'|'th'} [options.lang='en'] Language of the words.
 * @param {Set<string>|string[]} [options.touched] Fields the brewer has typed
 *   in or left. An empty gravity that is not touched yet gets no error
 *   message; the results area asks for it instead. Leave this out to get
 *   every error message.
 * @returns {{
 *   hasResult: boolean,
 *   abvText: string,
 *   attenuationText: string,
 *   correctedText: string,
 *   notes: string[],
 *   errors: Object<string, string>,
 *   prompt: string,
 *   result: object|null
 * }}
 *   abvText is ABV to 2 decimals and attenuationText apparent attenuation
 *   to 1 decimal, without the unit. Both are '' when there is no result,
 *   and never Infinity, NaN or in exponent form.
 *   correctedText is the line with the corrected readings (4 decimals) when
 *   a reading has a sample temperature, otherwise ''.
 *   notes holds the attenuation note when the figure is below
 *   LOW_ATTENUATION_PERCENT or above HIGH_ATTENUATION_PERCENT.
 *   errors maps a field (og, ogTempC, fg, fgTempC, calibrationTempC) to the
 *   message shown next to it, one per field.
 *   prompt is the line shown in the results area when there is no result.
 *   result is what calculateAbv() returned, or null.
 */
export function computeAbvView(raw = {}, options = {}) {
  const lang = options.lang === 'th' ? 'th' : 'en';
  const t = textFor(lang);
  const values = { ...DEFAULT_VALUES, ...definedOnly(raw) };
  const isTouched = touchedCheck(options.touched);

  const { result, fieldErrors } = runCalculator({
    og: values.og,
    fg: values.fg,
    ogTempC: values.ogTempC,
    fgTempC: values.fgTempC,
    calibrationTempC: values.calibrationTempC,
  });

  // Hold back "Enter ..." messages for empty gravities the brewer hasn't reached yet.
  const errors = {};
  const waiting = [];
  for (const key of FIELDS) {
    const err = fieldErrors[key];
    if (!err) continue;
    if (REQUIRED.includes(key) && isEmpty(values[key]) && !isTouched(key)) waiting.push(key);
    else errors[key] = abvErrorMessage(err, lang);
  }

  let prompt = '';
  if (!result) {
    if (Object.keys(errors).length > 0) {
      prompt = t.promptFix;
    } else if (waiting.length > 0) {
      prompt = fill(t.abv.promptFill, { fields: joinList(waiting.map((key) => t.abv.fieldNames[key]), t) });
    } else {
      // Nothing to mark and nothing to fill in, yet no result (see runCalculator).
      prompt = t.promptCheck;
    }
  }

  const attenuationText = result ? fixed(result.attenuationPercent, 1) : '';
  const notes = [];
  if (result) {
    const shown = Number(attenuationText);
    if (shown < LOW_ATTENUATION_PERCENT) notes.push(fill(t.abv.notes.lowAttenuation, { percent: LOW_ATTENUATION_PERCENT }));
    if (shown > HIGH_ATTENUATION_PERCENT) notes.push(fill(t.abv.notes.highAttenuation, { percent: HIGH_ATTENUATION_PERCENT }));
  }

  return {
    hasResult: result !== null,
    abvText: result ? fixed(result.abvPercent, 2) : '',
    attenuationText,
    correctedText:
      result && result.corrected
        ? fill(t.abv.corrected, { og: fixed(result.correctedOg, 4), fg: fixed(result.correctedFg, 4) })
        : '',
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
 *   - With figures: "{abv} % ABV, {attenuation} % apparent attenuation.",
 *     plus the attenuation note when it has just appeared.
 *   - Otherwise the prompt in the results area.
 *
 * The page writes the line into its live region only when it differs from
 * the line already there, so the same words are never read out twice in a row.
 *
 * @param {object} view computeAbvView() for the page now.
 * @param {object|null} [before] computeAbvView() when the last line was
 *   worked out (or when the page opened). null: nothing before.
 * @param {'en'|'th'} [lang='en'] Language of the page.
 * @returns {string} The line, or '' when there is nothing new to say.
 */
export function abvAnnouncement(view, before = null, lang = 'en') {
  const t = textFor(lang);
  const errorsBefore = before?.errors ?? {};
  const marked = FIELDS.filter((key) => hasOwn(view.errors, key));
  if (marked.length > 0) {
    const fresh = marked.filter((key) => ownValue(errorsBefore, key) !== view.errors[key]);
    if (fresh.length > 0) return fresh.map((key) => view.errors[key]).join(' ');
    const fixedOne = Object.keys(errorsBefore).some((key) => !hasOwn(view.errors, key));
    return fixedOne ? t.promptFix : '';
  }
  if (view.hasResult) {
    const line = fill(t.abv.announceResult, { abv: view.abvText, attenuation: view.attenuationText });
    const notesBefore = before?.notes ?? [];
    const newNotes = view.notes.filter((note) => !notesBefore.includes(note));
    return [line, ...newNotes].join(' ');
  }
  return view.prompt;
}

/**
 * Runs calculateAbv() and collects one error per bad field. The module
 * stops at the first bad field, so each bad field is swapped for a stand-in
 * and the call is tried again.
 *
 * An 'above-og' that only the temperature correction brings about compares
 * the corrected readings, so a stand-in for another field can cause it. It
 * is marked only when no other field is: once the marked fields are fixed,
 * it shows if it is still there.
 *
 * The result is null unless every field is good and every figure can be
 * shown as plain digits.
 */
function runCalculator(inputs) {
  const trial = { ...inputs };
  const fieldErrors = {};
  for (let i = 0; i <= Object.keys(STAND_INS).length; i += 1) {
    try {
      const result = calculateAbv(trial);
      const usable = Object.keys(fieldErrors).length === 0 && hasPlainFigures(result);
      return { result: usable ? result : null, fieldErrors };
    } catch (err) {
      if (!(err instanceof AbvInputError)) throw err; // a bug, not bad input
      if (!hasOwn(STAND_INS, err.field)) break; // not a page field: nothing to mark
      if (hasOwn(fieldErrors, err.field)) break; // a stand-in clashed: the field has its message
      if (isCorrectedAboveOg(err) && Object.keys(fieldErrors).length > 0) break;
      fieldErrors[err.field] = err;
      trial[err.field] = STAND_INS[err.field];
    }
  }
  return { result: null, fieldErrors };
}

/** An 'above-og' error that only the temperature correction brings about. */
function isCorrectedAboveOg(err) {
  return err.code === 'above-og' && hasOwn(err.values ?? {}, 'correctedOg');
}

/** True when every figure the page shows is finite and below PLAIN_FIGURE_LIMIT. */
function hasPlainFigures(result) {
  return [result.abvPercent, result.attenuationPercent, result.correctedOg, result.correctedFg].every(
    (n) => Number.isFinite(n) && Math.abs(n) < PLAIN_FIGURE_LIMIT,
  );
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

/** Element ids on abv.html for each field. Each has an error slot, '<id>-error'. */
const FIELD_IDS = Object.freeze({
  og: 'og',
  ogTempC: 'og-temp-c',
  fg: 'fg',
  fgTempC: 'fg-temp-c',
  calibrationTempC: 'calibration-temp-c',
});

function initPage(doc) {
  const byId = (id) => doc.getElementById(id);
  const field = (key) => byId(FIELD_IDS[key]);
  if (!field('og') || !field('fg')) return; // not the ABV page
  const lang = langOf(doc);
  const t = textFor(lang);

  const out = {
    prompt: byId('result-prompt'),
    note: byId('note-attenuation'),
    values: byId('result-values'),
    abv: byId('abv-percent'),
    attenuation: byId('attenuation-percent'),
    corrected: byId('result-corrected'),
    announcer: byId('result-announce'),
  };

  field('calibrationTempC').value = DEFAULT_VALUES.calibrationTempC;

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
    if (view.hasResult) {
      setText(out.abv, view.abvText);
      setText(out.attenuation, view.attenuationText);
    }
    setText(out.corrected, view.correctedText);
    setHidden(out.corrected, view.correctedText === '');
  };

  // Screen-reader line: worked out ANNOUNCE_DELAY_MS after the last change,
  // from what changed since the last time (abvAnnouncement()). The page's
  // own window runs the timer.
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
      const line = abvAnnouncement(pending, announced, lang);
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
      view = computeAbvView(readValues(), { touched, lang });
      paint(view);
    } catch (err) {
      setHidden(out.values, true);
      setHidden(out.note, true);
      setText(out.prompt, t.promptCheck);
      setHidden(out.prompt, false);
      if (announce) announceLater({ hasResult: false, errors: {}, notes: [], prompt: t.promptCheck });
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
