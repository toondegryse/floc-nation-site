// Tests for the unit converter page (docs/units.html, docs/th/units.html)
// and its wiring (docs/js/units-page.js), T34.
//
// Part 1 checks the pure functions that decide what the page shows and reads
// out: computeUnitsView(), figureText(), unitsErrorMessage() and
// unitsAnnouncement(). Part 2 runs the real DOM wiring (initPage) against a
// small stand-in DOM built from the two pages, as refractometer-page.test.js
// does. Part 3 checks the pages themselves, and that THAI.md and COPY.md
// list the new words. The layout at 360 and 320 px is checked in Chromium
// outside npm test, which has no browser (see the T34 builder report).
// Node's built-in runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ANNOUNCE_DELAY_MS,
  DEFAULT_SOURCES,
  FIELDS,
  FIELD_IDS,
  GROUP_ORDER,
  computeUnitsView,
  figureText,
  unitsAnnouncement,
  unitsErrorMessage,
} from '../docs/js/units-page.js';
import {
  BAR_PER_PSI,
  GRAMS_PER_OUNCE,
  GRAMS_PER_POUND,
  GROUPS,
  LITRES_PER_US_GALLON,
  RANGES,
  UNITS,
  UnitInputError,
  convert,
} from '../docs/js/units.js';
import { TEXT, fill } from '../docs/js/i18n.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const PAGE_HTML = { en: read('../docs/units.html'), th: read('../docs/th/units.html') };
const FILE = { en: 'units.html', th: 'th/units.html' };
const THAI_MD = read('../THAI.md');
const COPY_MD = read('../COPY.md');
const THAI = /[฀-๿]/;
const LANGS = ['en', 'th'];

const view = (unit, value, options = {}) =>
  computeUnitsView({ [unit]: value }, { ...options, sources: { [UNITS[unit].group]: unit } });
const errorOf = (fn) => {
  try {
    fn();
  } catch (err) {
    return err;
  }
  assert.fail('expected an error');
};

// [unit typed, figure typed, { box filled in: figure shown }]
const BOTH_WAYS = [
  ['celsius', '20', { fahrenheit: '68.0' }],
  ['fahrenheit', '68', { celsius: '20.0' }],
  ['celsius', '-18', { fahrenheit: '-0.4' }],
  ['fahrenheit', '0', { celsius: '-17.8' }],
  ['litres', '20', { usGallons: '5.28' }],
  ['usGallons', '5', { litres: '18.93' }],
  ['grams', '28', { ounces: '0.99', pounds: '0.06' }],
  ['ounces', '1', { grams: '28.3', pounds: '0.06' }],
  ['pounds', '1', { grams: '453.6', ounces: '16.00' }],
  ['pounds', '10', { grams: '4535.9', ounces: '160.00' }],
  ['bar', '1', { psi: '14.5' }],
  ['psi', '12', { bar: '0.827' }],
  ['sg', '1.050', { plato: '12.39' }],
  ['plato', '12', { sg: '1.0484' }],
];

// Thai messages for one input per error the page can meet: [unit, typed, Thai].
const TH_ERRORS = [
  ['celsius', 'abc', 'อุณหภูมิ (°C) ต้องเป็นตัวเลข เช่น 20'],
  ['celsius', '120', 'อุณหภูมิ (°C) ต้องอยู่ระหว่าง -20 ถึง 110'],
  ['fahrenheit', '1,5', 'อุณหภูมิ (°F) ต้องเป็นตัวเลข เช่น 68'],
  ['fahrenheit', '-10', 'อุณหภูมิ (°F) ต้องอยู่ระหว่าง -4 ถึง 230'],
  ['litres', '5 L', 'ปริมาตร (ลิตร) ต้องเป็นตัวเลข เช่น 23'],
  ['litres', '-1', 'ปริมาตร (ลิตร) ต้องอยู่ระหว่าง 0 ถึง 1000'],
  ['usGallons', '0x5', 'ปริมาตร (แกลลอนสหรัฐ) ต้องเป็นตัวเลข เช่น 5.5'],
  ['usGallons', '300', 'ปริมาตร (แกลลอนสหรัฐ) ต้องอยู่ระหว่าง 0 ถึง 264.17'],
  ['grams', '1e3', 'น้ำหนัก (กรัม) ต้องเป็นตัวเลข เช่น 28'],
  ['grams', '-5', 'น้ำหนัก (กรัม) ต้องอยู่ระหว่าง 0 ถึง 200000'],
  ['ounces', '½', 'น้ำหนัก (ออนซ์) ต้องเป็นตัวเลข เช่น 1.5'],
  ['ounces', '8000', 'น้ำหนัก (ออนซ์) ต้องอยู่ระหว่าง 0 ถึง 7054.79'],
  ['pounds', 'ten', 'น้ำหนัก (ปอนด์) ต้องเป็นตัวเลข เช่น 10'],
  ['pounds', '500', 'น้ำหนัก (ปอนด์) ต้องอยู่ระหว่าง 0 ถึง 440.92'],
  ['bar', '๑', 'แรงดัน (บาร์) ต้องเป็นตัวเลข เช่น 0.8'],
  ['bar', '11', 'แรงดัน (บาร์) ต้องอยู่ระหว่าง 0 ถึง 10'],
  ['psi', '12psi', 'แรงดัน (psi) ต้องเป็นตัวเลข เช่น 12'],
  ['psi', '146', 'แรงดัน (psi) ต้องอยู่ระหว่าง 0 ถึง 145'],
  ['sg', '1.05.0', 'ค่าความถ่วงจำเพาะต้องเป็นตัวเลข เช่น 1.050'],
  ['sg', '1050', 'เขียนค่าเป็น 1.050 ไม่ใช่ 1050'],
  ['sg', '12', 'ค่าความถ่วงจำเพาะต้องอยู่ระหว่าง 0.980 ถึง 1.200'],
  ['plato', '12,5', 'องศาเพลโตต้องเป็นตัวเลข เช่น 12.5'],
  ['plato', '50', 'องศาเพลโตต้องอยู่ระหว่าง -5.26 ถึง 43.91'],
];

