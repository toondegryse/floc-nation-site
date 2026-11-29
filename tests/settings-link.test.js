// Tests for T27: the priming calculator's settings in the address (the URL
// fragment), the Copy link button, the Print bottling card button and the
// print stylesheet.
//
// Part 1 checks the pure functions in docs/js/calculator.js that write and
// read the fragment. Part 2 runs the page wiring (initPage) against a small
// stand-in DOM and window, with a stand-in address bar, history, clipboard
// and print. Part 3 checks the static HTML and the print rules in site.css.
// Node's built-in runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ANNOUNCE_DELAY_MS,
  CUSTOM_BOTTLE,
  DEFAULT_VALUES,
  MAX_FRAGMENT_LENGTH,
  MAX_SETTING_LENGTH,
  REPEAT_DELAY_MS,
  SETTINGS_KEYS,
  STYLE_CODES,
  computeView,
  readSettingsFragment,
  settingsFragment,
  shareLink,
  targetForStyle,
  withFragment,
} from '../docs/js/calculator.js';
import { BOTTLE_SIZES_ML, STYLE_PRESETS, calculatePriming } from '../docs/js/priming.js';
import { TEXT } from '../docs/js/i18n.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const PAGES = { en: read('../docs/calculator.html'), th: read('../docs/th/calculator.html') };
const CSS = read('../docs/css/site.css');
const CALCULATOR_JS = read('../docs/js/calculator.js');
const THAI_MD = read('../THAI.md');

// PROJECT.md reference cases (dextrose, 330 ml), with the figures copied
// from its table, so a change to the maths shows here too.
const REFERENCE_CASES = [
  { litres: '20', tempC: '20', targetVols: '2.4', batch: '123.1', perBottle: '2.03' },
  { litres: '10', tempC: '25', targetVols: '2.6', batch: '73.7', perBottle: '2.43' },
  { litres: '23', tempC: '30', targetVols: '3.5', batch: '257.9', perBottle: '3.70' },
];

// A valid page state: the first reference case.
const BASE = {
  litres: '20',
  bottleSize: '330',
  customBottleMl: '',
  style: 'american-ale-ipa',
  targetVols: '2.4',
  tempC: '20',
  sugar: 'dextrose',
};
const BASE_FRAGMENT = 'l=20&t=20&s=american&v=2.4&b=330&sugar=dextrose';

const LANG_NAME = { en: 'English', th: 'Thai' };

/** Field values a fragment gives, filled out with the values the page opens with. */
function pageValues(hash) {
  const { values } = readSettingsFragment(hash);
  const style = values.style ?? DEFAULT_VALUES.style;
  return {
    ...DEFAULT_VALUES,
    targetVols: targetForStyle(style) ?? DEFAULT_VALUES.targetVols,
    ...values,
  };
}

