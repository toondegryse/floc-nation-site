/**
 * Page wiring for the keg carbonation calculator (docs/keg.html and
 * docs/th/keg.html), T32.
 *
 * Built like abv-page.js, in two parts:
 *   1. computeKegView(rawValues): pure, no DOM. It takes the raw field values
 *      and returns exactly what the page shows. Node can import it for tests.
 *   2. initPage(document): the DOM code. It runs only in a browser.
 *
 * The maths and the input checks live in keg.js, the words this file writes
 * in i18n.js (under `keg`, plus the shared style words the priming
 * calculator uses). The style menu and its targets are STYLE_PRESETS from
 * priming.js, passed on by keg.js. This file reads the fields, rounds the
 * numbers for display and decides what to show.
 *
 * Languages: the page's <html lang> picks English or Thai. The numbers are
 * the same in both languages; only the words change. English error messages
 * are keg.js's own; Thai ones are built from the error's field, code and
 * values.
 *
 * Screen readers: the visible results are not a live region, so they are
 * not re-read on every key press. A short line goes into a hidden live
 * region (#result-announce) instead, ANNOUNCE_DELAY_MS after the brewer
 * stops typing, and only when there is something new to say (as on the ABV
 * page). kegAnnouncement() (pure) works out the line.
 *
 * Warm kegs: above HIGH_PRESSURE_BAR the high-pressure note shows just
 * above the figures, and the screen-reader line mentions it once, after the
 * figures, when it first shows (as the high-pressure note on the priming
 * calculator).
 *
 * Nothing is stored and nothing is sent: the page has no settings link.
 */

import { KegInputError, STYLE_PRESETS, calculateKeg, styleTargetVols } from './keg.js';
import { fill, langOf, textFor } from './i18n.js';

// ---------------------------------------------------------------------------
// Page constants
// ---------------------------------------------------------------------------

/** Beer style picked when the page opens, as on the priming calculator. */
export const DEFAULT_STYLE_ID = 'american-ale-ipa';

/**
 * What the fields hold when the page opens. computeKegView() also uses
 * these for any key it is not given.
 */
export const DEFAULT_VALUES = Object.freeze({
  style: DEFAULT_STYLE_ID,
  targetVols: targetForStyle(DEFAULT_STYLE_ID),
  tempC: '',
});

/** The fields that can carry an error message, in page order. */
export const FIELDS = Object.freeze(['targetVols', 'tempC']);

/**
 * Stand-in values used while checking the other field, so each bad field
 * gets its own message. Both sit inside keg.js's limits, and the two fields
 * never clash (calculateKeg()'s JSDoc).
 */
const STAND_INS = Object.freeze({ targetVols: 2.4, tempC: 4 });

/**
 * How long the page waits after the last key press or pick before the
 * screen-reader line is read out, in ms. Each key press starts the wait again.
 */
export const ANNOUNCE_DELAY_MS = 1000;

/**
 * Settings above this many bar get the high-pressure note: check that the
 * keg, regulator and fittings are rated for it (PROJECT.md, "Keg carbonation
 * reference"). It is compared with the figure as shown, to 2 decimals, so
 * the note shows from 2.01 bar and never next to "2.00".
 */
export const HIGH_PRESSURE_BAR = 2.0;

/**
 * toFixed() writes numbers of 1e21 and up in exponent form ("1e+21"), so a
 * figure on the page must be finite and below this. The limits in keg.js
 * keep every figure far below it (under 80 psi).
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
  const vols = styleTargetVols(styleId);
  return vols === null ? null : vols.toFixed(1);
}

/**
 * A style's name in the page's language: STYLE_PRESETS' name in English,
 * i18n.js's styleNames in Thai (the same names as on the priming calculator).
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
 * The words for an input error, in the page's language.
 * @param {KegInputError} err From keg.js.
 * @param {'en'|'th'} [lang='en']
 * @returns {string} English: the module's own message. Thai: the message for
 *   the error's field and code from i18n.js, filled with the error's values,
 *   or a catch-all for any other error.
 */
