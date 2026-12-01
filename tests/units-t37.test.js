// Tests for T37: negative figures on phone keypads, on the unit converter
// (docs/units.html, docs/th/units.html, docs/js/units-page.js).
//
// iPhone decimal keypads have no minus key, so the °C, °F and °P boxes each
// get a minus button after them. It puts the plain hyphen-minus "-" that
// units.js reads in front of the figure, or takes it off.
//
// Part 1 checks the pure parts: SIGNED_FIELDS, flipSign(), hasMinus() and a
// sign on its own in computeUnitsView(). Part 2 runs the real DOM wiring
// against a small stand-in DOM built from the two pages, as
// units-page.test.js does, with a focus and a caret. Part 3 checks the
// pages, the stylesheet and THAI.md. The layout at 360 and 320 px is checked
// in Chrome outside npm test, which has no browser (see the T37 builder
// report). Node's built-in runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import {
  ANNOUNCE_DELAY_MS,
  FIELDS,
  FIELD_IDS,
  SIGNED_FIELDS,
  computeUnitsView,
  figureText,
  flipSign,
  hasMinus,
} from '../docs/js/units-page.js';
import { GROUPS, RANGES, UNITS, UnitInputError, convert } from '../docs/js/units.js';
import { TEXT, fill } from '../docs/js/i18n.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const PAGE_HTML = { en: read('../docs/units.html'), th: read('../docs/th/units.html') };
const FILE = { en: 'units.html', th: 'th/units.html' };
const PAGE_JS = read('../docs/js/units-page.js');
const CSS = read('../docs/css/site.css');
const THAI_MD = read('../THAI.md');
const LANGS = ['en', 'th'];
const MINUS = '−'; // the typographic minus the buttons show
const HYPHEN = '-'; // the hyphen-minus the boxes take

const SIGN_IDS = ['celsius-sign', 'fahrenheit-sign', 'plato-sign'];
const NAMES = {
  en: ['Minus sign for degrees Celsius', 'Minus sign for degrees Fahrenheit', 'Minus sign for degrees Plato'],
  th: ['เครื่องหมายลบสำหรับองศาเซลเซียส', 'เครื่องหมายลบสำหรับองศาฟาเรนไฮต์', 'เครื่องหมายลบสำหรับองศาเพลโต'],
};

const view = (unit, value, lang = 'en') =>
  computeUnitsView({ [unit]: value }, { lang, sources: { [UNITS[unit].group]: unit } });
const mates = (unit) => GROUPS[UNITS[unit].group].filter((u) => u !== unit);
const errorOf = (fn) => {
  try {
    fn();
  } catch (err) {
    return err;
  }
  assert.fail('expected an error');
};

// ==========================================================================
// Part 1: the pure parts
// ==========================================================================

describe('T37: which boxes get a minus button', () => {
  test('SIGNED_FIELDS is °C, °F and °P: the boxes whose limits in units.js go below zero', () => {
    assert.deepEqual([...SIGNED_FIELDS], ['celsius', 'fahrenheit', 'plato']);
    for (const unit of FIELDS) assert.equal(SIGNED_FIELDS.includes(unit), RANGES[unit].min < 0, unit);
    assert.ok(Object.isFrozen(SIGNED_FIELDS));
  });

  test('the figures in the ticket are in range: -1 °C for lagering, -18 °C for a freezer, the lowest °F and °P', () => {
    for (const [unit, figure] of [['celsius', '-1'], ['celsius', '-18'], ['celsius', '-20'], ['fahrenheit', '-4'], ['plato', '-5.26'], ['plato', '-1']]) {
      assert.equal(convert(unit, figure)[unit], Number(figure), `${figure} ${unit}`);
    }
  });
});