/** A small seeded random number generator, so the random tests always run the same. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ==========================================================================
// Part 1: writing and reading the fragment (pure)
// ==========================================================================

describe('settingsFragment(): the settings as an address fragment (T27)', () => {
  test(`the first reference case writes ${BASE_FRAGMENT}`, () => {
    assert.equal(settingsFragment(BASE), BASE_FRAGMENT);
  });

  test('keys are short and come in a fixed order: l, t, s, v, b, ml, sugar', () => {
    assert.deepEqual(Object.values(SETTINGS_KEYS), ['l', 't', 's', 'v', 'b', 'ml', 'sugar']);
    const fragment = settingsFragment({ ...BASE, bottleSize: CUSTOM_BOTTLE, customBottleMl: '750' });
    assert.deepEqual(fragment.split('&').map((p) => p.split('=')[0]), ['l', 't', 's', 'v', 'b', 'ml', 'sugar']);
  });

  test('the page as it opens writes only the style, target, bottle and sugar (empty fields are left out)', () => {
    assert.equal(settingsFragment(DEFAULT_VALUES), 's=american&v=2.4&b=330&sugar=dextrose');
    assert.equal(settingsFragment({}), 's=american&v=2.4&b=330&sugar=dextrose');
  });

  test('a custom bottle writes b=custom and its size as ml; a listed bottle writes no ml', () => {
    assert.equal(settingsFragment({ ...BASE, bottleSize: CUSTOM_BOTTLE, customBottleMl: '750' }), 'l=20&t=20&s=american&v=2.4&b=custom&ml=750&sugar=dextrose');
    assert.equal(settingsFragment({ ...BASE, bottleSize: CUSTOM_BOTTLE, customBottleMl: '' }), 'l=20&t=20&s=american&v=2.4&b=custom&sugar=dextrose');
    assert.equal(settingsFragment({ ...BASE, bottleSize: '500', customBottleMl: '750' }), 'l=20&t=20&s=american&v=2.4&b=500&sugar=dextrose');
  });

  test('every style in STYLE_PRESETS has its own short, readable name', () => {
    assert.deepEqual(Object.keys(STYLE_CODES).sort(), STYLE_PRESETS.map((p) => p.id).sort());
    const codes = Object.values(STYLE_CODES);
    assert.equal(new Set(codes).size, codes.length, 'no two styles share a name');
    for (const code of codes) assert.match(code, /^[a-z]{1,12}$/, code);
    assert.equal(settingsFragment({ ...BASE, style: 'wheat', targetVols: '3.5' }), 'l=20&t=20&s=wheat&v=3.5&b=330&sugar=dextrose');
  });

  test('table sugar writes sugar=table', () => {
    assert.match(settingsFragment({ ...BASE, sugar: 'table' }), /&sugar=table$/);
  });

  test('text the address can\'t hold is left out: letters, hex, script-looking text, over 24 characters, blanks', () => {
    for (const bad of ['abc', '0x14', '<script>alert(1)</script>', '"><img src=x>', '2 0', '1'.repeat(MAX_SETTING_LENGTH + 1), '', '   ', '२०']) {
      const fragment = settingsFragment({ ...BASE, litres: bad });
      assert.ok(!fragment.split('&').some((p) => p.startsWith('l=')), `${JSON.stringify(bad)}: ${fragment}`);
    }
    assert.match(settingsFragment({ ...BASE, litres: '1'.repeat(MAX_SETTING_LENGTH) }), /^l=1{24}&/);
  });

  test('an unknown style, bottle size or sugar is left out', () => {
    assert.equal(settingsFragment({ ...BASE, style: 'lambic', bottleSize: '331', sugar: 'honey' }), 'l=20&t=20&v=2.4');
  });

  test('spaces around a number are dropped, and + and , are percent-encoded', () => {
    assert.match(settingsFragment({ ...BASE, litres: ' 20 ' }), /^l=20&/);
    assert.match(settingsFragment({ ...BASE, litres: '1e+1' }), /^l=1e%2B1&/);
    assert.match(settingsFragment({ ...BASE, targetVols: '2,4' }), /&v=2%2C4&/);
  });

  test('bad numbers the page shows a message for are kept, so the link opens on the same message', () => {
    assert.match(settingsFragment({ ...BASE, litres: '0', tempC: '45', targetVols: '-1' }), /^l=0&t=45&s=american&v=-1&/);
  });

  test('random field text never puts anything but keys, =, & and plain characters in the fragment', () => {
    const rand = seeded(27);
    const chars = '0123456789.,+-eE xX<>"\'&=#%?/\\;:abc\u0000\n\t๐\u{1F37A}';
    const text = () => Array.from({ length: Math.floor(rand() * 30) }, () => chars[Math.floor(rand() * chars.length)]).join('');
    for (let i = 0; i < 2000; i += 1) {
      const raw = { litres: text(), tempC: text(), targetVols: text(), customBottleMl: text(), bottleSize: rand() < 0.5 ? CUSTOM_BOTTLE : '330' };
      const fragment = settingsFragment(raw);
      assert.match(fragment, /^([a-z]+=[A-Za-z0-9.%-]+)(&[a-z]+=[A-Za-z0-9.%-]+)*$/, JSON.stringify(raw));
      assert.ok(fragment.length <= MAX_FRAGMENT_LENGTH, 'short enough to be read back');
    }
  });
});

describe('readSettingsFragment(): reading the settings back (T27)', () => {
  test('reads the first reference case, with or without the #', () => {
    const expected = { litres: '20', tempC: '20', style: 'american-ale-ipa', targetVols: '2.4', bottleSize: '330', sugar: 'dextrose' };
    assert.deepEqual(readSettingsFragment(`#${BASE_FRAGMENT}`), { found: true, values: expected });
    assert.deepEqual(readSettingsFragment(BASE_FRAGMENT), { found: true, values: expected });
  });

  test('round trip: every style, bottle size and sugar, the reference cases and a custom bottle come back as they were', () => {
    const states = [];
    for (const c of REFERENCE_CASES) {
      for (const preset of STYLE_PRESETS) {
        for (const bottleSize of [...BOTTLE_SIZES_ML.map(String), CUSTOM_BOTTLE]) {
          for (const sugar of ['dextrose', 'table']) {
            states.push({
              litres: c.litres,
              tempC: c.tempC,
              targetVols: c.targetVols,
              style: preset.id,
              bottleSize,
              customBottleMl: bottleSize === CUSTOM_BOTTLE ? '750' : '',
              sugar,
            });
          }
        }
      }
    }
    for (const state of states) {
      const fragment = settingsFragment(state);
      assert.deepEqual(pageValues(`#${fragment}`), state, fragment);
      assert.equal(settingsFragment(pageValues(fragment)), fragment, 'writing it again gives the same fragment');
    }
  });

  test('round trip: the page shows the same figures, notes and messages for the fields and for their link', () => {
    const states = [
      BASE,
      ...REFERENCE_CASES.map((c) => ({ ...BASE, litres: c.litres, tempC: c.tempC, targetVols: c.targetVols })),
      { ...BASE, targetVols: '0.5' },
      { ...BASE, sugar: 'table', bottleSize: CUSTOM_BOTTLE, customBottleMl: '1000' },
      { ...BASE, litres: '0' },
      { ...BASE, tempC: '45', targetVols: '2,4' },
      { ...BASE, litres: '' },
    ];
    for (const state of states) {
      const fromLink = pageValues(settingsFragment(state));
      const touched = new Set(['litres', 'tempC', 'targetVols', 'customBottleMl']);
      assert.deepEqual(computeView(fromLink, { touched }), computeView(state, { touched }), JSON.stringify(state));
    }
  });

  test('the PROJECT.md reference cases opened from a link give the PROJECT.md figures', () => {
    for (const c of REFERENCE_CASES) {
      const v = computeView(pageValues(`#l=${c.litres}&t=${c.tempC}&s=custom&v=${c.targetVols}&b=330&sugar=dextrose`));
      assert.equal(v.batchText, c.batch);
      assert.equal(v.perBottleText, c.perBottle);
    }
  });

  test('no fragment, an empty one and the skip link (#main) are not settings', () => {
    for (const hash of ['', '#', '#main', 'main', '#top', '#:~:text=priming', undefined, null, 42]) {
      assert.deepEqual(readSettingsFragment(hash), { found: false, values: {} }, String(hash));
    }
  });

  test('unknown keys are ignored; a known key next to them still counts', () => {
    assert.deepEqual(readSettingsFragment('#utm_source=x&fbclid=y&l=20&q=<b>'), { found: true, values: { litres: '20' } });
  });

  test('keys are exact: L=20, "l =20", %6C=20 and l.x=20 are not settings', () => {
    for (const hash of ['#L=20', '#l =20', '#%6C=20', '#l.x=20', '#litres=20']) {
      assert.deepEqual(readSettingsFragment(hash), { found: false, values: {} }, hash);
    }
  });

  test('__proto__, constructor, toString and hasOwnProperty are unknown keys and change nothing', () => {
    const r = readSettingsFragment('#__proto__=1&constructor=2&toString=3&hasOwnProperty=4&prototype=5');
    assert.deepEqual(r, { found: false, values: {} });
    assert.equal(Object.getPrototypeOf(r.values), Object.prototype);
    assert.equal({}.polluted, undefined);
  });

  test('a known key with no value or an empty value is settings, with nothing to fill in', () => {
    assert.deepEqual(readSettingsFragment('#l'), { found: true, values: {} });
    assert.deepEqual(readSettingsFragment('#l=&t='), { found: true, values: {} });
  });

  test('number values that are not plain digits keep the opening value: letters, hex, script-looking text, spaces inside', () => {
    for (const bad of ['abc', '0x14', '0b10100', 'Infinity', 'NaN', '%3Cscript%3Ealert(1)%3C%2Fscript%3E', '%22%3E%3Cimg%20src%3Dx%3E', '2%200', 'javascript:alert(1)', '%E0%B9%92%E0%B9%90']) {
      for (const key of ['l', 't', 'v']) {
        assert.deepEqual(readSettingsFragment(`#${key}=${bad}`).values, {}, `${key}=${bad}`);
      }
      assert.deepEqual(readSettingsFragment(`#b=custom&ml=${bad}`).values, { bottleSize: CUSTOM_BOTTLE }, `ml=${bad}`);
    }
  });

  test('number values that are bad numbers go into the field, so it shows its own message, as if typed', () => {
    const cases = [
      ['#l=0', 'litres', 'Beer volume must be more than 0 litres.'],
      ['#l=-5', 'litres', 'Beer volume must be more than 0 litres.'],
      ['#l=20000', 'litres', 'Beer volume must be 10000 litres or less.'],
      ['#t=45', 'tempC', 'Temperature must be between 0 and 40 °C.'],
      ['#v=2%2C4', 'targetVols', 'Target CO2 must be a number.'],
      ['#l=1e309', 'litres', 'Beer volume must be a number.'],
      ['#l=--', 'litres', 'Beer volume must be a number.'],
      ['#b=custom&ml=0', 'customBottleMl', 'Bottle size must be more than 0 ml.'],
    ];
    for (const [hash, fieldKey, message] of cases) {
      const v = computeView({ ...BASE, ...readSettingsFragment(hash).values });
      assert.equal(v.errors[fieldKey], message, hash);
      assert.equal(v.hasResult, false, hash);
    }
  });

  test('spaces around a number and a + stay as typed: %20 is trimmed, + is a plus, not a space', () => {
    assert.deepEqual(readSettingsFragment('#l=%2020%20').values, { litres: '20' });
    assert.deepEqual(readSettingsFragment('#l=+20&t=1e+1').values, { litres: '+20', tempC: '1e+1' });
    assert.deepEqual(readSettingsFragment('#l=1e%2B1').values, { litres: '1e+1' });
  });

  test(`a number value over ${MAX_SETTING_LENGTH} characters keeps the opening value`, () => {
    assert.deepEqual(readSettingsFragment(`#l=${'1'.repeat(MAX_SETTING_LENGTH)}`).values, { litres: '1'.repeat(MAX_SETTING_LENGTH) });
    assert.deepEqual(readSettingsFragment(`#l=${'1'.repeat(MAX_SETTING_LENGTH + 1)}&t=20`).values, { tempC: '20' });
    assert.deepEqual(readSettingsFragment(`#l=${'%31'.repeat(MAX_SETTING_LENGTH + 1)}&t=20`).values, { tempC: '20' });
  });

  test(`a fragment over ${MAX_FRAGMENT_LENGTH} characters is ignored as a whole, so a value cut short is never read`, () => {
    const long = `#l=20&t=20&junk=${'x'.repeat(MAX_FRAGMENT_LENGTH)}`;
    assert.deepEqual(readSettingsFragment(long), { found: false, values: {} });
    const justFits = `#l=20&x=${'y'.repeat(MAX_FRAGMENT_LENGTH - 'l=20&x='.length)}`;
    assert.deepEqual(readSettingsFragment(justFits).values, { litres: '20' });
  });

  test('badly encoded values are ignored without throwing', () => {
    for (const hash of ['#l=%', '#l=%2', '#l=%zz', '#l=%E0%A4', '#l=%C0%80', '#s=%FF', '#sugar=%']) {
      assert.doesNotThrow(() => readSettingsFragment(hash), hash);
      assert.deepEqual(readSettingsFragment(hash), { found: true, values: {} }, hash);
    }
  });

  test('a style, bottle size or sugar that isn\'t on the page keeps the opening value', () => {
    for (const hash of ['#s=lambic', '#s=American', '#s=', '#s=custom%00', '#b=331', '#b=330ml', '#b=CUSTOM', '#b=0x14A', '#sugar=honey', '#sugar=Table', '#sugar=__proto__', '#s=__proto__', '#s=toString']) {
      assert.deepEqual(readSettingsFragment(hash), { found: true, values: {} }, hash);
    }
  });

  test('s takes the short name or the STYLE_PRESETS id', () => {
    for (const preset of STYLE_PRESETS) {
      assert.equal(readSettingsFragment(`#s=${STYLE_CODES[preset.id]}`).values.style, preset.id);
      assert.equal(readSettingsFragment(`#s=${preset.id}`).values.style, preset.id);
    }
  });

  test('ml is used only with b=custom', () => {
    assert.deepEqual(readSettingsFragment('#ml=750').values, {});
    assert.deepEqual(readSettingsFragment('#b=500&ml=750').values, { bottleSize: '500' });
    assert.deepEqual(readSettingsFragment('#ml=750&b=custom').values, { bottleSize: CUSTOM_BOTTLE, customBottleMl: '750' });
  });

  test('a key that comes twice: the first one counts, even when it is bad', () => {
    assert.deepEqual(readSettingsFragment('#l=20&l=30').values, { litres: '20' });
    assert.deepEqual(readSettingsFragment('#l=abc&l=30').values, {});
  });

  test('random fragments never throw and only give values the page can use', () => {
    const rand = seeded(29);
    const pieces = ['l', 't', 's', 'v', 'b', 'ml', 'sugar', '=', '&', '#', '%', '%2', '%3C', '%E0%B8', '0', '1', '20', '.', ',', '+', '-', 'e', 'x', '<', '>', '"', "'", 'custom', 'wheat', 'table', '330', '__proto__', ' ', '\u0000', 'ก'];
    const styleIds = new Set(STYLE_PRESETS.map((p) => p.id));
    for (let i = 0; i < 5000; i += 1) {
      const hash = Array.from({ length: Math.floor(rand() * 40) }, () => pieces[Math.floor(rand() * pieces.length)]).join('');
      let r;
      assert.doesNotThrow(() => { r = readSettingsFragment(hash); }, hash);
      for (const [key, value] of Object.entries(r.values)) {
        assert.equal(typeof value, 'string', hash);
        if (key === 'style') assert.ok(styleIds.has(value), hash);
        else if (key === 'bottleSize') assert.ok(['330', '500', '620', '640', 'custom'].includes(value), hash);
        else if (key === 'sugar') assert.ok(['dextrose', 'table'].includes(value), hash);
        else {
          assert.ok(['litres', 'tempC', 'targetVols', 'customBottleMl'].includes(key), `${hash}: ${key}`);
          assert.match(value, /^[0-9.,+\-eE]{1,24}$/, hash);
        }
      }
      // Whatever came in, computeView takes it without throwing.
      assert.doesNotThrow(() => computeView({ ...DEFAULT_VALUES, ...r.values }), hash);
    }
  });
});

describe('withFragment() and shareLink() (T27)', () => {
  test('withFragment puts the fragment on an address, replacing any old one', () => {
    assert.equal(withFragment('th/calculator.html', BASE_FRAGMENT), `th/calculator.html#${BASE_FRAGMENT}`);
    assert.equal(withFragment(`../calculator.html#l=1`, BASE_FRAGMENT), `../calculator.html#${BASE_FRAGMENT}`);
    assert.equal(withFragment('../calculator.html#l=1', ''), '../calculator.html');
    assert.equal(withFragment(undefined, 'l=1'), '#l=1');
  });

  test('shareLink is the page address with the settings, without any ?query or old fragment', () => {
    const page = 'https://toondegryse.github.io/floc-nation-site/calculator.html';
    assert.equal(shareLink(`${page}?fbclid=abc#l=1`, BASE_FRAGMENT), `${page}#${BASE_FRAGMENT}`);
    assert.equal(shareLink(page, BASE_FRAGMENT), `${page}#${BASE_FRAGMENT}`);
    assert.equal(shareLink(`${page}#main`, BASE_FRAGMENT), `${page}#${BASE_FRAGMENT}`);
  });
});

describe('computeView(): what the printed bottling card lists (T27)', () => {
  test('the first reference case lists its settings, in English and in Thai', () => {
    assert.deepEqual(computeView(BASE).card, {
      litres: '20', tempC: '20', style: 'American ales and IPA', targetVols: '2.4', bottle: '330 ml', sugar: 'Dextrose',
    });
    assert.deepEqual(computeView(BASE, { lang: 'th' }).card, {
      litres: '20', tempC: '20', style: 'เอลอเมริกันและ IPA', targetVols: '2.4', bottle: '330 มล.', sugar: 'เดกซ์โทรส',
    });
  });

  test('a custom bottle and table sugar show as the page names them', () => {
    const card = computeView({ ...BASE, bottleSize: CUSTOM_BOTTLE, customBottleMl: '750', sugar: 'table', style: 'custom' }).card;
    assert.equal(card.bottle, '750 ml');
    assert.equal(card.sugar, 'Table sugar');
    assert.equal(card.style, 'Custom');
  });

  test('numbers show the way the calculator read them (" 20 ", "2e1", "+20" and "20.0" are 20; ".5" is 0.5)', () => {
    for (const typed of [' 20 ', '2e1', '+20', '20.0']) assert.equal(computeView({ ...BASE, litres: typed }).card.litres, '20', typed);
    assert.equal(computeView({ ...BASE, targetVols: '.5', tempC: '-0' }).card.targetVols, '0.5');
    assert.equal(computeView({ ...BASE, tempC: '-0' }).card.tempC, '0');
  });

  test('the card has the result\'s safety notes: the high-pressure and no-sugar notes stay on the view', () => {
    assert.deepEqual(computeView({ ...BASE, targetVols: '3.5' }).notes, [TEXT.en.notes.highPressure]);
    assert.ok(computeView({ ...BASE, targetVols: '3.5' }).card);
  });

  test('no result, no card', () => {
    for (const bad of [{ litres: '' }, { litres: '0' }, { tempC: '45' }, { sugar: 'honey' }]) {
      assert.equal(computeView({ ...BASE, ...bad }).card, null, JSON.stringify(bad));
    }
  });
});

// ==========================================================================
// Part 2: the page wiring, run against a stand-in DOM and window
// ==========================================================================
//
// Elements from the page HTML with their ids and attributes, value, hidden,
// textContent, attributes, events, focus and selection; <select> elements
// that only take a value one of their options has. The window has a clock
// that runs only when the test moves it on, an address bar (location), a
// history that records replaceState and refuses pushState, a clipboard and
// print.

class FakeElement {
  constructor(doc, tagName, attrs = {}) {
    this.ownerDocument = doc;
    this.tagName = tagName.toUpperCase();
    this.attrs = new Map(Object.entries(attrs));
    this.id = attrs.id ?? '';
    this.hidden = 'hidden' in attrs;
    this.checked = 'checked' in attrs;
    if (this.tagName !== 'SELECT') this.value = attrs.value ?? '';
    this.textContent = '';
    this.children = [];
    this.listeners = new Map();
    this.selection = null;
  }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  hasAttribute(name) { return this.attrs.has(name); }
  removeAttribute(name) { this.attrs.delete(name); }
  append(child) { this.children.push(child); }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  fire(type) {
    for (const fn of this.listeners.get(type) ?? []) fn({ type, target: this });
  }
  focus() { this.ownerDocument.activeElement = this; }
  select() { this.selection = [0, String(this.value).length]; }
  setSelectionRange(start, end) { this.selection = [start, end]; }
}

class FakeSelect extends FakeElement {
  selected = '';
  get value() { return this.selected; }
  set value(v) { this.selected = this.children.some((o) => o.value === String(v)) ? String(v) : ''; }
  append(child) {
    super.append(child);
    if (this.children.length === 1) this.selected = child.value;
  }
}

function matchesSelector(el, selector) {
  const m = selector.match(/^([a-z]*)((?:\[[^\]]+\])*)$/i);
  if (!m) throw new Error(`stand-in DOM can't read the selector ${selector}`);
  if (m[1] && el.tagName !== m[1].toUpperCase()) return false;
  for (const [, name, value] of m[2].matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)) {
    if (value === undefined ? !el.hasAttribute(name) : el.getAttribute(name) !== value) return false;
  }
  return true;
}

function makeElement(doc, tag, attrs = {}) {
  const lower = tag.toLowerCase();
  return lower === 'select' ? new FakeSelect(doc, lower, attrs) : new FakeElement(doc, lower, attrs);
}

/**
 * The stand-in window.
 * @param {object} options
 * @param {string} options.href The address the page opens at.
 * @param {'ok'|'refuse'|'none'|'throw'} [options.clipboard='ok'] How the clipboard behaves.
 * @param {boolean} [options.refuseReplace=false] replaceState throws, as Safari does after 100 changes.
 */