// ==========================================================================
// Part 1: what the page shows (pure)
// ==========================================================================

describe('units page: figures as the page shows them', () => {
  test('figureText rounds to the decimals given and never shows "-0"', () => {
    assert.equal(figureText(18.92705892, 2), '18.93');
    assert.equal(figureText(20, 1), '20.0');
    assert.equal(figureText(-17.7777, 1), '-17.8');
    assert.equal(figureText(-0.0056, 1), '0.0');
    assert.equal(figureText(-0.003, 2), '0.00');
    assert.equal(figureText(-0, 3), '0.000');
    assert.equal(figureText(-0.05, 1), '-0.1');
  });

  test('SG 1.000 shows as 0.00 °P, not -0.00, and 31.99 °F as 0.0 °C', () => {
    assert.equal(view('sg', '1.000').filled.plato, '0.00');
    assert.equal(view('fahrenheit', '31.99').filled.celsius, '0.0');
  });
});

describe('units page: computeUnitsView()', () => {
  test('the page opens with every group\'s metric box as its source, nothing filled in and no errors', () => {
    assert.deepEqual({ ...DEFAULT_SOURCES }, { temperature: 'celsius', volume: 'litres', weight: 'grams', pressure: 'bar', gravity: 'sg' });
    const v = computeUnitsView();
    assert.deepEqual(v.sources, { ...DEFAULT_SOURCES });
    assert.deepEqual(v.errors, {});
    assert.deepEqual(Object.keys(v.filled), FIELDS.filter((u) => !Object.values(DEFAULT_SOURCES).includes(u)));
    for (const text of Object.values(v.filled)) assert.equal(text, '');
  });

  test('FIELDS lists every box in page order, metric first in each group', () => {
    assert.deepEqual([...GROUP_ORDER], ['temperature', 'volume', 'weight', 'pressure', 'gravity']);
    assert.deepEqual([...FIELDS], ['celsius', 'fahrenheit', 'litres', 'usGallons', 'grams', 'ounces', 'pounds', 'bar', 'psi', 'sg', 'plato']);
  });

  for (const lang of LANGS) {
    for (const [unit, typed, expected] of BOTH_WAYS) {
      test(`${lang}: ${typed} in ${unit} fills in ${JSON.stringify(expected)}`, () => {
        const v = view(unit, typed, { lang });
        assert.deepEqual(v.errors, {});
        for (const [other, text] of Object.entries(expected)) assert.equal(v.filled[other], text, other);
        assert.ok(!Object.hasOwn(v.filled, unit), 'the box typed in is never filled in');
      });
    }
  }

  test('the five PROJECT.md checks show on the page as PROJECT.md writes them', () => {
    assert.equal(view('usGallons', '5').filled.litres, '18.93');
    assert.equal(view('fahrenheit', '68').filled.celsius, '20.0');
    assert.equal(view('psi', '12').filled.bar, '0.827');
    assert.equal(view('sg', '1.050').filled.plato, '12.39');
    assert.equal(view('plato', '12').filled.sg, '1.0484');
  });

  test('a group only reads its source: the other boxes\' text is left out', () => {
    const v = computeUnitsView({ celsius: '20', fahrenheit: 'rubbish' }, { sources: { temperature: 'celsius' } });
    assert.equal(v.filled.fahrenheit, '68.0');
    assert.deepEqual(v.errors, {});
  });

  test('the groups don\'t touch each other: an error in one leaves the others\' figures as they are', () => {
    const v = computeUnitsView(
      { fahrenheit: 'warm', usGallons: '5', pounds: '1', psi: '12', plato: '12' },
      { sources: { temperature: 'fahrenheit', volume: 'usGallons', weight: 'pounds', pressure: 'psi', gravity: 'plato' } },
    );
    assert.deepEqual(Object.keys(v.errors), ['fahrenheit']);
    assert.equal(v.filled.celsius, '');
    assert.deepEqual(
      [v.filled.litres, v.filled.grams, v.filled.ounces, v.filled.bar, v.filled.sg],
      ['18.93', '453.6', '16.00', '0.827', '1.0484'],
    );
  });

  test('a blank or spaces-only source empties the other boxes, with no error', () => {
    for (const blank of ['', '   ', undefined]) {
      const v = view('pounds', blank);
      assert.deepEqual(v.errors, {});
      assert.equal(v.filled.grams, '');
      assert.equal(v.filled.ounces, '');
    }
  });

  test('a bad source gets its message, and the other boxes of its group empty: no figures for that group', () => {
    const v = view('usGallons', '5 gal');
    assert.deepEqual(v.errors, { usGallons: 'Volume in US gallons must be a number, like 5.5.' });
    assert.equal(v.filled.litres, '');
    assert.equal(v.results.volume, null);
  });

  test('English errors are units.js\'s own messages, word for word', () => {
    for (const [unit, typed] of TH_ERRORS) {
      const err = errorOf(() => convert(unit, typed));
      assert.equal(view(unit, typed).errors[unit], err.message, `${unit} ${typed}`);
    }
  });

  test('a source given for the wrong group, or not a box at all, falls back to the metric box', () => {
    for (const sources of [{ temperature: 'litres' }, { temperature: 'kelvin' }, { temperature: '__proto__' }, null, 'celsius', { volume: 'usGallons', __proto__: { temperature: 'fahrenheit' } }]) {
      const v = computeUnitsView({ celsius: '20', fahrenheit: '68' }, { sources });
      assert.equal(v.sources.temperature, 'celsius', JSON.stringify(sources));
      assert.equal(v.filled.fahrenheit, '68.0');
    }
  });

  test('Thai gives the same figures as English', () => {
    for (const [unit, typed] of BOTH_WAYS) {
      assert.deepEqual(view(unit, typed, { lang: 'th' }).filled, view(unit, typed).filled);
      assert.deepEqual(view(unit, typed, { lang: 'th' }).results, view(unit, typed).results);
    }
  });

  test('every figure the page fills in, at each limit typed in each box, is plain digits that box takes', () => {
    for (const unit of FIELDS) {
      for (const end of ['min', 'max']) {
        const v = view(unit, String(RANGES[unit][end]));
        assert.deepEqual(v.errors, {}, `${unit}.${end}`);
        for (const [other, text] of Object.entries(v.filled).filter(([u]) => UNITS[u].group === UNITS[unit].group)) {
          assert.match(text, /^-?\d+(\.\d+)?$/, `${unit}.${end} -> ${other}`);
          assert.deepEqual(view(other, text).errors, {}, `${unit}.${end} -> ${text} ${other}`);
        }
      }
    }
  });
});