export function kegErrorMessage(err, lang = 'en') {
  const t = textFor(lang);
  const template = ownValue(t.keg.errors, `${err.field}.${err.code}`) ?? t.errorFallback;
  if (typeof template !== 'string') return err.message;
  return fill(template, { ...err.values });
}

/**
 * Everything the page shows for the given field values.
 *
 * The no-pressure line shows instead of the figures when keg.js says no
 * extra pressure is needed (the formula gives 0 psi or less: beer this cold
 * takes up the target with the gauge at 0), and also when the pressure is
 * so small that it rounds to 0.00 bar (under 0.005 bar, about 0.07 psi). No
 * regulator can be set that low, and "0.00 bar" would read as a setting.
 * The line says to set the regulator as low as it goes: the beer still
 * needs gas connected.
 *
 * The high-pressure note shows with the figures, just above them, when the
 * bar figure shown is above HIGH_PRESSURE_BAR.
 *
 * @param {object} raw Raw field values, as strings from the page.
 *   Missing keys take their DEFAULT_VALUES value.
 * @param {string} [raw.style]      A STYLE_PRESETS id. Changes the target hint.
 * @param {string} [raw.targetVols] Target CO2 in volumes, e.g. '2.4'.
 * @param {string} [raw.tempC]      Keg temperature in °C, e.g. '4'.
 * @param {object} [options]
 * @param {'en'|'th'} [options.lang='en'] Language of the words.
 * @param {Set<string>|string[]} [options.touched] Fields the brewer has typed
 *   in or left. An empty field that is not touched yet gets no error
 *   message; the results area asks for it instead. Leave this out to get
 *   every error message.
 * @returns {{
 *   hasResult: boolean,
 *   noPressureNeeded: boolean,
 *   highPressure: boolean,
 *   barText: string,
 *   psiText: string,
 *   errors: Object<string, string>,
 *   prompt: string,
 *   targetHint: string,
 *   result: object|null
 * }}
 *   hasResult is true when there is a pressure to show. barText is bar to 2
 *   decimals and psiText psi to 1 decimal, without the unit: both '' unless
 *   hasResult, and never Infinity, NaN, negative or in exponent form.
 *   noPressureNeeded is true when the no-pressure line shows instead of the
 *   figures. highPressure is true when the high-pressure note shows with
 *   the figures: only with a result, and only above HIGH_PRESSURE_BAR.
 *   errors maps a field (targetVols, tempC) to the message shown next to
 *   it, one per field.
 *   prompt is the line shown in the results area when there is neither a
 *   pressure nor the no-pressure line.
 *   targetHint is the hint under the target field: the style's usual range,
 *   or for Custom how to fill it in.
 *   result is what calculateKeg() returned, or null.
 */
export function computeKegView(raw = {}, options = {}) {
  const lang = options.lang === 'th' ? 'th' : 'en';
  const t = textFor(lang);
  const values = { ...DEFAULT_VALUES, ...definedOnly(raw) };
  const isTouched = touchedCheck(options.touched);

  const { result, fieldErrors } = runCalculator({ targetVols: values.targetVols, tempC: values.tempC });

  // Hold back "Enter ..." messages for empty fields the brewer hasn't reached yet.
  const errors = {};
  const waiting = [];
  for (const key of FIELDS) {
    const err = fieldErrors[key];
    if (!err) continue;
    if (isEmpty(values[key]) && !isTouched(key)) waiting.push(key);
    else errors[key] = kegErrorMessage(err, lang);
  }

  const barText = result && !result.noPressureNeeded ? fixed(result.bar, 2) : '';
  const noPressureNeeded = result !== null && (result.noPressureNeeded || barText === fixed(0, 2));
  const hasResult = result !== null && !noPressureNeeded;
  const highPressure = hasResult && Number(barText) > HIGH_PRESSURE_BAR;

  let prompt = '';
  if (!result) {
    if (Object.keys(errors).length > 0) {
      prompt = t.promptFix;
    } else if (waiting.length > 0) {
      prompt = fill(t.keg.promptFill, { fields: joinList(waiting.map((key) => t.keg.fieldNames[key]), t) });
    } else {
      // Nothing to mark and nothing to fill in, yet no result (see runCalculator).
      prompt = t.promptCheck;
    }
  }

  return {
    hasResult,
    noPressureNeeded,
    highPressure,
    barText: hasResult ? barText : '',
    psiText: hasResult ? fixed(result.psi, 1) : '',
    errors,
    prompt,
    targetHint: targetHint(values.style, values.targetVols, !hasOwn(fieldErrors, 'targetVols'), lang),
    result,
  };
}