describe('T37: flipSign() puts a minus in front of the figure or takes it off', () => {
  const CASES = [
    // [box holds, after a press]
    ['', '-'],
    ['-', ''],
    ['18', '-18'],
    ['-18', '18'],
    ['+18', '-18'],
    ['1', '-1'],
    ['0', '-0'],
    ['-0', '0'],
    ['18.5', '-18.5'],
    ['.5', '-.5'],
    ['5.', '-5.'],
    ['1.050', '-1.050'],
    [' 18', ' -18'],
    ['  -5 ', '  5 '],
    ['\t+2', '\t-2'],
    ['abc', '-abc'],
    ['-abc', 'abc'],
    ['--5', '-5'],
    ['+', '-'],
    ['   ', '   -'],
    [`${MINUS}18`, `-${MINUS}18`],
  ];
  for (const [before, after] of CASES) {
    test(`${JSON.stringify(before)} becomes ${JSON.stringify(after)}`, () => {
      assert.equal(flipSign(before).text, after);
    });
  }

  test('two presses give back what was typed, unless it started with a plus (or two minuses)', () => {
    for (const [before] of CASES) {
      if (before.trimStart().startsWith('--')) continue;
      const twice = flipSign(flipSign(before).text).text;
      if (before.trimStart().startsWith('+')) assert.equal(twice, before.replace('+', ''), JSON.stringify(before));
      else assert.equal(twice, before, JSON.stringify(before));
    }
  });

  test('the minus it puts in is the hyphen-minus units.js reads, never the typographic minus (U+2212)', () => {
    for (const [before] of CASES) {
      const { text } = flipSign(before);
      assert.equal([...text].filter((c) => c === MINUS).length, [...before].filter((c) => c === MINUS).length, JSON.stringify(before));
    }
    assert.equal(flipSign('18').text[0], HYPHEN);
    assert.equal(flipSign('18').text.codePointAt(0), 0x2d);
  });

  test('units.js takes every figure a press makes from a figure it takes, and reads it as that figure below zero', () => {
    for (const unit of SIGNED_FIELDS) {
      const { min } = RANGES[unit];
      const figures = ['0', '0.5', '.5', '1', '1.', '4', '5.26', '17.8', '18', '20', String(-min)];
      for (const typed of figures) {
        if (Number(typed) > -min) continue;
        const flipped = flipSign(typed).text;
        assert.equal(convert(unit, flipped)[unit], -Number(typed) + 0, `${flipped} ${unit}`);
        assert.equal(convert(unit, flipSign(flipped).text)[unit], Number(typed), `${typed} ${unit} back`);
      }
    }
  });

  test('a pasted typographic minus (U+2212) is still turned down by units.js, as in the other tools, so the button never makes one', () => {
    const err = errorOf(() => convert('celsius', `${MINUS}18`));
    assert.ok(err instanceof UnitInputError);
    assert.equal(err.code, 'not-number');
  });

  test('anything that isn\'t text counts as an empty box', () => {
    for (const odd of [undefined, null, 18, {}, []]) assert.deepEqual(flipSign(odd), { text: '-', start: null, end: null });
  });

  test('the caret stays where it was in the figure', () => {
    // [box holds, caret start, caret end, after, new start, new end]
    for (const [before, start, end, text, newStart, newEnd] of [
      ['', 0, 0, '-', 1, 1],
      ['18', 2, 2, '-18', 3, 3],
      ['18', 0, 0, '-18', 1, 1],
      ['18', 1, 1, '-18', 2, 2],
      ['18', 0, 2, '-18', 1, 3],
      ['-18', 3, 3, '18', 2, 2],
      ['-18', 1, 1, '18', 0, 0],
      ['-18', 0, 0, '18', 0, 0],
      ['-18', 0, 3, '18', 0, 2],
      ['+18', 3, 3, '-18', 3, 3],
      [' 18', 0, 0, ' -18', 0, 0],
      [' 18', 1, 1, ' -18', 2, 2],
      [' 18', 3, 3, ' -18', 4, 4],
      ['  -5', 3, 3, '  5', 2, 2],
      ['-', 1, 1, '', 0, 0],
    ]) {
      assert.deepEqual(flipSign(before, start, end), { text, start: newStart, end: newEnd }, `${JSON.stringify(before)} at ${start}-${end}`);
    }
  });

  test('no caret given, or one that isn\'t a position, gives no caret back', () => {
    assert.deepEqual(flipSign('18'), { text: '-18', start: null, end: null });
    assert.deepEqual(flipSign('18', null, null), { text: '-18', start: null, end: null });
    assert.deepEqual(flipSign('18', -1, 1.5), { text: '-18', start: null, end: null });
    assert.deepEqual(flipSign('18', 'x', NaN), { text: '-18', start: null, end: null });
  });

  test('a caret past the end stays within the new text', () => {
    assert.deepEqual(flipSign('-18', 9, 9), { text: '18', start: 2, end: 2 });
  });
});