function makeWindow({ href, clipboard = 'ok', refuseReplace = false }) {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  let url = new URL(href);
  const listeners = new Map();
  const win = {
    setTimeout(fn, ms = 0) {
      const id = nextId++;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    tick(ms) {
      const end = now + ms;
      for (;;) {
        const [due] = [...timers].filter(([, x]) => x.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0]);
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = end;
    },
    pending: () => timers.size,
    location: {
      get href() { return url.href; },
      get hash() { return url.hash; },
    },
    replaced: [],
    history: {
      state: null,
      length: 1,
      replaceState(state, title, to) {
        if (refuseReplace) throw new Error('SecurityError: too many calls');
        win.replaced.push(to);
        url = new URL(to, url);
      },
      pushState() { throw new Error('pushState must not be used'); },
    },
    copied: [],
    printed: 0,
    print() { win.printed += 1; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    /** Moves to a new fragment the way the address bar or a #link does, then fires hashchange. */
    goToHash(hash) {
      url = new URL(hash, url);
      win.history.length += 1;
      for (const fn of listeners.get('hashchange') ?? []) fn({ type: 'hashchange' });
    },
  };
  if (clipboard !== 'none') {
    win.navigator = {
      clipboard: {
        writeText(text) {
          if (clipboard === 'throw') throw new Error('NotAllowedError');
          win.copied.push(text);
          return clipboard === 'refuse' ? Promise.reject(new Error('NotAllowedError')) : Promise.resolve();
        },
      },
    };
  } else {
    win.navigator = {};
  }
  return win;
}

function buildDocument(html, win) {
  const all = [];
  const byId = new Map();
  const doc = {
    readyState: 'complete',
    defaultView: win,
    activeElement: null,
    getElementById: (id) => byId.get(id) ?? null,
    querySelectorAll: (selector) => all.filter((el) => matchesSelector(el, selector)),
    createElement: (tag) => makeElement(doc, tag),
    addEventListener() {},
    all,
  };
  for (const [, tag, attrText = ''] of html.matchAll(/<([a-zA-Z][a-zA-Z0-9]*)(\s[^>]*)?>/g)) {
    const attrs = {};
    for (const [, name, value] of attrText.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*"([^"]*)")?/g)) {
      attrs[name] = value ?? '';
    }
    const el = makeElement(doc, tag, attrs);
    all.push(el);
    if (attrs.id) byId.set(attrs.id, el);
  }
  doc.documentElement = all.find((el) => el.tagName === 'HTML') ?? null;
  return doc;
}