describe('units page: error messages in Thai', () => {
  for (const [unit, typed, message] of TH_ERRORS) {
    test(`${unit} "${typed}": ${message}`, () => {
      assert.equal(view(unit, typed, { lang: 'th' }).errors[unit], message);
    });
  }

  test('every error the page can meet has its own Thai message, never the catch-all, with the English figures', () => {
    for (const unit of FIELDS) {
      const codes = unit === 'sg' ? ['not-number', 'out-of-range', 'points'] : ['not-number', 'out-of-range'];
      for (const code of codes) assert.equal(typeof TEXT.th.units.errors[`${unit}.${code}`], 'string', `${unit}.${code}`);
    }
    for (const [unit, typed] of TH_ERRORS) {
      const en = view(unit, typed).errors[unit];
      const th = view(unit, typed, { lang: 'th' }).errors[unit];
      assert.notEqual(th, TEXT.th.errorFallback);
      assert.doesNotMatch(th, /[{}]/);
      assert.match(th, THAI);
      assert.deepEqual(th.match(/-?\d+(\.\d+)?/g), en.match(/-?\d+(\.\d+)?/g), `same figures: ${en} / ${th}`);
    }
  });

  test('each Thai error key is a real unit and a real error code; the page has no "empty" message', () => {
    for (const key of Object.keys(TEXT.th.units.errors)) {
      const [unit, code] = key.split('.');
      assert.ok(FIELDS.includes(unit), key);
      assert.ok(['not-number', 'out-of-range', 'points'].includes(code), key);
    }
    assert.equal(TEXT.en.units.errors, null, 'English keeps units.js\'s messages');
  });

  test('an error from elsewhere gets the Thai catch-all, and English keeps the module message', () => {
    const err = new UnitInputError('Some other problem.', 'celsius', 'empty');
    assert.equal(unitsErrorMessage(err, 'th'), TEXT.th.errorFallback);
    assert.equal(unitsErrorMessage(err, 'en'), 'Some other problem.');
    assert.equal(unitsErrorMessage(err), 'Some other problem.');
  });
});

