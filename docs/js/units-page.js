/**
 * Page wiring for the unit converter (docs/units.html and docs/th/units.html),
 * T34.
 *
 * Built like refractometer-page.js and keg-page.js, in two parts:
 *   1. computeUnitsView(rawValues, options): pure, no DOM. It takes the raw
 *      field values and the box the brewer typed in last in each group, and
 *      returns exactly what the page shows. Node can import it for tests.
 *   2. initPage(document): the DOM code. It runs only in a browser.
 *
 * The maths and the input checks live in units.js, the words this file
 * writes in i18n.js (under `units`). This file reads the boxes, rounds the
 * figures for display and decides what to show.
 *
 * Each group (temperature, volume, weight, pressure, gravity) has two boxes,
 * or three for weight (grams, ounces, pounds). The box the brewer types in
 * is the group's source: the page never writes into it, so the caret and
 * what they typed stay as they are. The other boxes of the group fill in
 * with the source converted and rounded (UNITS[unit].decimals). A blank
 * source, or one that holds only a sign so far ("-" or "+"), empties them.
 * A source the page can't use gets its message under it, and the other
 * boxes of its group empty: no figures for that group. Until the brewer
 * types in a group, its source is its first (metric) box.
 *
 * Minus buttons (T37): phone decimal keypads, the iPhone's among them, have
 * no minus key. So each box that takes figures below zero (°C, °F and °P,
 * SIGNED_FIELDS) has a button after it, '<id>-sign', that puts a minus in
 * front of the figure or takes it off (flipSign()). It is the one place the
 * page writes into a box the brewer is using, and only when they press it:
 * the figure stays as typed, and the caret stays where it was in it. The
 * sign is the plain hyphen-minus "-" that units.js takes, never the
 * typographic minus (U+2212), which it turns down. The box then becomes its
 * group's source, as if the brewer had typed the minus. Each button is a
 * toggle: aria-pressed is "true" while its box's figure starts with a minus,
 * whoever put it there. A mouse or finger on the button keeps the focus,
 * and so the keypad, in the box.
 *
 * Languages: the page's <html lang> picks English or Thai. The figures are
 * the same in both languages; only the words change. English error messages
 * are units.js's own; Thai ones are built from the error's field, code and
 * values.
 *
 * Screen readers: the boxes are not a live region, so nothing is re-read on
 * every key press. A short line goes into a hidden live region
 * (#result-announce) instead, ANNOUNCE_DELAY_MS after the brewer stops
 * typing, and only when there is something new to say (as on the ABV, keg
 * and refractometer pages). unitsAnnouncement() (pure) works out the line.
 *
 * Nothing is stored and nothing is sent: the page has no form and no link
 * that keeps the figures.
 */

import { GROUPS, RANGES, UNITS, UnitInputError, convert } from './units.js';
import { fill, langOf, textFor } from './i18n.js';

// ---------------------------------------------------------------------------
// Page constants
// ---------------------------------------------------------------------------

/** The groups, in page order. */
export const GROUP_ORDER = Object.freeze(Object.keys(GROUPS));

/** Every box, in page order. Each one can carry an error message. */
export const FIELDS = Object.freeze(GROUP_ORDER.flatMap((group) => GROUPS[group]));

/** The source of each group until the brewer types in it: its first, metric box. */
export const DEFAULT_SOURCES = Object.freeze(Object.fromEntries(GROUP_ORDER.map((group) => [group, GROUPS[group][0]])));

/** Element ids on units.html for each box. Each has an error slot, '<id>-error'. */
export const FIELD_IDS = Object.freeze({
  celsius: 'celsius',
  fahrenheit: 'fahrenheit',
  litres: 'litres',
  usGallons: 'us-gallons',
  grams: 'grams',
  ounces: 'ounces',
  pounds: 'pounds',
  bar: 'bar',
  psi: 'psi',
  sg: 'sg',
  plato: 'plato',
});

/**
 * The boxes that take figures below zero, from the limits in units.js: °C,
 * °F and °P. Each has a minus button after it on units.html, with the id
 * '<box id>-sign' (T37).
 */
export const SIGNED_FIELDS = Object.freeze(FIELDS.filter((unit) => RANGES[unit].min < 0));