const PAGE_HREF = {
  en: 'https://toondegryse.github.io/floc-nation-site/calculator.html',
  th: 'https://toondegryse.github.io/floc-nation-site/th/calculator.html',
};
const LANG_SWITCH_BASE = { en: 'th/calculator.html', th: '../calculator.html' };

let pageCount = 0;

/** Opens a page at an address (hash: the part from the #), with a fresh copy of calculator.js. */
async function openPage(lang, { hash = '', query = '', clipboard, refuseReplace } = {}) {
  const win = makeWindow({ href: `${PAGE_HREF[lang]}${query}${hash}`, clipboard, refuseReplace });
  const doc = buildDocument(PAGES[lang], win);
  const el = (id) => {
    const found = doc.getElementById(id);
    assert.ok(found, `#${id} is on the page`);
    return found;
  };
  // Records every line written into the live region.
  const lines = [];
  const announcer = el('result-announce');
  let spoken = '';
  Object.defineProperty(announcer, 'textContent', {
    get: () => spoken,
    set: (v) => { spoken = v; lines.push(v); },
    configurable: true,
  });
  globalThis.document = doc;
  try {
    pageCount += 1;
    await import(`../docs/js/calculator.js?t27=${pageCount}`);
  } finally {
    delete globalThis.document;
  }
  return {
    win,
    doc,
    el,
    lines,
    spoken: () => spoken,
    type(id, value) { el(id).value = value; el(id).fire('input'); },
    leave(id) { el(id).fire('blur'); },
    pick(id, value) { el(id).value = value; assert.equal(el(id).value, value, `#${id} has an option ${value}`); el(id).fire('change'); },
    pickSugar(value) {
      const radios = doc.querySelectorAll('input[type="radio"][name="sugar"]');
      for (const r of radios) r.checked = r.value === value;
      radios.find((r) => r.value === value).fire('change');
    },
    press(id) { el(id).fire('click'); },
    shown: (id) => !el(id).hidden,
    text: (id) => el(id).textContent,
    hash: () => win.location.hash,
    langHref: () => el('lang-switch').getAttribute('href'),
    sugar: () => doc.querySelectorAll('input[type="radio"][name="sugar"]').find((r) => r.checked)?.value,
    wait(ms) { win.tick(ms); },
  };
}