describe('units page: the screen-reader line (unitsAnnouncement)', () => {
  const LINES = {
    en: { c20: '20.0 degrees Celsius.', lb1: '453.6 grams, or 16.00 ounces.', gal5: '18.93 litres.', sg: 'Specific gravity 1.0484.', psi: '14.5 psi.' },
    th: { c20: '20.0 องศาเซลเซียส', lb1: '453.6 กรัม หรือ 16.00 ออนซ์', gal5: '18.93 ลิตร', sg: 'ค่าความถ่วงจำเพาะ 1.0484', psi: '14.5 ปอนด์ต่อตารางนิ้ว' },
  };

  for (const lang of LANGS) {
    const L = LINES[lang];
    test(`${lang}: says only the figures that filled in`, () => {
      const opened = computeUnitsView({}, { lang });
      assert.equal(unitsAnnouncement(view('fahrenheit', '68', { lang }), opened, lang), L.c20);
      assert.equal(unitsAnnouncement(view('pounds', '1', { lang }), opened, lang), L.lb1);
      assert.equal(unitsAnnouncement(view('usGallons', '5', { lang }), null, lang), L.gal5);
      assert.equal(unitsAnnouncement(view('plato', '12', { lang }), opened, lang), L.sg);
      assert.equal(unitsAnnouncement(view('bar', '1', { lang }), opened, lang), L.psi);
    });

    test(`${lang}: nothing new to say gives ''; a cleared box gives ''`, () => {
      const before = view('fahrenheit', '68', { lang });
      assert.equal(unitsAnnouncement(view('fahrenheit', '68.00', { lang }), before, lang), '');
      assert.equal(unitsAnnouncement(view('fahrenheit', '', { lang }), before, lang), '');
    });

    test(`${lang}: a new error is read word for word; the same error again is not`, () => {
      const opened = computeUnitsView({}, { lang });
      const bad = view('sg', '1050', { lang });
      assert.equal(unitsAnnouncement(bad, opened, lang), bad.errors.sg);
      assert.equal(unitsAnnouncement(view('sg', '1050', { lang }), bad, lang), '');
      const worse = view('sg', 'x', { lang });
      assert.equal(unitsAnnouncement(worse, bad, lang), worse.errors.sg);
    });

    test(`${lang}: fixing an error reads the figures; an old error elsewhere is not read again`, () => {
      const sources = { temperature: 'fahrenheit', volume: 'usGallons' };
      const before = computeUnitsView({ fahrenheit: 'warm', usGallons: '' }, { sources, lang });
      const now = computeUnitsView({ fahrenheit: 'warm', usGallons: '5' }, { sources, lang });
      assert.equal(unitsAnnouncement(now, before, lang), L.gal5);
      const fixed = computeUnitsView({ fahrenheit: '68', usGallons: '5' }, { sources, lang });
      assert.equal(unitsAnnouncement(fixed, now, lang), L.c20);
    });

    test(`${lang}: switching the box typed in reads the box that filled in`, () => {
      const before = view('fahrenheit', '68', { lang });
      const after = view('celsius', '20', { lang });
      assert.equal(unitsAnnouncement(after, before, lang), lang === 'en' ? '68.0 degrees Fahrenheit.' : '68.0 องศาฟาเรนไฮต์');
    });

    test(`${lang}: two groups changed in one pause are read in page order`, () => {
      const v = computeUnitsView({ usGallons: '5', fahrenheit: '68' }, { sources: { temperature: 'fahrenheit', volume: 'usGallons' }, lang });
      assert.equal(unitsAnnouncement(v, computeUnitsView({}, { lang }), lang), `${L.c20} ${L.gal5}`);
    });
  }

  test('every box has its own words for the line, in English and Thai, with a {value} slot', () => {
    for (const lang of LANGS) {
      assert.deepEqual(Object.keys(TEXT[lang].units.figures), [...FIELDS]);
      for (const template of Object.values(TEXT[lang].units.figures)) assert.match(template, /\{value\}/);
    }
  });
});

// ==========================================================================
// Part 2: the DOM wiring, run against a stand-in DOM
// ==========================================================================

class FakeElement {
  constructor(doc, tagName, attrs = {}) {
    this.ownerDocument = doc;
    this.tagName = tagName.toUpperCase();
    this.attrs = new Map(Object.entries(attrs));
    this.id = attrs.id ?? '';
    this.hidden = 'hidden' in attrs;
    this.value = attrs.value ?? '';
    this.textContent = '';
    this.listeners = new Map();
  }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  hasAttribute(name) { return this.attrs.has(name); }
  removeAttribute(name) { this.attrs.delete(name); }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  fire(type) {
    for (const fn of this.listeners.get(type) ?? []) fn({ type, target: this });
  }
}

/** A stand-in window clock: timers run only when the test moves time on. */
function makeClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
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
  };
}

function buildDocument(html) {
  const all = [];
  const byId = new Map();
  const doc = {
    readyState: 'complete',
    defaultView: makeClock(),
    getElementById: (id) => byId.get(id) ?? null,
    addEventListener() {},
  };
  for (const [, tag, attrText = ''] of html.matchAll(/<([a-zA-Z][a-zA-Z0-9]*)(\s[^>]*)?>/g)) {
    const attrs = {};
    for (const [, name, value] of attrText.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*"([^"]*)")?/g)) {
      attrs[name] = value ?? '';
    }
    const el = new FakeElement(doc, tag, attrs);
    all.push(el);
    if (attrs.id) byId.set(attrs.id, el);
  }
  doc.documentElement = all.find((el) => el.tagName === 'HTML') ?? null;
  return doc;
}

let pageCount = 0;

/** Loads a fresh copy of units-page.js with a stand-in document, so initPage() runs. */
async function openPage(lang = 'en') {
  const doc = buildDocument(PAGE_HTML[lang]);
  // Count what the script writes into each box.
  const writes = new Map(FIELDS.map((unit) => [unit, []]));
  for (const unit of FIELDS) {
    const box = doc.getElementById(FIELD_IDS[unit]);
    let value = box.value;
    Object.defineProperty(box, 'value', {
      get: () => value,
      set: (v) => { value = v; writes.get(unit).push(v); },
      configurable: true,
    });
  }
  globalThis.document = doc;
  try {
    pageCount += 1;
    await import(`../docs/js/units-page.js?page=${pageCount}`);
  } finally {
    delete globalThis.document;
  }
  const el = (id) => {
    const found = doc.getElementById(id);
    assert.ok(found, `#${id} is on the page`);
    return found;
  };
  const announcer = el('result-announce');
  const said = [];
  let text = announcer.textContent;
  Object.defineProperty(announcer, 'textContent', {
    get: () => text,
    set: (v) => { text = v; said.push(v); },
  });
  for (const list of writes.values()) list.length = 0; // only count what typing brings about
  return {
    el,
    said,
    writes,
    box: (unit) => el(FIELD_IDS[unit]),
    /** The brewer types: the browser sets the value, then fires input. */
    type(unit, value) {
      const box = el(FIELD_IDS[unit]);
      Object.getOwnPropertyDescriptor(box, 'value').set.call(box, value);
      writes.get(unit).pop(); // that write was the brewer's, not the script's
      box.fire('input');
    },
    value: (unit) => el(FIELD_IDS[unit]).value,
    shown: (id) => !el(id).hidden,
    text: (id) => el(id).textContent,
    wait(ms) { doc.defaultView.tick(ms); },
    pendingTimers: () => doc.defaultView.pending(),
  };
}