/**
 * How long the page waits after the last key press before the screen-reader
 * line is read out, in ms. Each key press starts the wait again.
 */
export const ANNOUNCE_DELAY_MS = 1000;

// ---------------------------------------------------------------------------
// Pure part
// ---------------------------------------------------------------------------

/**
 * A figure as the page shows it: rounded to `decimals` places, never "-0.0"
 * (a figure just below 0 that rounds to 0 shows as "0.0"). The limits in
 * units.js keep every figure far from the size toFixed() writes in exponent
 * form.
 * @param {number} n
 * @param {number} decimals
 * @returns {string} e.g. '18.93'
 */
export function figureText(n, decimals) {
  const text = (n + 0).toFixed(decimals);
  return /^-0(\.0*)?$/.test(text) ? text.slice(1) : text;
}

/**
 * The words for an input error, in the page's language.
 * @param {UnitInputError} err From units.js.
 * @param {'en'|'th'} [lang='en']
 * @returns {string} English: the module's own message. Thai: the message for
 *   the error's field and code from i18n.js, filled with the error's values,
 *   or a catch-all for any other error.
 */
export function unitsErrorMessage(err, lang = 'en') {
  const t = textFor(lang);
  const template = ownValue(t.units.errors, `${err.field}.${err.code}`) ?? t.errorFallback;
  if (typeof template !== 'string') return err.message;
  return fill(template, { ...err.values });
}

/**
 * Everything the page shows for the given box values.
 *
 * @param {object} raw Raw box values, as strings from input.value, keyed by
 *   unit (FIELDS). Only each group's source is read; a missing source is blank.
 * @param {object} [options]
 * @param {Object<string, string>} [options.sources] For each group, the box
 *   the brewer typed in last, e.g. { temperature: 'fahrenheit' }. A group
 *   left out, or given a unit from another group, takes DEFAULT_SOURCES.
 * @param {'en'|'th'} [options.lang='en'] Language of the words.
 * @returns {{
 *   sources: Object<string, string>,
 *   filled: Object<string, string>,
 *   errors: Object<string, string>,
 *   results: Object<string, object|null>
 * }}
 *   sources is the source of every group. filled maps each box that is not
 *   a source to the text the page puts in it: the converted figure, rounded
 *   to UNITS[unit].decimals, or '' when the source is blank, holds only a
 *   sign so far, or can't be used. Never Infinity, NaN, "-0" or in exponent
 *   form. errors maps a source the page can't use to the message shown
 *   under it, one per box. A sign on its own is not an error: the brewer
 *   has pressed minus and is about to type the figure. results holds what
 *   convert() returned for each group, or null.
 */
export function computeUnitsView(raw = {}, options = {}) {
  const lang = options.lang === 'th' ? 'th' : 'en';
  const sources = sourcesFrom(options.sources);
  const filled = {};
  const errors = {};
  const results = {};

  for (const group of GROUP_ORDER) {
    const source = sources[group];
    const value = raw && typeof raw === 'object' ? ownValue(raw, source) : undefined;
    let result = null;
    if (!isEmpty(value) && !isSignOnly(value)) {
      try {
        result = convert(source, value);
      } catch (err) {
        if (!(err instanceof UnitInputError)) throw err; // a bug, not bad input
        errors[source] = unitsErrorMessage(err, lang);
      }
    }
    results[group] = result;
    for (const unit of GROUPS[group]) {
      if (unit !== source) filled[unit] = result ? figureText(result[unit], UNITS[unit].decimals) : '';
    }
  }

  return { sources, filled, errors, results };
}

/**
 * The short line a screen reader reads out once the brewer stops typing.
 * It says only what changed since the last line was worked out:
 *
 *   - Error messages that are new or worded differently, word for word, in
 *     page order.
 *   - Otherwise, for each group whose filled-in figures changed: those
 *     figures, e.g. "20.0 degrees Celsius." or, for weight, "453.6 grams,
 *     or 16.00 ounces." A group whose boxes were emptied gets nothing: the
 *     brewer cleared it.
 *
 * The page writes the line into its live region only when it differs from
 * the line already there, so the same words are never read out twice in a row.
 *
 * @param {object} view computeUnitsView() for the page now.
 * @param {object|null} [before] computeUnitsView() when the last line was
 *   worked out (or when the page opened). null: nothing before.
 * @param {'en'|'th'} [lang='en'] Language of the page.
 * @returns {string} The line, or '' when there is nothing new to say.
 */