describe('T37: hasMinus() says when a minus button shows as pressed', () => {
  test('true for a figure that starts with a hyphen-minus, after any spaces', () => {
    for (const text of ['-', '-18', ' -18', '\t-0', '-abc', '--5']) assert.equal(hasMinus(text), true, JSON.stringify(text));
  });

  test('false for anything else, a typographic minus or dash included', () => {
    for (const text of ['', ' ', '18', '+18', '1-', `${MINUS}18`, '–18', '－18', undefined, null, -18]) {
      assert.equal(hasMinus(text), false, JSON.stringify(text));
    }
  });
});

describe('T37: a sign on its own is the start of a figure, not an error', () => {
  for (const lang of LANGS) {
    test(`${lang}: "-" or "+" alone in any box, with or without spaces, shows no error and empties the rest of its card`, () => {
      for (const unit of FIELDS) {
        for (const typed of ['-', '+', ' - ', '\t+']) {
          const v = view(unit, typed, lang);
          assert.deepEqual(v.errors, {}, `${JSON.stringify(typed)} in ${unit}`);
          for (const m of mates(unit)) assert.equal(v.filled[m], '', `${JSON.stringify(typed)} in ${unit}: ${m}`);
          assert.equal(v.results[UNITS[unit].group], null);
        }
      }
    });

    test(`${lang}: anything more than a sign is checked as before`, () => {
      assert.ok(view('celsius', '-.', lang).errors.celsius, '"-." is not a number');
      assert.ok(view('celsius', '--', lang).errors.celsius, '"--" is not a number');
      assert.ok(view('celsius', '- 5', lang).errors.celsius, '"- 5" is not a number');
      assert.ok(view('litres', '-5', lang).errors.litres, 'no volume below 0');
      assert.equal(view('celsius', '-18', lang).filled.fahrenheit, '-0.4');
    });
  }

  test('negative figures in each signed box fill in their card', () => {
    for (const [unit, typed, expected] of [
      ['celsius', '-1', { fahrenheit: '30.2' }],
      ['celsius', '-18', { fahrenheit: '-0.4' }],
      ['celsius', '-20', { fahrenheit: '-4.0' }],
      ['fahrenheit', '-4', { celsius: '-20.0' }],
      ['fahrenheit', '-0.4', { celsius: '-18.0' }],
      ['plato', '-1', { sg: figureText(convert('plato', -1).sg, 4) }],
      ['plato', '-5.26', { sg: '0.9800' }],
    ]) {
      assert.deepEqual(view(unit, typed).filled, { ...view(unit, typed).filled, ...expected }, `${typed} ${unit}`);
      assert.deepEqual(view(unit, typed).errors, {});
    }
    assert.equal(figureText(convert('plato', -1).sg, 4), '0.9961');
  });
});

// ==========================================================================
// Part 2: the DOM wiring, run against a stand-in DOM with a focus and a caret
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
    this.selectionStart = 0;
    this.selectionEnd = 0;
    this.selections = [];
  }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  hasAttribute(name) { return this.attrs.has(name); }
  removeAttribute(name) { this.attrs.delete(name); }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  setSelectionRange(start, end) {
    this.selectionStart = start;
    this.selectionEnd = end;
    this.selections.push([start, end]);
  }
  /** Fires an event and says whether a listener cancelled it. */
  fire(type) {
    const event = { type, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    for (const fn of this.listeners.get(type) ?? []) fn(event);
    return event;
  }
}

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
  };
}