const HINT = Object.fromEntries(FIELDS.map((unit) => [unit, `${UNITS[unit].group}-hint`]));

for (const lang of LANGS) {
  const t = TEXT[lang];

  describe(`${FILE[lang]}: page wiring (stand-in DOM, T34)`, () => {
    test('the page opens with every box empty, no errors and nothing read out', async () => {
      const page = await openPage(lang);
      for (const unit of FIELDS) {
        const id = FIELD_IDS[unit];
        assert.equal(page.value(unit), '', unit);
        assert.ok(!page.shown(`${id}-error`), `#${id}-error hidden`);
        assert.equal(page.box(unit).getAttribute('aria-invalid'), null);
        assert.equal(page.box(unit).getAttribute('aria-describedby'), HINT[unit]);
      }
      page.wait(ANNOUNCE_DELAY_MS * 3);
      assert.deepEqual(page.said, []);
    });

    for (const [unit, typed, expected] of BOTH_WAYS) {
      test(`typing ${typed} in ${unit} fills in ${Object.entries(expected).map(([u, v]) => `${v} ${u}`).join(' and ')}, and leaves what was typed alone`, async () => {
        const page = await openPage(lang);
        page.type(unit, typed);
        for (const [other, text] of Object.entries(expected)) assert.equal(page.value(other), text, other);
        assert.equal(page.value(unit), typed, 'the box typed in keeps what was typed');
        assert.deepEqual(page.writes.get(unit), [], 'the script never writes into the box being typed in');
      });
    }

    test('typing in the other box of a pair turns it round: °F, then °C', async () => {
      const page = await openPage(lang);
      page.type('fahrenheit', '68');
      assert.equal(page.value('celsius'), '20.0');
      page.type('celsius', '25');
      assert.equal(page.value('fahrenheit'), '77.0');
      assert.equal(page.value('celsius'), '25');
      page.type('fahrenheit', '50');
      assert.equal(page.value('celsius'), '10.0');
      assert.equal(page.value('fahrenheit'), '50');
    });

    test('typing key by key updates the figures on every key, never touching the box typed in', async () => {
      const page = await openPage(lang);
      for (const value of ['1', '1.', '1.0', '1.05', '1.050']) page.type('sg', value);
      assert.equal(page.value('plato'), '12.39');
      assert.equal(page.value('sg'), '1.050');
      assert.deepEqual(page.writes.get('sg'), []);
    });

    test('weight: each of the three boxes fills in the other two', async () => {
      const page = await openPage(lang);
      page.type('grams', '1000');
      assert.deepEqual([page.value('ounces'), page.value('pounds')], ['35.27', '2.20']);
      page.type('ounces', '8');
      assert.deepEqual([page.value('grams'), page.value('pounds')], ['226.8', '0.50']);
      page.type('pounds', '2.5');
      assert.deepEqual([page.value('grams'), page.value('ounces')], ['1134.0', '40.00']);
    });

    test('clearing the box typed in empties the others in its group', async () => {
      const page = await openPage(lang);
      page.type('usGallons', '5');
      assert.equal(page.value('litres'), '18.93');
      page.type('usGallons', '');
      assert.equal(page.value('litres'), '');
      assert.ok(!page.shown('us-gallons-error'), 'a blank box is not an error');
    });

    test('a bad figure gets its message under that box, marks it invalid and empties the others in its group only', async () => {
      const page = await openPage(lang);
      page.type('litres', '20');
      page.type('psi', '12');
      page.type('litres', '20,5');
      assert.ok(page.shown('litres-error'));
      assert.equal(page.text('litres-error'), view('litres', '20,5', { lang }).errors.litres);
      assert.equal(page.box('litres').getAttribute('aria-invalid'), 'true');
      assert.equal(page.box('litres').getAttribute('aria-describedby'), 'volume-hint litres-error');
      assert.equal(page.value('usGallons'), '', 'no figures for that pair');
      assert.equal(page.value('bar'), '0.827', 'the other groups keep theirs');
      assert.equal(page.value('litres'), '20,5', 'what was typed stays');
    });

    test('typing in the other box clears the error, and the bad box fills in', async () => {
      const page = await openPage(lang);
      page.type('pounds', '1000');
      assert.ok(page.shown('pounds-error'));
      page.type('grams', '454');
      assert.ok(!page.shown('pounds-error'));
      assert.equal(page.box('pounds').getAttribute('aria-invalid'), null);
      assert.equal(page.box('pounds').getAttribute('aria-describedby'), 'weight-hint');
      assert.equal(page.value('pounds'), '1.00');
    });

    for (const [unit, typed] of TH_ERRORS) {
      test(`${unit} "${typed}": the message shows on #${FIELD_IDS[unit]}-error, in this page's language`, async () => {
        const page = await openPage(lang);
        page.type(unit, typed);
        assert.equal(page.text(`${FIELD_IDS[unit]}-error`), view(unit, typed, { lang }).errors[unit]);
        for (const other of FIELDS.filter((u) => u !== unit)) assert.ok(!page.shown(`${FIELD_IDS[other]}-error`), other);
      });
    }

    test('the screen-reader line comes once, a moment after typing stops, and says only what changed', async () => {
      const page = await openPage(lang);
      page.type('fahrenheit', '6');
      page.type('fahrenheit', '68');
      page.wait(ANNOUNCE_DELAY_MS - 1);
      assert.deepEqual(page.said, [], 'nothing before the pause is over');
      page.wait(1);
      assert.deepEqual(page.said, [fill(t.units.announceOne, { figure: fill(t.units.figures.celsius, { value: '20.0' }) })]);
      assert.equal(page.pendingTimers(), 0);

      page.type('fahrenheit', '68.0');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.length, 1, 'the same figure again: nothing new');

      page.type('fahrenheit', '500');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.at(-1), view('fahrenheit', '500', { lang }).errors.fahrenheit);

      page.type('pounds', '1');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.at(-1), lang === 'en' ? '453.6 grams, or 16.00 ounces.' : '453.6 กรัม หรือ 16.00 ออนซ์');
      assert.equal(page.text('result-announce'), page.said.at(-1));
      assert.equal(page.said.length, 3);
    });

    test('the figures fill in at once, without waiting for the screen-reader pause', async () => {
      const page = await openPage(lang);
      page.type('usGallons', '5');
      assert.equal(page.value('litres'), '18.93');
      assert.deepEqual(page.said, []);
    });

    test('if working out the view fails, the boxes the page fills in are emptied and the error goes on', async () => {
      const page = await openPage(lang);
      page.type('usGallons', '5');
      page.type('fahrenheit', '68');
      assert.equal(page.value('litres'), '18.93');
      // A box the page can't read stands in for a bug anywhere in the wiring (as in calculator.test.js).
      Object.defineProperty(page.box('plato'), 'value', { get() { throw new Error('test: box unreadable'); }, configurable: true });
      assert.throws(() => page.box('usGallons').fire('input'), /box unreadable/);
      assert.equal(page.value('litres'), '', 'old figures gone');
      assert.equal(page.value('celsius'), '', 'in every group');
      assert.equal(page.value('usGallons'), '5', 'what was typed stays');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.at(-1), t.promptCheck);
    });
  });
}