/**
 * The short line a screen reader reads out once the brewer stops typing.
 * It says only what changed since the last line was worked out:
 *
 *   - Field errors that are new or worded differently, word for word, in
 *     page order. When a marked field was fixed and the other is still
 *     marked, the "fix the marked fields" prompt.
 *   - With a pressure: "Set the regulator to {bar} bar, or {psi} psi.",
 *     plus the high-pressure note when it has just appeared.
 *   - With no extra pressure needed: the no-pressure line, word for word.
 *   - Otherwise the prompt in the results area.
 *
 * The page writes the line into its live region only when it differs from
 * the line already there, so the same words are never read out twice in a row.
 *
 * @param {object} view computeKegView() for the page now.
 * @param {object|null} [before] computeKegView() when the last line was
 *   worked out (or when the page opened). null: nothing before.
 * @param {'en'|'th'} [lang='en'] Language of the page.
 * @returns {string} The line, or '' when there is nothing new to say.
 */
export function kegAnnouncement(view, before = null, lang = 'en') {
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
    const line = fill(t.keg.announceResult, { bar: view.barText, psi: view.psiText });
    const newHighPressure = Boolean(view.highPressure) && !before?.highPressure;
    return newHighPressure ? `${line} ${t.keg.highPressure}` : line;
  }
  if (view.noPressureNeeded) return t.keg.noPressureNeeded;
  return view.prompt;
}

/**
 * Runs calculateKeg() and collects one error per bad field. The module stops
 * at the first bad field, so each bad field is swapped for a stand-in and
 * the call is tried again.
 *
 * The result is null unless every field is good and every figure can be
 * shown as plain digits.
 */
function runCalculator(inputs) {
  const trial = { ...inputs };
  const fieldErrors = {};
  for (let i = 0; i <= Object.keys(STAND_INS).length; i += 1) {
    try {
      const result = calculateKeg(trial);
      const usable = Object.keys(fieldErrors).length === 0 && hasPlainFigures(result);
      return { result: usable ? result : null, fieldErrors };
    } catch (err) {
      if (!(err instanceof KegInputError)) throw err; // a bug, not bad input
      if (!hasOwn(STAND_INS, err.field)) break; // not a page field: nothing to mark
      if (hasOwn(fieldErrors, err.field)) break; // a stand-in clashed: the field has its message
      fieldErrors[err.field] = err;
      trial[err.field] = STAND_INS[err.field];
    }
  }
  return { result: null, fieldErrors };
}

/** True when every figure the page shows is finite and below PLAIN_FIGURE_LIMIT. */
function hasPlainFigures(result) {
  if (result.noPressureNeeded) return true;
  return [result.psi, result.bar].every((n) => Number.isFinite(n) && n >= 0 && n < PLAIN_FIGURE_LIMIT);
}

/**
 * The hint under the target field, as on the priming calculator: the style
 * and its usual range, plus a line when the target is outside it. Custom (or
 * an unknown style) gets "Type the CO2 level you want".
 */