export function unitsAnnouncement(view, before = null, lang = 'en') {
  const t = textFor(lang).units;
  const errorsBefore = before?.errors ?? {};
  const fresh = FIELDS.filter((unit) => hasOwn(view.errors, unit) && ownValue(errorsBefore, unit) !== view.errors[unit]);
  if (fresh.length > 0) return fresh.map((unit) => view.errors[unit]).join(' ');

  const lines = [];
  for (const group of GROUP_ORDER) {
    const boxes = GROUPS[group].filter((unit) => hasOwn(view.filled, unit));
    if (boxes.every((unit) => view.filled[unit] === '')) continue;
    if (!boxes.some((unit) => ownValue(before?.filled, unit) !== view.filled[unit])) continue;
    const figures = boxes.map((unit) => fill(t.figures[unit], { value: view.filled[unit] }));
    lines.push(figures.length === 1
      ? fill(t.announceOne, { figure: figures[0] })
      : fill(t.announceTwo, { first: figures[0], second: figures[1] }));
  }
  return lines.join(' ');
}

/**
 * What a box holds once its minus button is pressed (T37).
 *
 * The sign is the first character after any leading spaces. A minus there
 * comes off; a plus becomes a minus; otherwise a minus goes in front of the
 * figure. So "18" becomes "-18" and back, and an empty box gets "-" on its
 * own, ready for the figure. Everything else stays as typed. The minus is
 * the hyphen-minus "-" that units.js reads, never U+2212.
 *
 * @param {string} text What the box holds now.
 * @param {number|null} [start] Where the caret or selection starts, when the
 *   box has the focus. null (or anything that isn't a whole number): no caret.
 * @param {number|null} [end] Where the selection ends.
 * @returns {{ text: string, start: number|null, end: number|null }} The new
 *   text, and the caret moved with the figure, so it stays where it was in
 *   it: after the new minus when it was at the front, before the figure when
 *   it was just after the minus that came off. null where none was given.
 */
export function flipSign(text, start = null, end = null) {
  const before = typeof text === 'string' ? text : '';
  const at = before.length - before.trimStart().length;
  let after;
  let shift;
  if (before[at] === '-') {
    after = before.slice(0, at) + before.slice(at + 1);
    shift = -1;
  } else if (before[at] === '+') {
    after = `${before.slice(0, at)}-${before.slice(at + 1)}`;
    shift = 0;
  } else {
    after = `${before.slice(0, at)}-${before.slice(at)}`;
    shift = 1;
  }
  const move = (pos) => {
    if (!Number.isInteger(pos) || pos < 0) return null;
    if (pos < at) return pos;
    return Math.min(Math.max(pos + shift, at), after.length);
  };
  return { text: after, start: move(start), end: move(end) };
}

/**
 * True when a box's text starts with a minus, after any spaces: its minus
 * button shows as pressed.
 * @param {string} text
 * @returns {boolean}
 */
export function hasMinus(text) {
  return typeof text === 'string' && text.trimStart().startsWith('-');
}

/** DEFAULT_SOURCES, with each group's source from `given` when it is a box of that group. */
function sourcesFrom(given) {
  const sources = { ...DEFAULT_SOURCES };
  if (given && typeof given === 'object') {
    for (const group of GROUP_ORDER) {
      const unit = ownValue(given, group);
      if (GROUPS[group].includes(unit)) sources[group] = unit;
    }
  }
  return sources;
}