/** Lets promises (the clipboard) settle. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

const fragmentFor = (c, extra = '') => `#l=${c.litres}&t=${c.tempC}&s=custom&v=${c.targetVols}&b=330&sugar=dextrose${extra}`;

describe('page wiring: opening an address with settings (stand-in DOM, T27)', () => {
  for (const lang of ['en', 'th']) {
    const name = LANG_NAME[lang];

    test(`${name} page: each PROJECT.md reference case opened from its address fills the fields and shows its figures`, async () => {
      for (const c of REFERENCE_CASES) {
        const page = await openPage(lang, { hash: fragmentFor(c) });
        assert.equal(page.el('litres').value, c.litres);
        assert.equal(page.el('temp-c').value, c.tempC);
        assert.equal(page.el('target-vols').value, c.targetVols);
        assert.equal(page.el('style').value, 'custom');
        assert.equal(page.el('bottle-size').value, '330');
        assert.equal(page.sugar(), 'dextrose');
        assert.ok(page.shown('result-values'), 'figures shown');
        assert.equal(page.text('batch-grams'), c.batch);
        assert.equal(page.text('per-bottle-grams'), c.perBottle);
        assert.ok(!page.shown('result-prompt'));
      }
    });

    test(`${name} page: opening with settings reads nothing out, the same as opening without, and leaves no timer`, async () => {
      for (const hash of [`#${BASE_FRAGMENT}`, '']) {
        const page = await openPage(lang, { hash });
        page.wait(10 * ANNOUNCE_DELAY_MS);
        assert.deepEqual(page.lines, [], hash);
        assert.equal(page.win.pending(), 0, hash);
      }
    });

    test(`${name} page: after opening with settings, the next change reads out only what is new`, async () => {
      const page = await openPage(lang, { hash: `#${BASE_FRAGMENT}` });
      page.type('litres', '10');
      page.wait(ANNOUNCE_DELAY_MS);
      const r = calculatePriming({ litres: 10, tempC: 20, targetVols: 2.4, bottleMl: 330 });
      const line = { en: `${r.batchGrams.toFixed(1)} grams for the whole batch, ${r.perBottleGrams.toFixed(2)} grams per bottle.`, th: `${r.batchGrams.toFixed(1)} กรัมสำหรับทั้งแบตช์ ${r.perBottleGrams.toFixed(2)} กรัมต่อขวด` }[lang];
      assert.deepEqual(page.lines, [line]);
    });

    test(`${name} page: a custom bottle, table sugar and a style come back from the address`, async () => {
      const page = await openPage(lang, { hash: '#l=23&t=30&s=wheat&b=custom&ml=750&sugar=table' });
      assert.equal(page.el('style').value, 'wheat');
      assert.equal(page.el('target-vols').value, '3.5', 'the style fills in its target when v is left out');
      assert.equal(page.el('bottle-size').value, CUSTOM_BOTTLE);
      assert.ok(page.shown('custom-bottle'));
      assert.equal(page.el('custom-bottle-ml').value, '750');
      assert.equal(page.sugar(), 'table');
      const r = calculatePriming({ litres: 23, tempC: 30, targetVols: 3.5, bottleMl: 750, sugar: 'table' });
      assert.equal(page.text('batch-grams'), r.batchGrams.toFixed(1));
      assert.equal(page.text('per-bottle-grams'), r.perBottleGrams.toFixed(2));
      assert.ok(page.shown('note-high-pressure'), 'the safety note that applies');
    });

    test(`${name} page: a field the address leaves out keeps its opening value and the prompt asks for it`, async () => {
      const page = await openPage(lang, { hash: '#t=20' });
      assert.equal(page.el('litres').value, '');
      assert.ok(!page.shown('litres-error'), 'no error for a field the brewer has not reached');
      assert.ok(page.shown('result-prompt'));
      assert.equal(page.text('result-prompt'), lang === 'en' ? 'Fill in the beer volume to see how much sugar to add.' : 'กรอกปริมาณเบียร์ เพื่อดูว่าต้องใส่น้ำตาลเท่าไร');
    });

    test(`${name} page: opening with settings writes the address out in full and the language switch carries it`, async () => {
      const page = await openPage(lang, { hash: '#t=20&utm_source=x&l=20' });
      assert.equal(page.hash(), `#${BASE_FRAGMENT}`, 'unknown keys dropped, keys in order');
      assert.deepEqual(page.win.replaced, [`#${BASE_FRAGMENT}`]);
      assert.equal(page.langHref(), `${LANG_SWITCH_BASE[lang]}#${BASE_FRAGMENT}`);
    });

    test(`${name} page: an address already in full is not written again`, async () => {
      const page = await openPage(lang, { hash: `#${BASE_FRAGMENT}` });
      assert.deepEqual(page.win.replaced, []);
      assert.equal(page.langHref(), `${LANG_SWITCH_BASE[lang]}#${BASE_FRAGMENT}`);
    });

    test(`${name} page: opening without settings (or with #main) leaves the address and the language switch as they are`, async () => {
      for (const hash of ['', '#main']) {
        const page = await openPage(lang, { hash });
        assert.deepEqual(page.win.replaced, [], hash);
        assert.equal(page.hash(), hash, hash);
        assert.equal(page.langHref(), LANG_SWITCH_BASE[lang], hash);
        assert.equal(page.el('target-vols').value, '2.4');
      }
    });
  }
});

describe('page wiring: odd addresses are handled like bad typing (stand-in DOM, T27)', () => {
  const ODD = [
    '#l=abc&t=20',
    '#l=0x14&t=20',
    '#l=%3Cscript%3Ealert(1)%3C%2Fscript%3E&t=20',
    '#l=%22%3E%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E&t=20',
    `#l=${'9'.repeat(200)}&t=20`,
    `#l=20&t=20&x=${'<b>'.repeat(400)}`,
    '#s=<script>&b=<b>&sugar=<i>&ml=<u>',
    '#l=%&t=%E0%A4',
    '#__proto__=1&constructor=2&l=20',
    '#l=20&t=20&s=lambic&b=331&sugar=honey',
  ];

  for (const lang of ['en', 'th']) {
    test(`${LANG_NAME[lang]} page: no odd address throws, and the page never holds markup from it`, async () => {
      for (const hash of ODD) {
        let page;
        await assert.doesNotReject(async () => { page = await openPage(lang, { hash }); }, hash);
        for (const el of page.doc.all) {
          assert.doesNotMatch(String(el.textContent), /[<>]|script|onerror/i, `${hash}: #${el.id} text`);
          assert.doesNotMatch(String(el.value ?? ''), /[<>]|script|onerror/i, `${hash}: #${el.id} value`);
        }
        assert.match(page.hash(), /^#([a-z]+=[A-Za-z0-9.%-]+)(&[a-z]+=[A-Za-z0-9.%-]+)*$/, `${hash}: the address is written out clean`);
      }
    });
  }

  test('letters, hex and script-looking text in a number keep the field empty, with the fill-in prompt', async () => {
    for (const hash of ODD.slice(0, 5)) {
      const page = await openPage('en', { hash });
      assert.equal(page.el('litres').value, '', hash);
      assert.ok(!page.shown('result-values'), hash);
      assert.equal(page.text('result-prompt'), 'Fill in the beer volume to see how much sugar to add.', hash);
    }
  });

  test('an unknown style, bottle size and sugar keep the opening ones, and the figures follow them', async () => {
    const page = await openPage('en', { hash: '#l=20&t=20&s=lambic&b=331&sugar=honey' });
    assert.equal(page.el('style').value, 'american-ale-ipa');
    assert.equal(page.el('target-vols').value, '2.4');
    assert.equal(page.el('bottle-size').value, '330');
    assert.equal(page.sugar(), 'dextrose');
    assert.equal(page.text('batch-grams'), '123.1');
  });

  test('a bad number shows the field\'s own message, the same as typing it', async () => {
    const page = await openPage('en', { hash: '#l=0&t=20' });
    assert.equal(page.el('litres').value, '0');
    assert.ok(page.shown('litres-error'));
    assert.equal(page.text('litres-error'), 'Beer volume must be more than 0 litres.');
    assert.equal(page.el('litres').getAttribute('aria-invalid'), 'true');
    assert.ok(!page.shown('result-values'));
    const th = await openPage('th', { hash: '#l=20&t=45' });
    assert.equal(th.text('temp-c-error'), 'อุณหภูมิต้องอยู่ระหว่าง 0 ถึง 40 °C');
  });

  test('if the browser refuses to change the address, the calculator still works', async () => {
    const page = await openPage('en', { hash: '#l=20&t=20&junk=1', refuseReplace: true });
    assert.equal(page.text('batch-grams'), '123.1');
    assert.doesNotThrow(() => page.type('litres', '10'));
    assert.ok(page.shown('result-values'));
    assert.equal(page.langHref(), 'th/calculator.html#l=10&t=20&s=american&v=2.4&b=330&sugar=dextrose', 'the language switch still carries the settings');
  });
});

describe('page wiring: the address follows the fields (stand-in DOM, T27)', () => {
  for (const lang of ['en', 'th']) {
    const name = LANG_NAME[lang];

    test(`${name} page: typing changes the address with replaceState, never a new history entry`, async () => {
      const page = await openPage(lang);
      page.type('litres', '2');
      assert.equal(page.hash(), '#l=2&s=american&v=2.4&b=330&sugar=dextrose');
      page.type('litres', '20');
      page.type('temp-c', '20');
      assert.equal(page.hash(), `#${BASE_FRAGMENT}`);
      assert.equal(page.win.history.length, 1, 'no history entries added');
      assert.ok(page.win.replaced.every((to) => to.startsWith('#')), 'only the fragment changes: never the path or a ?query');
      assert.equal(page.win.replaced.length, 3);
    });

    test(`${name} page: picking a style, a bottle size and a sugar changes the address`, async () => {
      const page = await openPage(lang);
      page.pick('style', 'wheat');
      assert.equal(page.hash(), '#s=wheat&v=3.5&b=330&sugar=dextrose');
      page.pick('bottle-size', CUSTOM_BOTTLE);
      page.type('custom-bottle-ml', '750');
      assert.equal(page.hash(), '#s=wheat&v=3.5&b=custom&ml=750&sugar=dextrose');
      page.pickSugar('table');
      assert.equal(page.hash(), '#s=wheat&v=3.5&b=custom&ml=750&sugar=table');
    });

    test(`${name} page: the same settings are not written twice (leaving a field, typing the same value)`, async () => {
      const page = await openPage(lang);
      page.type('litres', '20');
      page.leave('litres');
      page.type('litres', '20');
      page.type('litres', ' 20 ');
      assert.equal(page.win.replaced.length, 1);
    });

    test(`${name} page: the language switch carries the settings as they change`, async () => {
      const page = await openPage(lang);
      page.type('litres', '20');
      page.type('temp-c', '20');
      assert.equal(page.langHref(), `${LANG_SWITCH_BASE[lang]}#${BASE_FRAGMENT}`);
      page.pickSugar('table');
      assert.equal(page.langHref(), `${LANG_SWITCH_BASE[lang]}#l=20&t=20&s=american&v=2.4&b=330&sugar=table`);
    });

    test(`${name} page: a new fragment typed into the address bar fills the fields in again and reads the figures out after the pause`, async () => {
      const page = await openPage(lang, { hash: `#${BASE_FRAGMENT}` });
      page.win.goToHash(fragmentFor(REFERENCE_CASES[1]));
      assert.equal(page.el('litres').value, '10');
      assert.equal(page.el('temp-c').value, '25');
      assert.equal(page.el('target-vols').value, '2.6');
      assert.equal(page.text('batch-grams'), REFERENCE_CASES[1].batch);
      assert.deepEqual(page.lines, [], 'nothing read out before the pause');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.lines.length, 1);
      assert.ok(page.spoken().startsWith(REFERENCE_CASES[1].batch), page.spoken());
      assert.equal(page.langHref(), `${LANG_SWITCH_BASE[lang]}${fragmentFor(REFERENCE_CASES[1])}`);
    });

    test(`${name} page: a field left out of a new fragment goes back to its opening value`, async () => {
      const page = await openPage(lang, { hash: '#l=20&t=20&sugar=table&b=500' });
      page.win.goToHash('#t=25');
      assert.equal(page.el('litres').value, '');
      assert.equal(page.sugar(), 'dextrose');
      assert.equal(page.el('bottle-size').value, '330');
      assert.ok(!page.shown('result-values'));
    });

    test(`${name} page: the skip link (#main) gets the settings put back in the address, and the fields stay`, async () => {
      const page = await openPage(lang);
      page.type('litres', '20');
      page.type('temp-c', '20');
      page.win.goToHash('#main');
      assert.equal(page.hash(), `#${BASE_FRAGMENT}`);
      assert.equal(page.el('litres').value, '20');
      assert.equal(page.text('batch-grams'), '123.1');
    });

    test(`${name} page: the skip link on a fresh page leaves #main in the address`, async () => {
      const page = await openPage(lang);
      page.win.goToHash('#main');
      assert.equal(page.hash(), '#main');
      assert.deepEqual(page.win.replaced, []);
    });
  }
});

describe('page wiring: Copy link and Print bottling card (stand-in DOM, T27)', () => {
  const COPIED = { en: 'Link copied.', th: 'คัดลอกลิงก์แล้ว' };

  test('"Link copied." is in i18n.js in both languages', () => {
    assert.equal(TEXT.en.linkCopied, COPIED.en);
    assert.equal(TEXT.th.linkCopied, COPIED.th);
  });

  for (const lang of ['en', 'th']) {
    const name = LANG_NAME[lang];
    const open = (options) => openPage(lang, options);

    test(`${name} page: the buttons are hidden in the HTML (they need JavaScript) and the script shows them`, async () => {
      assert.match(PAGES[lang], /<div class="share no-print" id="share" hidden>/);
      const page = await open();
      assert.ok(page.shown('share'));
    });

    test(`${name} page: without a result both buttons are aria-disabled, described by the explanation, and do nothing`, async () => {
      const page = await open();
      for (const id of ['copy-link', 'print-card']) {
        assert.equal(page.el(id).getAttribute('aria-disabled'), 'true', id);
        assert.equal(page.el(id).getAttribute('aria-describedby'), 'share-unavailable', id);
        assert.ok(!page.el(id).hasAttribute('disabled'), `${id} stays focusable`);
      }
      assert.ok(page.shown('share-unavailable'));
      page.press('copy-link');
      page.press('print-card');
      await settle();
      assert.deepEqual(page.win.copied, []);
      assert.equal(page.win.printed, 0);
      assert.ok(!page.shown('share-status'));
      assert.ok(!page.shown('share-fallback'));
    });

    test(`${name} page: with a result both buttons are available and the explanation hides; an error makes them unavailable again`, async () => {
      const page = await open();
      page.type('litres', '20');
      page.type('temp-c', '20');
      for (const id of ['copy-link', 'print-card']) {
        assert.equal(page.el(id).getAttribute('aria-disabled'), null, id);
        assert.equal(page.el(id).getAttribute('aria-describedby'), null, id);
      }
      assert.ok(!page.shown('share-unavailable'));
      page.type('temp-c', '45');
      assert.equal(page.el('copy-link').getAttribute('aria-disabled'), 'true');
      assert.equal(page.el('print-card').getAttribute('aria-disabled'), 'true');
      assert.ok(page.shown('share-unavailable'));
    });

    test(`${name} page: Copy link copies the page address (no ?query) with the settings, and says "${COPIED[lang]}" on screen and to screen readers`, async () => {
      const page = await open({ query: '?fbclid=tracker', hash: `#${BASE_FRAGMENT}` });
      page.press('copy-link');
      await settle();
      assert.deepEqual(page.win.copied, [`${PAGE_HREF[lang]}#${BASE_FRAGMENT}`]);
      assert.ok(page.shown('share-status'));
      assert.equal(page.text('share-status'), COPIED[lang]);
      assert.deepEqual(page.lines, [COPIED[lang]], 'read out at once, through the one live region');
      assert.ok(!page.shown('share-fallback'));
    });

    test(`${name} page: the copied link opens on the same figures`, async () => {
      const page = await open();
      page.type('litres', '23');
      page.type('temp-c', '30');
      page.pick('style', 'wheat');
      page.pickSugar('table');
      page.press('copy-link');
      await settle();
      const link = page.win.copied[0];
      const again = await openPage(lang, { hash: link.slice(link.indexOf('#')) });
      for (const id of ['litres', 'temp-c', 'target-vols', 'style', 'bottle-size']) assert.equal(again.el(id).value, page.el(id).value, id);
      assert.equal(again.sugar(), 'table');
      assert.equal(again.text('batch-grams'), page.text('batch-grams'));
      assert.equal(again.text('per-bottle-grams'), page.text('per-bottle-grams'));
    });

    test(`${name} page: pressing Copy link twice reads "${COPIED[lang]}" out again`, async () => {
      const page = await open({ hash: `#${BASE_FRAGMENT}` });
      page.press('copy-link');
      await settle();
      page.press('copy-link');
      await settle();
      assert.deepEqual(page.lines, [COPIED[lang], ''], 'emptied first');
      page.wait(REPEAT_DELAY_MS);
      assert.deepEqual(page.lines, [COPIED[lang], '', COPIED[lang]]);
      assert.equal(page.win.copied.length, 2);
    });

    test(`${name} page: with no clipboard, the link shows in a read-only field, focused and selected`, async () => {
      const page = await open({ hash: `#${BASE_FRAGMENT}`, clipboard: 'none' });
      page.press('copy-link');
      await settle();
      const link = `${PAGE_HREF[lang]}#${BASE_FRAGMENT}`;
      assert.ok(page.shown('share-fallback'));
      assert.equal(page.el('share-link').value, link);
      assert.ok(page.el('share-link').hasAttribute('readonly'));
      assert.equal(page.doc.activeElement, page.el('share-link'), 'focus moves to the field');
      assert.deepEqual(page.el('share-link').selection, [0, link.length], 'the whole link is selected');
      assert.ok(!page.shown('share-status'), 'no "Link copied."');
      assert.deepEqual(page.lines, []);
    });

    test(`${name} page: if the browser refuses to copy (or throws), the link field shows instead`, async () => {
      for (const clipboard of ['refuse', 'throw']) {
        const page = await open({ hash: `#${BASE_FRAGMENT}`, clipboard });
        page.press('copy-link');
        await settle();
        assert.ok(page.shown('share-fallback'), clipboard);
        assert.equal(page.el('share-link').value, `${PAGE_HREF[lang]}#${BASE_FRAGMENT}`, clipboard);
        assert.ok(!page.shown('share-status'), clipboard);
      }
    });

    test(`${name} page: changing a setting after copying clears the confirmation and hides the link field`, async () => {
      const page = await open({ hash: `#${BASE_FRAGMENT}` });
      page.press('copy-link');
      await settle();
      page.leave('litres'); // nothing changed: the confirmation stays
      assert.ok(page.shown('share-status'));
      page.type('litres', '21');
      assert.ok(!page.shown('share-status'));
      assert.equal(page.text('share-status'), '');

      const field = await open({ hash: `#${BASE_FRAGMENT}`, clipboard: 'none' });
      field.press('copy-link');
      await settle();
      field.pickSugar('table');
      assert.ok(!field.shown('share-fallback'));
    });

    test(`${name} page: a copy that finishes after the settings changed says nothing`, async () => {
      const page = await open({ hash: `#${BASE_FRAGMENT}` });
      page.press('copy-link');
      page.type('litres', '21'); // before the clipboard answers
      await settle();
      assert.ok(!page.shown('share-status'));
      assert.deepEqual(page.lines, []);
    });

    test(`${name} page: Print bottling card calls window.print once per press, only with a result`, async () => {
      const page = await open();
      page.press('print-card');
      assert.equal(page.win.printed, 0);
      page.type('litres', '20');
      page.type('temp-c', '20');
      page.press('print-card');
      assert.equal(page.win.printed, 1);
    });

    test(`${name} page: the printed card lists the settings in the page language, and hides without a result`, async () => {
      const page = await open({ hash: '#l=23&t=30&s=wheat&v=3.5&b=500&sugar=table' });
      assert.ok(!page.el('bottling-card').hidden);
      const words = {
        en: { style: 'Wheat beer', bottle: '500 ml', sugar: 'Table sugar' },
        th: { style: 'เบียร์ข้าวสาลี', bottle: '500 มล.', sugar: 'น้ำตาลทราย' },
      }[lang];
      assert.equal(page.text('card-litres'), '23');
      assert.equal(page.text('card-temp-c'), '30');
      assert.equal(page.text('card-target-vols'), '3.5');
      assert.equal(page.text('card-style'), words.style);
      assert.equal(page.text('card-bottle'), words.bottle);
      assert.equal(page.text('card-sugar'), words.sugar);
      page.type('litres', '');
      assert.ok(page.el('bottling-card').hidden);
      assert.equal(page.text('card-litres'), '');
    });

    test(`${name} page: if working out the view fails, the buttons become unavailable and the card hides`, async () => {
      const page = await open({ hash: `#${BASE_FRAGMENT}` });
      Object.defineProperty(page.el('temp-c'), 'value', { get() { throw new Error('test: field unreadable'); }, configurable: true });
      assert.throws(() => page.el('litres').fire('input'), /field unreadable/);
      assert.equal(page.el('copy-link').getAttribute('aria-disabled'), 'true');
      assert.ok(page.el('bottling-card').hidden);
    });
  }
});

// ==========================================================================
// Part 3: the static HTML and the print stylesheet
// ==========================================================================

const tags = (html) => html.match(/<[a-zA-Z][^>]*>/g) ?? [];
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;
const tagWithId = (html, id) => tags(html).find((t) => attr(t, 'id') === id) ?? null;
const classesOf = (tag) => (attr(tag, 'class') ?? '').split(/\s+/).filter(Boolean);

/** An element from its start tag through its matching end tag. */
function elementHtml(html, startTag) {
  const start = html.indexOf(startTag);
  const name = startTag.match(/^<([a-z]+)/i)[1];
  const re = new RegExp(`<${name}\\b|</${name}>`, 'gi');
  re.lastIndex = start;
  let depth = 0;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return html.slice(start, re.lastIndex);
  }
  return html.slice(start);
}