function buildDocument(html) {
  const all = [];
  const byId = new Map();
  const doc = {
    readyState: 'complete',
    defaultView: makeClock(),
    activeElement: null,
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
    await import(`../docs/js/units-page.js?t37=${pageCount}`);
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
  for (const list of writes.values()) list.length = 0;
  const box = (unit) => el(FIELD_IDS[unit]);
  const sign = (unit) => el(`${FIELD_IDS[unit]}-sign`);
  return {
    doc,
    said,
    writes,
    box,
    sign,
    /** The brewer types: the browser sets the value and the caret, then fires input. */
    type(unit, value) {
      const b = box(unit);
      Object.getOwnPropertyDescriptor(b, 'value').set.call(b, value);
      writes.get(unit).pop();
      b.selectionStart = value.length;
      b.selectionEnd = value.length;
      b.fire('input');
    },
    /** A tap or click on a minus button: mousedown, then (focus moves unless cancelled) click. */
    tap(unit) {
      const button = sign(unit);
      const down = button.fire('mousedown');
      if (!down.defaultPrevented) doc.activeElement = button;
      return button.fire('click');
    },
    /** A keyboard press on a minus button: it has the focus, then click. */
    press(unit) {
      doc.activeElement = sign(unit);
      return sign(unit).fire('click');
    },
    focus(unit) { doc.activeElement = box(unit); },
    value: (unit) => box(unit).value,
    pressed: (unit) => sign(unit).getAttribute('aria-pressed'),
    shown: (id) => !el(id).hidden,
    text: (id) => el(id).textContent,
    wait(ms) { doc.defaultView.tick(ms); },
  };
}

for (const lang of LANGS) {
  const t = TEXT[lang];
  const line = (unit, value) => fill(t.units.announceOne, { figure: fill(t.units.figures[unit], { value }) });

  describe(`${FILE[lang]}: the minus buttons (stand-in DOM, T37)`, () => {
    test('the page opens with every minus button not pressed', async () => {
      const page = await openPage(lang);
      for (const unit of SIGNED_FIELDS) assert.equal(page.pressed(unit), 'false', unit);
    });

    test('a tap keeps the focus, and so the phone keypad, in the box', async () => {
      const page = await openPage(lang);
      page.focus('celsius');
      page.type('celsius', '18');
      const down = page.sign('celsius').fire('mousedown');
      assert.equal(down.defaultPrevented, true, 'mousedown is cancelled');
      page.sign('celsius').fire('click');
      assert.equal(page.doc.activeElement, page.box('celsius'));
      assert.equal(page.value('celsius'), '-18');
    });

    test('-18 °C: type 18, tap minus. °F fills in -0.4, and a second tap gives back 18 and 64.4', async () => {
      const page = await openPage(lang);
      page.focus('celsius');
      page.type('celsius', '18');
      assert.equal(page.value('fahrenheit'), '64.4');
      page.tap('celsius');
      assert.equal(page.value('celsius'), '-18');
      assert.equal(page.value('fahrenheit'), '-0.4');
      assert.equal(page.pressed('celsius'), 'true');
      assert.ok(!page.shown('celsius-error'));
      page.tap('celsius');
      assert.equal(page.value('celsius'), '18');
      assert.equal(page.value('fahrenheit'), '64.4');
      assert.equal(page.pressed('celsius'), 'false');
    });

    test('-1 °C: tap minus first on the empty box, then type. No error while the box holds only the minus', async () => {
      const page = await openPage(lang);
      page.focus('celsius');
      page.tap('celsius');
      assert.equal(page.value('celsius'), '-');
      assert.equal(page.pressed('celsius'), 'true');
      assert.ok(!page.shown('celsius-error'), 'a minus on its own is not an error');
      assert.equal(page.box('celsius').getAttribute('aria-invalid'), null);
      assert.equal(page.value('fahrenheit'), '');
      assert.deepEqual(page.box('celsius').selections.at(-1), [1, 1], 'the caret sits after the minus, ready for the figure');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.deepEqual(page.said, [], 'nothing to read out yet');
      page.type('celsius', '-1');
      assert.equal(page.value('fahrenheit'), '30.2');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.deepEqual(page.said, [line('fahrenheit', '30.2')]);
    });

    test('the caret stays where it was in the figure', async () => {
      const page = await openPage(lang);
      page.focus('celsius');
      page.type('celsius', '18');
      page.box('celsius').selectionStart = 1;
      page.box('celsius').selectionEnd = 1;
      page.tap('celsius');
      assert.deepEqual(page.box('celsius').selections.at(-1), [2, 2]);
      page.tap('celsius');
      assert.deepEqual(page.box('celsius').selections.at(-1), [1, 1]);
    });

    test('°F and °P have their own minus buttons, which fill in their cards', async () => {
      const page = await openPage(lang);
      page.focus('fahrenheit');
      page.type('fahrenheit', '4');
      page.tap('fahrenheit');
      assert.equal(page.value('fahrenheit'), '-4');
      assert.equal(page.value('celsius'), '-20.0');
      page.focus('plato');
      page.type('plato', '1');
      page.tap('plato');
      assert.equal(page.value('plato'), '-1');
      assert.equal(page.value('sg'), '0.9961');
      assert.equal(page.pressed('plato'), 'true');
    });

    test('a press writes once into its own box, and the page then fills in the others as if the minus was typed', async () => {
      const page = await openPage(lang);
      page.focus('celsius');
      page.type('celsius', '18');
      page.tap('celsius');
      assert.deepEqual(page.writes.get('celsius'), ['-18']);
      assert.deepEqual(page.writes.get('fahrenheit'), ['64.4', '-0.4']);
      for (const unit of FIELDS.filter((u) => !['celsius', 'fahrenheit'].includes(u))) assert.deepEqual(page.writes.get(unit), [], unit);
    });

    test('pressing a filled-in box\'s minus makes that box the one typed in', async () => {
      const page = await openPage(lang);
      page.type('celsius', '-20');
      assert.equal(page.value('fahrenheit'), '-4.0');
      assert.equal(page.pressed('fahrenheit'), 'true', 'pressed: the figure filled in is below zero');
      page.press('fahrenheit');
      assert.equal(page.value('fahrenheit'), '4.0', 'what was in the box, without its minus');
      assert.equal(page.value('celsius'), '-15.6', '°C now fills in from °F');
      assert.equal(page.pressed('fahrenheit'), 'false');
      assert.equal(page.pressed('celsius'), 'true');
    });

    test('each button shows as pressed whenever its box starts with a minus: typed, filled in or pressed', async () => {
      const page = await openPage(lang);
      page.type('fahrenheit', '0');
      assert.equal(page.value('celsius'), '-17.8');
      assert.equal(page.pressed('celsius'), 'true');
      assert.equal(page.pressed('fahrenheit'), 'false');
      page.type('fahrenheit', '');
      assert.equal(page.pressed('celsius'), 'false', 'emptied');
      page.type('plato', '-0.5');
      assert.equal(page.pressed('plato'), 'true', 'typed with a keyboard that has a minus');
      page.type('sg', '1.050');
      assert.equal(page.pressed('plato'), 'false', 'filled in, 12.39');
    });

    test('from the keyboard: the focus stays on the button, the box changes and no caret is set', async () => {
      const page = await openPage(lang);
      page.type('celsius', '18');
      page.press('celsius');
      assert.equal(page.doc.activeElement, page.sign('celsius'));
      assert.equal(page.value('celsius'), '-18');
      assert.deepEqual(page.box('celsius').selections, []);
      page.press('celsius');
      assert.equal(page.value('celsius'), '18');
    });

    test('a figure out of range after a press gets its message, and a second press clears it', async () => {
      const page = await openPage(lang);
      page.type('celsius', '30');
      page.press('celsius');
      assert.ok(page.shown('celsius-error'));
      assert.equal(page.text('celsius-error'), view('celsius', '-30', lang).errors.celsius);
      assert.equal(page.box('celsius').getAttribute('aria-invalid'), 'true');
      assert.equal(page.value('fahrenheit'), '');
      page.press('celsius');
      assert.ok(!page.shown('celsius-error'));
      assert.equal(page.value('fahrenheit'), '86.0');
    });

    test('the screen-reader line reads the figure that filled in, a moment after each press', async () => {
      const page = await openPage(lang);
      page.type('celsius', '18');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.deepEqual(page.said, [line('fahrenheit', '64.4')]);
      page.press('celsius');
      page.wait(ANNOUNCE_DELAY_MS - 1);
      assert.equal(page.said.length, 1, 'not before the pause is over');
      page.wait(1);
      assert.deepEqual(page.said, [line('fahrenheit', '64.4'), line('fahrenheit', '-0.4')]);
      page.press('celsius');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.at(-1), line('fahrenheit', '64.4'));
      assert.equal(page.text('result-announce'), line('fahrenheit', '64.4'));
    });

    test('typing a minus on its own in any box (a keyboard that has one) shows no error', async () => {
      const page = await openPage(lang);
      for (const unit of FIELDS) {
        page.type(unit, '-');
        assert.ok(!page.shown(`${FIELD_IDS[unit]}-error`), unit);
        for (const m of mates(unit)) assert.equal(page.value(m), '', `${unit}: ${m}`);
      }
    });
  });
}