function targetHint(styleId, targetRaw, targetIsValid, lang) {
  const t = textFor(lang);
  const preset = findStyle(styleId);
  if (!preset || preset.min === null || preset.max === null) return t.customTargetHint;
  const range = fill(t.range, { min: preset.min.toFixed(1), max: preset.max.toFixed(1) });
  const hint = fill(t.targetHint, { style: styleName(preset.id, lang), range });
  const target = Number(targetRaw);
  const outside = targetIsValid && !isEmpty(targetRaw) && (target < preset.min || target > preset.max);
  return outside ? `${hint} ${t.targetOutside}` : hint;
}

function findStyle(styleId) {
  return STYLE_PRESETS.find((preset) => preset.id === styleId) ?? null;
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

/** Element ids on keg.html for each field. Text fields have an error slot, '<id>-error'. */
const FIELD_IDS = Object.freeze({
  style: 'style',
  targetVols: 'target-vols',
  tempC: 'temp-c',
});

function initPage(doc) {
  const byId = (id) => doc.getElementById(id);
  const field = (key) => byId(FIELD_IDS[key]);
  if (!field('targetVols') || !field('tempC') || !byId('pressure-bar')) return; // not the keg page
  const lang = langOf(doc);
  const t = textFor(lang);

  const out = {
    targetHint: byId('target-vols-hint'),
    prompt: byId('result-prompt'),
    noPressure: byId('note-no-pressure'),
    values: byId('result-values'),
    highPressure: byId('note-high-pressure'),
    bar: byId('pressure-bar'),
    psi: byId('pressure-psi'),
    announcer: byId('result-announce'),
  };

  // The style list comes from STYLE_PRESETS, so the menu and the maths always agree.
  const styleSelect = field('style');
  for (const preset of STYLE_PRESETS) addOption(styleSelect, preset.id, styleName(preset.id, lang));
  styleSelect.value = DEFAULT_VALUES.style;
  field('targetVols').value = DEFAULT_VALUES.targetVols;
  setText(out.noPressure, t.keg.noPressureNeeded);
  if (out.highPressure) setText(out.highPressure, t.keg.highPressure);

  // Hint ids from the HTML; the error id is added only while there is an error.
  const baseDescribedBy = new Map(FIELDS.map((key) => [key, field(key).getAttribute('aria-describedby') ?? '']));
  const touched = new Set();
  const readValues = () => ({
    style: styleSelect.value,
    targetVols: field('targetVols').value,
    tempC: field('tempC').value,
  });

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

    setText(out.targetHint, view.targetHint);
    setText(out.prompt, view.prompt);
    setHidden(out.prompt, view.prompt === '');
    setHidden(out.noPressure, !view.noPressureNeeded);
    setHidden(out.values, !view.hasResult);
    if (out.highPressure) setHidden(out.highPressure, !view.highPressure);
    if (view.hasResult) {
      setText(out.bar, view.barText);
      setText(out.psi, view.psiText);
    }
  };

  // Screen-reader line: worked out ANNOUNCE_DELAY_MS after the last change,
  // from what changed since the last time (kegAnnouncement()). The page's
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
      const line = kegAnnouncement(pending, announced, lang);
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
      view = computeKegView(readValues(), { touched, lang });
      paint(view);
    } catch (err) {
      setHidden(out.values, true);
      setHidden(out.noPressure, true);
      if (out.highPressure) setHidden(out.highPressure, true);
      setText(out.prompt, t.promptCheck);
      setHidden(out.prompt, false);
      if (announce) announceLater({ hasResult: false, noPressureNeeded: false, highPressure: false, errors: {}, prompt: t.promptCheck });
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

  // Picking a style fills in its usual target. Custom leaves the target as is.
  styleSelect.addEventListener('change', () => {
    const target = targetForStyle(styleSelect.value);
    if (target !== null) {
      field('targetVols').value = target;
      touched.add('targetVols');
    }
    render();
  });

  render({ announce: false });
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