// ==========================================================================
// Part 3: the pages, THAI.md and COPY.md
// ==========================================================================

const tags = (html) => html.match(/<[a-zA-Z][^>]*>/g) ?? [];
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;
const plain = (fragment) => fragment.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const cspTag = (h) => h.match(/<meta http-equiv="Content-Security-Policy"[^>]*>/)?.[0];
const navOf = (h) => h.match(/<nav class="site-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? '';

for (const lang of LANGS) {
  const html = PAGE_HTML[lang];
  const file = FILE[lang];
  const allTags = tags(html);
  const byId = (id) => allTags.find((x) => attr(x, 'id') === id);
  const main = html.match(/<main\b[\s\S]*<\/main>/)?.[0] ?? '';
  const dir = lang === 'en' ? '' : 'th/';

  describe(`${file}: the page (T34)`, () => {
    test(`sets lang="${lang}", keeps noindex and has the calculator page's CSP word for word`, () => {
      assert.match(html, new RegExp(`^<!doctype html>\\s*<html lang="${lang}">`));
      assert.deepEqual(html.match(/<meta name="robots"[^>]*>/g), ['<meta name="robots" content="noindex">']);
      assert.ok(cspTag(html));
      assert.equal(cspTag(html), cspTag(read(`../docs/${dir}calculator.html`)));
    });

    test('loads units-page.js as an ES module, and no other script', () => {
      const scripts = allTags.filter((x) => /^<script\b/.test(x));
      assert.deepEqual(scripts.map((x) => attr(x, 'src')), [lang === 'en' ? 'js/units-page.js' : '../js/units-page.js']);
      assert.equal(attr(scripts[0], 'type'), 'module');
    });

    test('the menu is the other tool pages\' menu, with Tools as the current section and the switch to its twin', () => {
      const nav = (h) => navOf(h).replace(/href="[^"]*" hreflang/, 'hreflang');
      assert.equal(nav(html), nav(read(`../docs/${dir}refractometer.html`)));
      assert.deepEqual(html.match(/aria-current="[^"]*"/g), ['aria-current="true"']);
      assert.match(navOf(html), /<a href="tools\.html" aria-current="true">/);
      const other = lang === 'en' ? 'th' : 'en';
      assert.match(navOf(html), new RegExp(`<li class="site-nav__lang"><a href="${lang === 'en' ? 'th/units\\.html' : '\\.\\./units\\.html'}" hreflang="${other}" lang="${other}">${lang === 'en' ? 'ไทย' : 'English'}</a></li>`));
      assert.equal(html.match(/<link rel="alternate" hreflang="en" href="([^"]+)">/)?.[1], lang === 'en' ? 'units.html' : '../units.html');
      assert.equal(html.match(/<link rel="alternate" hreflang="th" href="([^"]+)">/)?.[1], lang === 'en' ? 'th/units.html' : 'units.html');
    });

    test('has the skip link, header and footer of the refractometer page', () => {
      const same = (h) => h.replace(/<li class="site-nav__lang"><a href="[^"]*"/, '');
      const head = (h) => same(h.match(/<a class="skip-link"[\s\S]*?<\/header>/)?.[0] ?? '');
      const refractometer = read(`../docs/${dir}refractometer.html`);
      assert.equal(head(html), head(refractometer));
      assert.equal(html.match(/<footer[\s\S]*?<\/footer>/)?.[0], refractometer.match(/<footer[\s\S]*?<\/footer>/)?.[0]);
    });

    test('one card per group, in page order, each an h2 section with a hint and its boxes, metric first', () => {
      const cards = [...main.matchAll(/<section class="card card--accent stack" aria-labelledby="(\w+)-heading">([\s\S]*?)<\/section>/g)];
      assert.deepEqual(cards.map((m) => m[1]), [...GROUP_ORDER]);
      for (const [, group, body] of cards) {
        assert.match(body, new RegExp(`^\\s*<h2 class="card__title" id="${group}-heading">[^<]+</h2>\\s*<p class="hint" id="${group}-hint">[^<]+</p>`));
        const boxes = [...body.matchAll(/<input\b[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
        assert.deepEqual(boxes, GROUPS[group].map((u) => FIELD_IDS[u]), group);
      }
    });

    test('every box is a text field with a label, the group hint it is described by, its unit symbol and an error slot that starts hidden', () => {
      for (const unit of FIELDS) {
        const id = FIELD_IDS[unit];
        const input = byId(id);
        assert.ok(input && /^<input\b/.test(input), `#${id}`);
        assert.equal(attr(input, 'type'), 'text');
        assert.equal(attr(input, 'inputmode'), 'decimal');
        assert.equal(attr(input, 'autocomplete'), 'off');
        assert.equal(attr(input, 'value'), null, 'empty in the HTML');
        assert.equal(attr(input, 'aria-describedby'), HINT[unit]);
        const label = html.match(new RegExp(`<label for="${id}">([^<]+)</label>`))?.[1];
        assert.ok(label && label.trim(), `#${id} has a label`);
        const symbol = html.match(new RegExp(`id="${id}"[^>]*>\\s*<span class="input-unit__unit" aria-hidden="true">([^<]+)</span>`))?.[1];
        assert.equal(symbol, UNITS[unit].symbol, `#${id} unit`);
        assert.match(byId(`${id}-error`) ?? '', /^<p class="field-error" id="[^"]+" hidden>$/);
      }
      const labels = [...html.matchAll(/<label for="[^"]+">([^<]+)<\/label>/g)].map((m) => m[1]);
      assert.equal(new Set(labels).size, labels.length, 'every label is different, so each box has its own name');
    });

    test('the only live region is the hidden screen-reader line, polite, atomic and empty, after the cards', () => {
      const live = allTags.filter((x) => attr(x, 'aria-live') !== null || /\srole="(status|alert|log)"/.test(x));
      assert.deepEqual(live, ['<div class="visually-hidden" id="result-announce" aria-live="polite" aria-atomic="true">']);
      assert.ok(html.includes(`${live[0]}</div>`), 'starts empty');
      assert.ok(main.indexOf('id="result-announce"') > main.lastIndexOf('</section>'));
    });

    // T37 added a minus button after the °C, °F and °P boxes. It only edits
    // its own box (tests/units-t37.test.js), so it stores and sends nothing.
    test('no form, no link and no button but the three minus buttons (T37) in the page itself: nothing is stored or sent', () => {
      assert.doesNotMatch(html, /<(form|textarea|select)\b/i);
      const buttons = allTags.filter((x) => /^<button\b/i.test(x));
      assert.deepEqual(buttons.map((x) => attr(x, 'id')), ['celsius-sign', 'fahrenheit-sign', 'plato-sign']);
      for (const button of buttons) assert.equal(attr(button, 'type'), 'button', 'never a submit button');
      assert.doesNotMatch(main, /<a\b/);
    });
  });
}

describe('units.html: the English words', () => {
  const html = PAGE_HTML.en;
  const main = plain(html.match(/<main\b[\s\S]*<\/main>/)[0]);

  test('heading, opening line and title', () => {
    assert.equal(plain(html.match(/<h1>([\s\S]*?)<\/h1>/)[1]), 'Unit converter');
    assert.equal(html.match(/<title>([^<]*)<\/title>/)[1], 'Unit converter · Floc Nation');
    assert.equal(html.match(/<p class="lead">([^<]*)<\/p>/)[1], 'Metric figures for a recipe written in US units: temperature, volume, weight, pressure and gravity.');
  });

  test('one line says US gallons differ from UK gallons, next to the gallons box', () => {
    const hint = html.match(/<p class="hint" id="volume-hint">([^<]*)<\/p>/)[1];
    assert.equal(hint, 'These are US gallons. A UK gallon is bigger: 4.546 litres.');
  });

  test('the factors in the note are the ones units.js uses', () => {
    assert.ok(main.includes(`1 US gallon is ${LITRES_PER_US_GALLON} litres`));
    assert.ok(main.includes('1 ounce is 28.349523125 grams'));
    assert.equal(Number((GRAMS_PER_OUNCE).toFixed(9)), 28.349523125);
    assert.ok(main.includes(`1 pound is ${GRAMS_PER_POUND} grams`));
    assert.ok(main.includes(`1 psi is ${BAR_PER_PSI} bar`));
    assert.ok(main.includes('°C is (°F − 32) × 5 ÷ 9.'));
  });

  test('brand voice: short sentences, no exclamation marks, no hype or selling words', () => {
    const blocks = [...html.matchAll(/<(h[1-6]|p|label)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => plain(m[2])).filter(Boolean);
    blocks.push(html.match(/<meta name="description" content="([^"]*)">/)[1]);
    assert.doesNotMatch(blocks.join(' '), /!/);
    assert.doesNotMatch(blocks.join(' '), /\b(amazing|awesome|ultimate|best|powerful|easy|simple|free|buy|sell|price|prices|shop|order)\b/i);
    for (const s of blocks.flatMap((b) => b.split(/(?<=[.?])\s+/))) assert.ok(s.split(/\s+/).length <= 20, `${s.split(/\s+/).length} words: ${s}`);
  });
});

/**
 * The text of a page in document order: text between tags, then the content,
 * aria-label and alt attributes. As in refractometer-page.test.js.
 */
function pieces(html) {
  const body = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<span class="visually-hidden">([^<]*)<\/span>/g, '$1');
  const text = body.split(/<[^>]*>/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const attrs = [...html.matchAll(/\s(?:content|aria-label|alt)="([^"]*)"/g)].map((m) => m[1]);
  return [...text, ...attrs];
}

/** Every table row in THAI.md, as [English, Thai]. */
const THAI_ROWS = THAI_MD.split('\n')
  .filter((l) => l.startsWith('| ') && l.endsWith(' |') && !l.startsWith('| English |') && !l.startsWith('|---'))
  .map((l) => l.slice(2, -2).split(' | '))
  .filter((cells) => cells.length === 2);

describe('THAI.md: the T34 section pairs every new Thai string with its English', () => {
  const at = THAI_MD.indexOf('\n## Added Mon 30 Nov (T34)');
  const section = THAI_MD.slice(at);
  const table = (heading) => {
    const start = section.indexOf(`\n### ${heading}`);
    assert.ok(start >= 0, `T34 section has "### ${heading}"`);
    const end = section.indexOf('\n#', start + 1);
    return section.slice(start, end < 0 ? undefined : end).split('\n')
      .filter((l) => l.startsWith('| ') && !l.startsWith('| English |'))
      .map((l) => l.slice(2, -2).split(' | '));
  };

  test('THAI.md has the T34 section, after the T31 one', () => {
    assert.ok(at > THAI_MD.indexOf('\n## Added Mon 30 Nov (T31)'));
  });

  test('th/units.html: every piece of Thai sits next to the English from units.html, in the same place', () => {
    const en = pieces(PAGE_HTML.en);
    const th = pieces(PAGE_HTML.th);
    assert.equal(th.length, en.length, 'the same pieces of text, in the same order');
    const unpaired = [];
    th.forEach((t, i) => {
      if (THAI.test(t) && !THAI_ROWS.some(([e, x]) => x === t && e === en[i])) unpaired.push(`| ${en[i]} | ${t} |`);
    });
    assert.deepEqual(unpaired, []);
  });

  test('the converter page table lists the page\'s new words in page order, and nothing that isn\'t on the page', () => {
    const en = pieces(PAGE_HTML.en);
    const th = pieces(PAGE_HTML.th);
    const listed = table('Unit converter page (`docs/th/units.html`)');
    const onPage = new Set(th.map((t, i) => `${en[i]} | ${t}`));
    for (const [e, t] of listed) assert.ok(onPage.has(`${e} | ${t}`), `| ${e} | ${t} |`);
    // Title and description first, as in the other THAI.md tables, then the page from top to bottom.
    const description = PAGE_HTML.th.match(/<meta name="description" content="([^"]*)">/)[1];
    assert.equal(listed[1][1], description, 'the description comes second, after the title');
    const order = listed.filter(([, t]) => t !== description).map(([, t]) => th.indexOf(t));
    assert.deepEqual(order, [...order].sort((a, b) => a - b), 'page order');
  });

  test('every Thai string under `units` in i18n.js is in the T34 i18n.js table, next to its English', () => {
    const rows = table('Text the unit converter writes while you type (`docs/js/i18n.js`)').map(([e, t]) => `${e} | ${t}`);
    const th = TEXT.th.units;
    const en = TEXT.en.units;
    const expected = [
      ...FIELDS.map((u) => `${en.figures[u]} | ${th.figures[u]}`),
      `${en.announceOne} | ${th.announceOne}`,
      `${en.announceTwo} | ${th.announceTwo}`,
      ...Object.entries(th.errors).map(([key, t]) => `(${key}) | ${t}`),
    ];
    assert.deepEqual(rows, expected);
  });

  test('the notes for the native speaker cover the choices: Latin unit symbols, psi, Plato and the screen-reader lines', () => {
    const notes = section.slice(0, section.indexOf('\n### '));
    for (const word of ['L, gal, g, oz, lb, bar, psi, SG', 'ปอนด์ต่อตารางนิ้ว', 'เพลโต', 'แปลงหน่วย', 'แกลลอนอังกฤษ', '453.6 กรัม หรือ 16.00 ออนซ์']) {
      assert.ok(notes.includes(word), word);
    }
  });
});

describe('COPY.md: the converter\'s line on the Tools page, for gate G4', () => {
  test('the line is the page\'s heading and opening line, marked new in T34 and not signed off', () => {
    const lines = COPY_MD.split('\n');
    const at = lines.indexOf('**Unit converter** Metric figures for a recipe written in US units: temperature, volume, weight, pressure and gravity.');
    assert.ok(at >= 0, 'COPY.md has the line');
    assert.ok(at > lines.indexOf('## New in T31 (Mon 30 Nov): the Tools page and a shorter menu'), 'in the T31 section');
    assert.ok(at < lines.indexOf('## Thai version (draft, waits for the Thai check)'));
    const note = lines.slice(at + 1).find((l) => l.trim() !== '');
    assert.match(note, /^\*New in T34 \(Mon 30 Nov\), not signed off yet\..*gate G4.*\*$/);
  });
});