const textRuns = (fragment) => fragment.split(/<[^>]*>/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);

// The rules of site.css with their @media, like pages.test.js reads them.
const cssNoComments = CSS.replace(/\/\*[\s\S]*?\*\//g, '');
function parseRules(source, media = '') {
  const rules = [];
  let i = 0;
  while (i < source.length) {
    const open = source.indexOf('{', i);
    if (open === -1) break;
    let prelude = source.slice(i, open);
    prelude = prelude.slice(prelude.lastIndexOf(';') + 1).trim();
    let depth = 1;
    let j = open + 1;
    while (j < source.length && depth > 0) {
      if (source[j] === '{') depth += 1;
      else if (source[j] === '}') depth -= 1;
      j += 1;
    }
    const body = source.slice(open + 1, j - 1);
    if (/^@media\b/i.test(prelude)) rules.push(...parseRules(body, prelude));
    else if (!prelude.startsWith('@')) {
      const decls = {};
      for (const d of body.split(';')) {
        const k = d.indexOf(':');
        if (k > 0) decls[d.slice(0, k).trim().toLowerCase()] = d.slice(k + 1).trim();
      }
      rules.push({ media, selectors: prelude.split(',').map((s) => s.trim()).filter(Boolean), decls });
    }
    i = j;
  }
  return rules;
}
const rules = parseRules(cssNoComments);
const printRules = rules.filter((r) => /^@media\s+print\b/i.test(r.media));
const screenRules = rules.filter((r) => !/\bprint\b/i.test(r.media));
const hiddenInPrint = new Set(printRules.filter((r) => r.decls.display === 'none').flatMap((r) => r.selectors));

describe('the pages: buttons, language switch, noindex and CSP (T27)', () => {
  // As they were before T27; this ticket adds no host.
  const CSP = "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'";

  for (const lang of ['en', 'th']) {
    const html = PAGES[lang];
    const file = lang === 'en' ? 'calculator.html' : 'th/calculator.html';

    test(`${file}: noindex and the Content-Security-Policy are exactly as before`, () => {
      assert.ok(html.includes('<meta name="robots" content="noindex">'));
      assert.ok(html.includes(`<meta http-equiv="Content-Security-Policy" content="${CSP}">`));
    });

    test(`${file}: Copy link and Print bottling card are real buttons that never submit, with no inline handlers`, () => {
      for (const id of ['copy-link', 'print-card']) {
        const tag = tagWithId(html, id);
        assert.match(tag ?? '', /^<button\b/, id);
        assert.equal(attr(tag, 'type'), 'button', id);
        assert.doesNotMatch(tag, /\son[a-z]+=/i, id);
      }
      assert.doesNotMatch(html, /<form\b/i, 'no form');
    });

    test(`${file}: the link field is labelled, read-only and described by its hint`, () => {
      const tag = tagWithId(html, 'share-link');
      assert.equal(attr(tag, 'type'), 'text');
      assert.match(tag, /\sreadonly(\s|>)/);
      assert.equal(attr(tag, 'aria-describedby'), 'share-link-hint');
      assert.match(html, /<label for="share-link">[^<]+<\/label>/);
      assert.ok(tagWithId(html, 'share-fallback').includes(' hidden'), 'starts hidden');
      assert.ok(tagWithId(html, 'share-status').includes(' hidden'), 'starts hidden');
    });

    test(`${file}: the language switch has the id the script carries the settings on`, () => {
      const tag = tagWithId(html, 'lang-switch');
      assert.match(tag ?? '', /^<a\b/);
      assert.equal(attr(tag, 'href'), LANG_SWITCH_BASE[lang]);
      assert.ok(attr(tag, 'hreflang'));
    });

    test(`${file}: the printed card has a line for every computeView().card entry, and starts hidden`, () => {
      const tag = tagWithId(html, 'bottling-card');
      assert.deepEqual(classesOf(tag).sort(), ['bottling-card', 'print-only']);
      assert.match(tag, /\shidden>/);
      const card = elementHtml(html, tag);
      for (const id of ['card-litres', 'card-temp-c', 'card-style', 'card-target-vols', 'card-bottle', 'card-sugar']) {
        assert.match(card, new RegExp(`\\sid="${id}"`), id);
      }
      assert.equal(Object.keys(computeView(BASE).card).length, 6);
    });

    test(`${file}: the form, the buttons, the explanations and the intro are marked no-print; the figures and notes are not`, () => {
      const noPrint = (id) => classesOf(tagWithId(html, id) ?? '').includes('no-print');
      assert.ok(noPrint('share'), '#share');
      const form = tags(html).find((t) => attr(t, 'aria-labelledby') === 'beer-heading');
      assert.ok(classesOf(form).includes('no-print'), 'the form card');
      assert.ok(tags(html).some((t) => classesOf(t).includes('lead') && classesOf(t).includes('no-print')), 'the lead');
      const results = elementHtml(html, '<section class="stack" aria-labelledby="result-heading">');
      const mutedAfterShare = results.slice(results.indexOf('id="share"'));
      assert.equal((elementHtml(results, tagWithId(results, 'share')).match(/<button\b/g) ?? []).length, 2, 'both buttons are inside #share');
      assert.equal(tags(mutedAfterShare).filter((t) => /^<p class="small muted no-print">$/.test(t)).length, 2, 'the two explanations');
      for (const id of ['result', 'result-values', 'note-high-pressure', 'note-no-sugar', 'result-prompt', 'result-heading']) {
        assert.ok(!noPrint(id), `#${id} prints`);
      }
    });
  }
});

describe('site.css: the print stylesheet makes the page one clean card (T27)', () => {
  test('in print the navigation, the skip link, .no-print and the hints are hidden', () => {
    for (const s of ['.site-nav', '.skip-link', '.no-print', '.hint']) {
      assert.ok(hiddenInPrint.has(s), `${s} is display: none in print`);
    }
  });

  test('in print the calculator footer label and links are hidden, and the home page footer keeps its accounts', () => {
    // The calculator footer is tagline, label, links; the home footer has the
    // label and links before the tagline, so the ~ rules reach only the calculator.
    for (const s of ['.site-footer__tagline ~ .site-footer__label', '.site-footer__tagline ~ nav']) {
      assert.ok(hiddenInPrint.has(s), `${s} is display: none in print`);
    }
    const footerOrder = (html) => [...(html.match(/<footer\b[\s\S]*?<\/footer>/)?.[0] ?? '').matchAll(/<(p|nav)\b[^>]*>/g)].map((m) => attr(m[0], 'class') ?? m[1]);
    for (const lang of ['en', 'th']) {
      assert.deepEqual(footerOrder(PAGES[lang]), ['site-footer__tagline', 'site-footer__label', 'nav'], `${lang} calculator: tagline first`);
    }
    for (const file of ['../docs/index.html', '../docs/th/index.html']) {
      const order = footerOrder(read(file));
      assert.ok(order.indexOf('site-footer__tagline') > order.indexOf('nav'), `${file}: tagline after the links, so they print`);
    }
    assert.ok(![...hiddenInPrint].some((s) => /^\.site-footer(__label)?( nav)?$|^\.social-links/.test(s)), 'no print rule hides every footer');
  });

  test('.print-only is hidden on screen and shown in print unless it is [hidden]', () => {
    const screen = screenRules.find((r) => r.selectors.includes('.print-only'));
    assert.equal(screen?.decls.display, 'none');
    const print = printRules.find((r) => r.selectors.includes('.print-only:not([hidden])'));
    assert.equal(print?.decls.display, 'block');
  });

  test('in print nothing hides the badge, the headline, the figures, the notes or the tagline', () => {
    const mustPrint = ['.site-header', '.logo', '.logo img', 'h1', '.site-main', '#result', '.card--dark', '.result', '.note', '.site-footer', '.site-footer__tagline', '.bottling-card', '.grid'];
    for (const s of mustPrint) assert.ok(!hiddenInPrint.has(s), `${s} prints`);
    // The element a selector hides is its last part (".a ~ .b" hides .b).
    const subject = (s) => s.split(/[\s>+~]+/).filter(Boolean).at(-1);
    for (const r of printRules) {
      for (const s of r.selectors) {
        if (r.decls.display === 'none' || r.decls.visibility === 'hidden') {
          assert.ok(!/logo|site-header|tagline|result|note|card--dark|h1|^img$/.test(subject(s)), `${s} hides something the card needs`);
        }
      }
    }
  });

  test('in print the badge is used as it is: nothing resizes it out of shape, crops, tints or recolours it', () => {
    for (const r of printRules.filter((x) => x.selectors.some((s) => /logo|img/.test(s)))) {
      for (const prop of ['width', 'max-width', 'object-fit', 'filter', 'clip-path', 'transform', 'opacity', 'mix-blend-mode']) {
        assert.equal(r.decls[prop], undefined, `${r.selectors.join(', ')} sets ${prop}`);
      }
    }
    const root = printRules.find((r) => r.selectors.includes(':root'));
    assert.equal(root?.decls['--badge-height'], '5rem', 'the badge prints 5rem tall (about 30 mm wide, above the 25 mm minimum)');
    // The clear space comes from the header, which keeps its padding in print.
    for (const r of printRules.filter((x) => x.selectors.includes('.site-header__inner'))) {
      assert.equal(r.decls['padding-block'], undefined);
      assert.equal(r.decls.gap, undefined);
    }
  });

  test('printer-friendly: white paper, navy text, teal rules, no background colour that needs printing', () => {
    const body = printRules.find((r) => r.selectors.includes('body'));
    assert.equal(body.decls.background, 'var(--white)');
    assert.equal(body.decls.color, 'var(--navy)');
    for (const r of printRules) {
      const bg = r.decls.background ?? r.decls['background-color'];
      if (bg !== undefined) assert.ok(['none', 'var(--white)', 'transparent'].includes(bg), `${r.selectors.join(', ')} background: ${bg}`);
      if (r.decls.color !== undefined) assert.equal(r.decls.color, 'var(--navy)', `${r.selectors.join(', ')} color`);
      for (const prop of ['border-top', 'border-bottom']) {
        const value = r.decls[prop];
        if (value && !/var\(--line\)/.test(value)) assert.match(value, /solid var\(--teal\)$/, `${r.selectors.join(', ')} ${prop}: ${value}`);
      }
    }
    // The navy result panel and the navy footer turn into navy text on white.
    for (const s of ['.card--dark', '.site-footer']) {
      const r = printRules.find((x) => x.selectors.includes(s));
      assert.equal(r.decls.background, 'none', s);
      assert.equal(r.decls.color, 'var(--navy)', s);
      assert.match(r.decls['border-top'], /var\(--teal\)/, s);
    }
    assert.ok(printRules.some((r) => r.selectors.includes('.card--dark .result__label') && r.decls.color === 'var(--navy)'), 'sky labels turn navy');
  });

  test('the headline rule prints: in print it is a teal border, not a background', () => {
    const r = printRules.find((x) => x.selectors.includes('.site-main h1::after'));
    assert.equal(r.decls.background, 'none');
    assert.match(r.decls['border-top'], /solid var\(--teal\)/);
  });

  test('the card fits on one page: the body drops its full-screen height and the parts don\'t split', () => {
    const body = printRules.find((r) => r.selectors.includes('body'));
    assert.equal(body.decls['min-height'], '0');
    assert.equal(body.decls.display, 'block');
    for (const s of ['.bottling-card', '#result']) {
      assert.equal(printRules.find((r) => r.selectors.includes(s))?.decls['break-inside'], 'avoid', s);
    }
  });

  test('buttons without a result look unavailable without relying on colour alone (a dashed outline)', () => {
    const r = screenRules.find((x) => x.selectors.includes('button[aria-disabled="true"]'));
    assert.ok(r, 'rule for aria-disabled buttons');
    assert.equal(r.decls['border-style'], 'dashed');
    assert.equal(r.decls.color, 'var(--muted)');
    assert.ok(r.selectors.includes('button[aria-disabled="true"]:hover'), 'hover keeps the look');
  });
});

describe('calculator.js stores nothing, sends nothing and writes no markup (T27)', () => {
  const code = CALCULATOR_JS.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

  test('no storage, cookies or network calls', () => {
    for (const word of ['localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'cookieStore', 'fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'EventSource', 'navigator.share', 'caches']) {
      assert.ok(!code.includes(word), word);
    }
  });

  test('the address changes with replaceState only: no pushState, no location.hash = or location.assign', () => {
    assert.ok(code.includes('replaceState'));
    assert.doesNotMatch(code, /pushState|location\.(hash|href|search)\s*=[^=]|location\.(assign|replace)\(/);
  });

  test('text goes in with textContent and values only: no innerHTML, outerHTML, insertAdjacentHTML, document.write or eval', () => {
    assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function\(|setTimeout\(\s*['"`]/);
  });

  test('the settings never go in the ?query: the script only ever writes "#" + fragment', () => {
    assert.match(code, /replaceState\(history\.state, '', `#\$\{fragment\}`\)/);
    assert.doesNotMatch(code, /URLSearchParams|location\.search/);
  });
});

// ==========================================================================
// THAI.md: the T27 strings sit next to their English
// ==========================================================================

describe('THAI.md lists the T27 Thai text next to its English (T27)', () => {
  const HEADING = '## Added Sun 29 Nov (T27)';
  const t27 = () => {
    const from = THAI_MD.indexOf(HEADING);
    assert.ok(from >= 0, `THAI.md has "${HEADING}"`);
    const next = THAI_MD.indexOf('\n## ', from + 1);
    return THAI_MD.slice(from, next < 0 ? undefined : next);
  };
  const rows = () => new Set(t27().split('\n').filter((l) => l.startsWith('| ')));

  /** The text of an element with this id, on a page. */
  const textOf = (html, id) => textRuns(elementHtml(html, tagWithId(html, id))).join(' ');

  test('the new page text: each Thai piece is on one row with the English piece it stands for', () => {
    const pairs = [
      ...['copy-link', 'print-card', 'share-unavailable', 'share-link-hint', 'share-note'].map((id) => [textOf(PAGES.en, id), textOf(PAGES.th, id)]),
      [PAGES.en.match(/<label for="share-link">([^<]+)</)[1], PAGES.th.match(/<label for="share-link">([^<]+)</)[1]],
    ];
    const card = (html) => textRuns(elementHtml(html, tagWithId(html, 'bottling-card'))).filter((s) => s !== '°C');
    const en = card(PAGES.en);
    const th = card(PAGES.th);
    assert.equal(en.length, th.length, 'the card has the same pieces in both languages');
    en.forEach((piece, i) => pairs.push([piece, th[i]]));
    for (const [enText, thText] of pairs) {
      assert.match(thText, /[฀-๿]/, `"${thText}" is Thai`);
      assert.ok(rows().has(`| ${enText} | ${thText} |`), `THAI.md T27 section: | ${enText} | ${thText} |`);
    }
  });

  test('the new i18n.js text ("Link copied.") is in the T27 section\'s i18n.js table', () => {
    const table = t27().slice(t27().indexOf('(`docs/js/i18n.js`)'));
    assert.ok(table.includes(`| ${TEXT.en.linkCopied} | ${TEXT.th.linkCopied} |`));
  });

  test('every T27 row\'s Thai is on the Thai page or in i18n.js, so the list has nothing stale', () => {
    const thaiStrings = new Set(Object.values(TEXT.th).filter((v) => typeof v === 'string'));
    const pageText = textRuns(PAGES.th.replace(/<script\b[\s\S]*?<\/script>/gi, ''));
    for (const row of rows()) {
      if (row.startsWith('| English |')) continue;
      const thai = row.slice(2, -2).split(' | ')[1];
      assert.ok(thaiStrings.has(thai) || pageText.includes(thai), `stale row: ${row}`);
    }
  });
});