function isEmpty(value) {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

// "-" or "+" with nothing else but spaces: the start of a figure, not yet one.
function isSignOnly(value) {
  return typeof value === 'string' && /^\s*[+-]\s*$/.test(value);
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

function initPage(doc) {
  const byId = (id) => doc.getElementById(id);
  const field = (unit) => byId(FIELD_IDS[unit]);
  if (FIELDS.some((unit) => !field(unit))) return; // not the converter page
  const lang = langOf(doc);
  const t = textFor(lang);
  const announcer = byId('result-announce');

  // The box the brewer typed in last, per group.
  const sources = { ...DEFAULT_SOURCES };
  // Hint ids from the HTML; the error id is added only while there is an error.
  const baseDescribedBy = new Map(FIELDS.map((unit) => [unit, field(unit).getAttribute('aria-describedby') ?? '']));
  const readValues = () => Object.fromEntries(FIELDS.map((unit) => [unit, field(unit).value]));
  // The minus buttons on the page, by box (T37). A page without them still works.
  const signs = SIGNED_FIELDS.map((unit) => [unit, byId(`${FIELD_IDS[unit]}-sign`)]).filter(([, button]) => button);

  // Pressed while the box's figure starts with a minus, typed or filled in.
  const paintSigns = () => {
    for (const [unit, button] of signs) setAttr(button, 'aria-pressed', hasMinus(field(unit).value) ? 'true' : 'false');
  };

  const paint = (view) => {
    for (const unit of FIELDS) {
      const control = field(unit);
      // Only the boxes the page fills in; never the one being typed in.
      if (hasOwn(view.filled, unit)) setValue(control, view.filled[unit]);
      const message = view.errors[unit] ?? '';
      const errorEl = byId(`${FIELD_IDS[unit]}-error`);
      setText(errorEl, message);
      setHidden(errorEl, message === '');
      setAttr(control, 'aria-invalid', message ? 'true' : null);
      const ids = [baseDescribedBy.get(unit), message ? errorEl.id : ''].filter(Boolean).join(' ');
      setAttr(control, 'aria-describedby', ids || null);
    }
    paintSigns();
  };

  // Screen-reader line: worked out ANNOUNCE_DELAY_MS after the last change,
  // from what changed since the last time (unitsAnnouncement()). The page's
  // own window runs the timer.
  const win = doc.defaultView ?? globalThis;
  let announced = null; // the view the last line was worked out from
  let timer = null;
  const say = (lineFor) => {
    if (!announcer) return;
    if (timer !== null) win.clearTimeout(timer);
    timer = win.setTimeout(() => {
      timer = null;
      const line = lineFor();
      if (line !== '') setText(announcer, line);
    }, ANNOUNCE_DELAY_MS);
  };
  const announceLater = (view) => say(() => {
    const line = unitsAnnouncement(view, announced, lang);
    announced = view;
    return line;
  });

  // Last resort for a bug: empty the boxes the page fills in rather than
  // leave old figures in them, then let the error through so the browser
  // logs it. The opening render reads nothing out; it is what the first line
  // compares with.
  const render = ({ announce = true } = {}) => {
    let view;
    try {
      view = computeUnitsView(readValues(), { sources, lang });
      paint(view);
    } catch (err) {
      for (const unit of FIELDS) {
        if (sources[UNITS[unit].group] === unit) continue;
        try {
          setValue(field(unit), '');
        } catch {
          // A box that can't be read or written: go on with the others.
        }
      }
      try {
        paintSigns();
      } catch {
        // The error below is the one that counts.
      }
      if (announce) {
        say(() => {
          announced = null;
          return t.promptCheck;
        });
      }
      throw err;
    }
    if (announce) announceLater(view);
    else announced = view;
  };

  for (const unit of FIELDS) {
    field(unit).addEventListener('input', () => {
      sources[UNITS[unit].group] = unit;
      render();
    });
  }

  for (const [unit, button] of signs) {
    // A mouse or a finger: keep the focus, and so the phone's keypad, in the
    // box. A keyboard press doesn't come through here: the focus stays on
    // the button, as it does for any button.
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => {
      const control = field(unit);
      const focused = doc.activeElement === control;
      const next = flipSign(control.value, focused ? control.selectionStart : null, focused ? control.selectionEnd : null);
      control.value = next.text;
      if (focused && next.start !== null && next.end !== null && typeof control.setSelectionRange === 'function') {
        control.setSelectionRange(next.start, next.end);
      }
      // As if the brewer had typed the minus in the box.
      sources[UNITS[unit].group] = unit;
      render();
    });
  }

  render({ announce: false });
}

// Only touch the DOM when something changes. In the live region this also
// keeps a screen reader from reading the same line out twice in a row.
function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function setValue(el, value) {
  if (el.value !== value) el.value = value;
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