// ==========================================================================
// Part 3: the pages, the stylesheet and THAI.md
// ==========================================================================

const tags = (html) => html.match(/<[a-zA-Z][^>]*>/g) ?? [];
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;

for (const lang of LANGS) {
  const html = PAGE_HTML[lang];
  const allTags = tags(html);
  const buttons = allTags.filter((x) => /^<button\b/.test(x));

  describe(`${FILE[lang]}: the minus buttons in the HTML (T37)`, () => {
    test('one button after each of the °C, °F and °P boxes, inside its box\'s row, right after the unit', () => {
      assert.deepEqual(buttons.map((b) => attr(b, 'id')), SIGN_IDS);
      for (const unit of SIGNED_FIELDS) {
        const id = FIELD_IDS[unit];
        const row = html.match(new RegExp(`<div class="input-unit">\\s*<input [^>]*id="${id}"[^>]*>\\s*<span class="input-unit__unit" aria-hidden="true">[^<]*</span>\\s*(<button [^>]*>[^<]*</button>)\\s*</div>`));
        assert.ok(row, `#${id}-sign sits in #${id}'s row`);
        assert.equal(attr(row[1], 'id'), `${id}-sign`);
      }
    });

    test('each is a plain toggle button: type="button", not pressed, naming the box it changes, showing a minus', () => {
      buttons.forEach((b, i) => {
        const unit = SIGNED_FIELDS[i];
        assert.equal(attr(b, 'type'), 'button');
        assert.equal(attr(b, 'class'), 'input-unit__sign');
        assert.equal(attr(b, 'aria-pressed'), 'false');
        assert.equal(attr(b, 'aria-controls'), FIELD_IDS[unit]);
      });
      const shown = [...html.matchAll(/<button [^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);
      assert.deepEqual(shown, [MINUS, MINUS, MINUS]);
    });

    test(`its spoken name is in the page's language, starts with the minus sign it shows and ends with the box's own label`, () => {
      assert.deepEqual(buttons.map((b) => attr(b, 'aria-label')), NAMES[lang]);
      buttons.forEach((b, i) => {
        const id = FIELD_IDS[SIGNED_FIELDS[i]];
        const name = attr(b, 'aria-label');
        const label = html.match(new RegExp(`<label for="${id}">([^<]+)</label>`))[1];
        assert.ok(name.toLowerCase().endsWith(label.toLowerCase()), `${name} / ${label}`);
        assert.ok(lang === 'en' ? name.startsWith('Minus') : name.startsWith('เครื่องหมายลบ'), name);
      });
      assert.equal(new Set(NAMES[lang]).size, 3, 'three different names');
    });

    test('every box keeps the decimal keypad, the °C, °F and °P boxes included', () => {
      for (const unit of FIELDS) {
        const input = allTags.find((x) => /^<input\b/.test(x) && attr(x, 'id') === FIELD_IDS[unit]);
        assert.equal(attr(input, 'inputmode'), 'decimal', unit);
        assert.equal(attr(input, 'type'), 'text', unit);
      }
    });

    test('keyboard order: each box, then its minus button; no tabindex or autofocus', () => {
      const order = [...html.matchAll(/<(?:input|button)\b[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
      assert.deepEqual(order, FIELDS.flatMap((u) => (SIGNED_FIELDS.includes(u) ? [FIELD_IDS[u], `${FIELD_IDS[u]}-sign`] : [FIELD_IDS[u]])));
      assert.doesNotMatch(html, /\stabindex=|\sautofocus\b/);
    });

    test('no inline event handlers, and the hints stay as they were', () => {
      assert.deepEqual(allTags.filter((x) => /\son[a-z]+\s*=/i.test(x)), []);
      const hint = html.match(/<p class="hint" id="temperature-hint">([^<]*)<\/p>/)[1];
      assert.equal(hint, lang === 'en' ? 'From the freezer to the boil.' : 'ตั้งแต่ในช่องแช่แข็งจนถึงจุดเดือด');
    });

    test('noindex and the CSP are word for word the calculator page\'s', () => {
      const dir = lang === 'en' ? '' : 'th/';
      const calc = read(`../docs/${dir}calculator.html`);
      const csp = (h) => h.match(/<meta http-equiv="Content-Security-Policy"[^>]*>/g);
      assert.deepEqual(html.match(/<meta name="robots"[^>]*>/g), ['<meta name="robots" content="noindex">']);
      assert.deepEqual(csp(html), csp(calc));
      assert.equal(csp(html).length, 1);
    });
  });
}

describe('units-page.js: the minus buttons are wired safely (T37)', () => {
  test('no HTML is written from code, no eval, no handler properties', () => {
    assert.doesNotMatch(PAGE_JS, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|\.on[a-z]+\s*=/);
  });

  test('the box changes through .value only, and the buttons through aria-pressed', () => {
    assert.match(PAGE_JS, /control\.value = next\.text;/);
    assert.match(PAGE_JS, /setAttr\(button, 'aria-pressed', hasMinus\(field\(unit\)\.value\) \? 'true' : 'false'\)/);
  });
});

describe('site.css: the minus button (T37)', () => {
  const rule = (selector) => {
    const at = CSS.indexOf(`\n${selector} {`);
    assert.ok(at >= 0, `${selector} rule`);
    return CSS.slice(at, CSS.indexOf('}', at));
  };

  test('a 44 px square key: 2.75rem wide, the buttons\' 2.75rem tall, no padding, and a quick second tap never zooms', () => {
    const r = rule('.input-unit__sign');
    assert.match(r, /width: 2\.75rem;/);
    assert.match(r, /padding: 0;/);
    assert.match(r, /flex: none;/);
    assert.match(r, /touch-action: manipulation;/);
    assert.match(rule('.button,\nbutton'), /min-height: 2\.75rem;/);
  });

  test('navy on white while not pressed, white on navy while pressed: brand colours only', () => {
    const off = rule('.input-unit__sign');
    assert.match(off, /color: var\(--navy\);/);
    assert.match(off, /background: var\(--white\);/);
    assert.match(off, /border-color: var\(--muted\);/);
    const on = rule('.input-unit__sign[aria-pressed="true"],\n.input-unit__sign[aria-pressed="true"]:hover');
    assert.match(on, /color: var\(--white\);/);
    assert.match(on, /background: var\(--navy\);/);
  });

  test('the class is used on the two converter pages only', () => {
    const DOCS = new URL('../docs/', import.meta.url);
    const files = readdirSync(DOCS, { recursive: true }).map(String).filter((f) => f.endsWith('.html'));
    const using = files.filter((f) => readFileSync(new URL(f, DOCS), 'utf8').includes('input-unit__sign')).sort();
    assert.deepEqual(using, ['th/units.html', 'units.html']);
  });
});

describe('THAI.md: the T37 section pairs the buttons\' Thai names with their English', () => {
  const at = THAI_MD.indexOf('\n## Added Tue 1 Dec (T37)');
  const next = THAI_MD.indexOf('\n## ', at + 1);
  const section = THAI_MD.slice(at, next < 0 ? undefined : next);

  test('THAI.md has the T37 section, after the T35 one', () => {
    assert.ok(at > 0);
    assert.ok(at > THAI_MD.indexOf('\n## Added Mon 30 Nov (T35)'));
  });

  test('its table lists the three names, English next to Thai, in page order', () => {
    const start = section.indexOf('\n### Unit converter page, the minus buttons (`docs/th/units.html`)');
    assert.ok(start >= 0);
    const rows = section.slice(start).split('\n')
      .filter((l) => l.startsWith('| ') && !l.startsWith('| English |'))
      .map((l) => l.slice(2, -2).split(' | '));
    assert.deepEqual(rows, NAMES.en.map((en, i) => [en, NAMES.th[i]]));
  });

  test('the notes say what the button shows and what a screen reader adds', () => {
    assert.ok(section.includes('เครื่องหมายลบ'));
    assert.ok(section.includes('ค่าติดลบ'));
    assert.ok(section.includes('pressed'));
    assert.ok(section.includes('nothing is new in `docs/js/i18n.js`'));
  });
});
