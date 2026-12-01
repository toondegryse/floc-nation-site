// T37 tester checks: negative figures on phone keypads, on the unit converter
// (docs/units.html, docs/th/units.html, docs/js/units-page.js, site.css,
// THAI.md).
//
// The builder's own tests are in tests/units-t37.test.js. These add what they
// leave out: the ticket's figures worked out here from PROJECT.md, bad input
// next to a sign in every box with the exact messages, the lower limits
// reached with the button, aria-pressed in every path, the screen-reader line
// for a press that goes out of range, English and Thai page parity, and the
// contrast of the button worked out from the brand colours in site.css.
//
// The layout at 360 and 320 px, touch, Tab order, Space and Enter and the
// focus ring were checked in Chromium outside npm test (npm test has no
// browser and no packages; see the T37 tester report). Node's built-in
// runner only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ANNOUNCE_DELAY_MS,
  FIELDS,
  FIELD_IDS,
  SIGNED_FIELDS,
  computeUnitsView,
  flipSign,
  hasMinus,
  unitsAnnouncement,
} from '../docs/js/units-page.js';
import { GROUPS, RANGES, UNITS, UnitInputError, convert } from '../docs/js/units.js';
import { TEXT, fill } from '../docs/js/i18n.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const PAGE_HTML = { en: read('../docs/units.html'), th: read('../docs/th/units.html') };
const CSS = read('../docs/css/site.css');
const THAI_MD = read('../THAI.md');
const LANGS = ['en', 'th'];
const U2212 = '−';

/** What the page shows when `typed` is in `unit`'s box and that box is its card's source. */
const view = (unit, typed, lang = 'en') =>
  computeUnitsView({ [unit]: typed }, { lang, sources: { [UNITS[unit].group]: unit } });
const mates = (unit) => GROUPS[UNITS[unit].group].filter((u) => u !== unit);

// The English names units.js puts in its messages, written out here so a
// changed message shows up as a failure.
const NAME = {
  celsius: 'Temperature in °C',
  fahrenheit: 'Temperature in °F',
  litres: 'Volume in litres',
  usGallons: 'Volume in US gallons',
  grams: 'Weight in grams',
  ounces: 'Weight in ounces',
  pounds: 'Weight in pounds',
  bar: 'Pressure in bar',
  psi: 'Pressure in psi',
  sg: 'Specific gravity',
  plato: 'Degrees Plato',
};

/** The range message for `unit`, as the page shows it in `lang`. */
function rangeMessage(unit, lang, min, max) {
  if (lang === 'en') return `${NAME[unit]} must be between ${min} and ${max}.`;
  return fill(TEXT.th.units.errors[`${unit}.out-of-range`], { min, max });
}

/** The "must be a number" message for `unit`, as the page shows it in `lang`. */
function notNumberMessage(unit, lang) {
  if (lang === 'th') return TEXT.th.units.errors[`${unit}.not-number`];
  const err = (() => {
    try {
      convert(unit, 'x');
    } catch (e) {
      return e;
    }
    return null;
  })();
  assert.ok(err instanceof UnitInputError && err.code === 'not-number');
  assert.ok(err.message.startsWith(`${NAME[unit]} must be a number, like `), err.message);
  return err.message;
}

// °F from °C and back, from PROJECT.md: F = C × 9/5 + 32.
const cToF = (c) => (c * 9) / 5 + 32;
// SG from °P, from PROJECT.md (the refractometer formula).
const platoToSg = (p) => 1 + p / (258.6 - (p / 258.2) * 227.1);

// ==========================================================================
// The ticket's figures, through the page's own maths
// ==========================================================================

for (const lang of LANGS) {
  describe(`T37 tester (${lang}): the figures in the ticket`, () => {
    test('18 °C, then the minus button: the box holds -18 and °F fills in -0.4', () => {
      const pressed = flipSign('18').text;
      assert.equal(pressed, '-18');
      const v = view('celsius', pressed, lang);
      assert.deepEqual(v.errors, {});
      assert.equal(v.filled.fahrenheit, cToF(-18).toFixed(1));
      assert.equal(v.filled.fahrenheit, '-0.4');
    });

    test('a second press gives back 18 °C and 64.4 °F', () => {
      const back = flipSign(flipSign('18').text).text;
      assert.equal(back, '18');
      assert.equal(view('celsius', back, lang).filled.fahrenheit, '64.4');
    });

    test('minus on an empty °P box shows no error; then 1 gives -1 °P and SG 0.9961, with no error', () => {
      const first = flipSign('').text;
      assert.equal(first, '-');
      const v1 = view('plato', first, lang);
      assert.deepEqual(v1.errors, {});
      assert.equal(v1.filled.sg, '');
      const v2 = view('plato', `${first}1`, lang);
      assert.deepEqual(v2.errors, {});
      assert.equal(v2.filled.sg, platoToSg(-1).toFixed(4));
      assert.equal(v2.filled.sg, '0.9961');
    });

    test('-1 °C for lagering fills 30.2 °F', () => {
      assert.equal(view('celsius', flipSign('1').text, lang).filled.fahrenheit, cToF(-1).toFixed(1));
      assert.equal(view('celsius', '-1', lang).filled.fahrenheit, '30.2');
    });

    test('the PROJECT.md checks still hold: 5 gal 18.93 L, 68 °F 20.0 °C, 12 psi 0.827 bar, SG 1.050 12.39 °P, 12 °P SG 1.0484', () => {
      assert.equal(view('usGallons', '5', lang).filled.litres, '18.93');
      assert.equal(view('fahrenheit', '68', lang).filled.celsius, '20.0');
      assert.equal(view('psi', '12', lang).filled.bar, '0.827');
      assert.equal(view('sg', '1.050', lang).filled.plato, '12.39');
      assert.equal(view('plato', '12', lang).filled.sg, '1.0484');
    });
  });
}

// ==========================================================================
// Bad input next to a sign is still turned down, in every box
// ==========================================================================

const NOT_NUMBERS = [
  ['--5', 'two minuses'],
  ['-+5', 'a minus then a plus'],
  ['+-5', 'a plus then a minus'],
  ['5-', 'a minus after the figure'],
  [`${U2212}5`, 'the typographic minus (U+2212)'],
  ['- 5', 'a space between the sign and the figure'],
  ['- 5', 'a no-break space between the sign and the figure'],
  ['-.', 'a minus and a point'],
  ['.', 'a point alone'],
  ['-5-', 'a minus on both sides'],
];

for (const lang of LANGS) {
  describe(`T37 tester (${lang}): bad input next to a sign is still turned down in every box`, () => {
    for (const [bad, what] of NOT_NUMBERS) {
      test(`${JSON.stringify(bad)} (${what}) gets the box's "must be a number" message and fills nothing`, () => {
        for (const unit of FIELDS) {
          const v = view(unit, bad, lang);
          assert.equal(v.errors[unit], notNumberMessage(unit, lang), `${bad} in ${unit}`);
          assert.equal(Object.keys(v.errors).length, 1, `${bad} in ${unit}: one message, under its own box`);
          for (const m of mates(unit)) assert.equal(v.filled[m], '', `${bad} in ${unit}: ${m}`);
        }
      });
    }

    test('a sign alone, with any spaces around it (tab, no-break, ideographic), is no error and fills nothing, in every box', () => {
      for (const unit of FIELDS) {
        for (const typed of ['-', '+', ' -', '- ', '　+　', '\t-\t']) {
          const v = view(unit, typed, lang);
          assert.deepEqual(v.errors, {}, `${JSON.stringify(typed)} in ${unit}`);
          for (const m of mates(unit)) assert.equal(v.filled[m], '', `${JSON.stringify(typed)} in ${unit}: ${m}`);
        }
      }
    });

    test('a sign alone gives no screen-reader line, even after figures were read out', () => {
      const before = view('celsius', '18', lang);
      assert.notEqual(unitsAnnouncement(before, null, lang), '');
      assert.equal(unitsAnnouncement(view('celsius', '-', lang), before, lang), '');
      assert.equal(unitsAnnouncement(view('celsius', '-', lang), null, lang), '');
    });

    test('"-0" in any box that takes 0 reads as 0: it fills in what "0" fills in, never "-0"', () => {
      for (const unit of FIELDS.filter((u) => RANGES[u].min <= 0)) {
        const v = view(unit, '-0', lang);
        assert.deepEqual(v.errors, {}, unit);
        for (const m of mates(unit)) {
          assert.equal(v.filled[m], view(unit, '0', lang).filled[m], `${unit}: ${m}`);
          assert.doesNotMatch(v.filled[m], /^-0(\.0*)?$/, `${unit}: ${m}`);
        }
      }
    });

    test('"-0" in the gravity box is out of range, with 0.980 and 1.200 in the message', () => {
      assert.equal(view('sg', '-0', lang).errors.sg, rangeMessage('sg', lang, '0.980', '1.200'));
    });

    test('"-.5" fills 31.1 °F from °C and SG 0.9981 from °P', () => {
      assert.equal(view('celsius', '-.5', lang).filled.fahrenheit, cToF(-0.5).toFixed(1));
      assert.equal(view('celsius', '-.5', lang).filled.fahrenheit, '31.1');
      assert.equal(view('plato', '-.5', lang).filled.sg, platoToSg(-0.5).toFixed(4));
      assert.equal(view('plato', '-.5', lang).filled.sg, '0.9981');
    });

    test('spaces around a signed figure are fine: " -5 " in °C fills 23.0 °F', () => {
      const v = view('celsius', ' -5 ', lang);
      assert.deepEqual(v.errors, {});
      assert.equal(v.filled.fahrenheit, '23.0');
    });

    test('a minus in a box that can\'t go below zero gets that box\'s range message, from 0 to its own top limit', () => {
      for (const unit of ['litres', 'usGallons', 'grams', 'ounces', 'pounds', 'bar', 'psi']) {
        assert.equal(RANGES[unit].min, 0, unit);
        for (const typed of ['-5', '-0.1', '-.5', ' -1 ']) {
          const v = view(unit, typed, lang);
          assert.equal(v.errors[unit], rangeMessage(unit, lang, '0', String(RANGES[unit].max)), `${typed} in ${unit}`);
          for (const m of mates(unit)) assert.equal(v.filled[m], '', `${typed} in ${unit}: ${m}`);
        }
      }
    });

    test('a minus in the gravity box gets "between 0.980 and 1.200"', () => {
      for (const typed of ['-1.050', '-1', '-0.5']) {
        assert.equal(view('sg', typed, lang).errors.sg, rangeMessage('sg', lang, '0.980', '1.200'), typed);
      }
    });

    test('a lone minus in a box that can\'t go below zero waits quietly, then the figure gets the range message', () => {
      for (const unit of FIELDS.filter((u) => !SIGNED_FIELDS.includes(u))) {
        assert.deepEqual(view(unit, '-', lang).errors, {}, unit);
        assert.ok(view(unit, '-5', lang).errors[unit], `${unit}: -5 is turned down`);
      }
    });
  });
}

// ==========================================================================
// The lower limits, reached with the button
// ==========================================================================

for (const lang of LANGS) {
  describe(`T37 tester (${lang}): the button at each signed box's lower limit`, () => {
    const LIMITS = [
      // [unit, typed, one step past, fills, mate, min text, max text]
      ['celsius', '20', '20.1', '-4.0', 'fahrenheit', '-20', '110'],
      ['fahrenheit', '4', '4.1', '-20.0', 'celsius', '-4', '230'],
      ['plato', '5.26', '5.27', '0.9800', 'sg', '-5.26', '43.91'],
    ];
    for (const [unit, typed, past, fills, mate, min, max] of LIMITS) {
      test(`${unit}: ${typed} then minus fills ${mate} ${fills}; ${past} then minus gets the range message`, () => {
        const atLimit = view(unit, flipSign(typed).text, lang);
        assert.deepEqual(atLimit.errors, {});
        assert.equal(atLimit.filled[mate], fills);
        const beyond = view(unit, flipSign(past).text, lang);
        assert.equal(beyond.errors[unit], rangeMessage(unit, lang, min, max));
        assert.equal(beyond.filled[mate], '');
      });
    }

    test('the button shows pressed exactly when its box\'s figure is below zero, for every figure the page fills in', () => {
      const sweeps = {
        celsius: [-20, -17.8, -0.04, 0, 0.04, 37.8, 110],
        fahrenheit: [-4, 0, 31.9, 32, 32.1, 100, 230],
        sg: [0.98, 0.99, 0.9999, 1, 1.0001, 1.05, 1.2],
      };
      for (const [source, figures] of Object.entries(sweeps)) {
        for (const figure of figures) {
          const v = view(source, String(figure), lang);
          for (const m of mates(source).filter((u) => SIGNED_FIELDS.includes(u))) {
            const shown = v.filled[m];
            assert.equal(hasMinus(shown), Number(shown) < 0, `${figure} ${source} fills ${m} "${shown}"`);
          }
        }
      }
    });
  });
}

// ==========================================================================
// The DOM wiring, run against a small stand-in DOM built from each page
// ==========================================================================

class StandIn {
  constructor(doc, tag, attrs) {
    this.ownerDocument = doc;
    this.tagName = tag.toUpperCase();
    this.attrs = new Map(Object.entries(attrs));
    this.id = attrs.id ?? '';
    this.hidden = 'hidden' in attrs;
    this.value = '';
    this.textContent = '';
    this.listeners = new Map();
    this.selectionStart = 0;
    this.selectionEnd = 0;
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
  }
  fire(type) {
    const event = { type, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    for (const fn of this.listeners.get(type) ?? []) fn(event);
    return event;
  }
}

function standInDocument(html) {
  let now = 0;
  let next = 1;
  const timers = new Map();
  const clock = {
    setTimeout(fn, ms = 0) { const id = next++; timers.set(id, { at: now + ms, fn }); return id; },
    clearTimeout(id) { timers.delete(id); },
    tick(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...timers].filter(([, x]) => x.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = end;
    },
  };
  const byId = new Map();
  const doc = {
    readyState: 'complete',
    defaultView: clock,
    activeElement: null,
    documentElement: null,
    getElementById: (id) => byId.get(id) ?? null,
    addEventListener() {},
  };
  for (const [, tag, attrText = ''] of html.matchAll(/<([a-zA-Z][a-zA-Z0-9]*)(\s[^>]*)?>/g)) {
    const attrs = {};
    for (const [, name, value] of attrText.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*"([^"]*)")?/g)) attrs[name] = value ?? '';
    const el = new StandIn(doc, tag, attrs);
    if (!doc.documentElement && el.tagName === 'HTML') doc.documentElement = el;
    if (attrs.id) byId.set(attrs.id, el);
  }
  return doc;
}

let loads = 0;

/** A fresh copy of units-page.js run on a stand-in of the page. */
async function openPage(lang) {
  const doc = standInDocument(PAGE_HTML[lang]);
  globalThis.document = doc;
  try {
    loads += 1;
    await import(`../docs/js/units-page.js?t37tester=${loads}`);
  } finally {
    delete globalThis.document;
  }
  const el = (id) => {
    const found = doc.getElementById(id);
    assert.ok(found, `#${id} is on the page`);
    return found;
  };
  const box = (unit) => el(FIELD_IDS[unit]);
  const sign = (unit) => el(`${FIELD_IDS[unit]}-sign`);
  return {
    doc,
    box,
    sign,
    /** The brewer types: the browser sets the value and puts the caret at the end, then fires input. */
    type(unit, text) {
      const b = box(unit);
      doc.activeElement = b;
      b.value = text;
      b.selectionStart = text.length;
      b.selectionEnd = text.length;
      b.fire('input');
    },
    /** A finger on the minus button: mousedown (cancelled, so the focus stays), then click. */
    tap(unit) {
      const down = sign(unit).fire('mousedown');
      if (!down.defaultPrevented) doc.activeElement = sign(unit);
      sign(unit).fire('click');
    },
    value: (unit) => box(unit).value,
    pressed: (unit) => sign(unit).getAttribute('aria-pressed'),
    error: (unit) => (el(`${FIELD_IDS[unit]}-error`).hidden ? '' : el(`${FIELD_IDS[unit]}-error`).textContent),
    said: () => el('result-announce').textContent,
    wait: (ms) => doc.defaultView.tick(ms),
  };
}

for (const lang of LANGS) {
  const t = TEXT[lang].units;
  const line = (unit, value) => fill(t.announceOne, { figure: fill(t.figures[unit], { value }) });

  describe(`T37 tester (${lang}): aria-pressed follows the box in every path (stand-in DOM)`, () => {
    test('typing a figure with a minus presses the button; typing over it without one un-presses it', async () => {
      const page = await openPage(lang);
      page.type('celsius', '-5');
      assert.equal(page.pressed('celsius'), 'true');
      page.type('celsius', '5');
      assert.equal(page.pressed('celsius'), 'false');
      page.type('celsius', '+5');
      assert.equal(page.pressed('celsius'), 'false', 'a plus is not a minus');
    });

    test('a below-zero figure filled in from the other box presses its button; a figure at or above zero un-presses it', async () => {
      const page = await openPage(lang);
      page.type('fahrenheit', '14');
      assert.equal(page.value('celsius'), '-10.0');
      assert.equal(page.pressed('celsius'), 'true');
      assert.equal(page.pressed('fahrenheit'), 'false');
      page.type('fahrenheit', '32');
      assert.equal(page.value('celsius'), '0.0');
      assert.equal(page.pressed('celsius'), 'false');
      page.type('sg', '0.995');
      assert.match(page.value('plato'), /^-\d/);
      assert.equal(page.pressed('plato'), 'true');
    });

    test('clearing the box typed in empties its card and un-presses both buttons', async () => {
      const page = await openPage(lang);
      page.type('celsius', '-20');
      assert.equal(page.pressed('celsius'), 'true');
      assert.equal(page.pressed('fahrenheit'), 'true');
      page.type('celsius', '');
      assert.equal(page.value('fahrenheit'), '');
      assert.equal(page.pressed('celsius'), 'false');
      assert.equal(page.pressed('fahrenheit'), 'false');
    });

    test('a figure turned down in the other box empties this box and un-presses its button', async () => {
      const page = await openPage(lang);
      page.type('celsius', '-20');
      assert.equal(page.pressed('fahrenheit'), 'true');
      page.type('celsius', 'abc');
      assert.equal(page.value('fahrenheit'), '');
      assert.equal(page.pressed('fahrenheit'), 'false');
    });

    test('the button presses itself and un-presses itself, and only its own', async () => {
      const page = await openPage(lang);
      page.type('plato', '2');
      page.tap('plato');
      assert.deepEqual(SIGNED_FIELDS.map((u) => page.pressed(u)), ['false', 'false', 'true']);
      page.tap('plato');
      assert.deepEqual(SIGNED_FIELDS.map((u) => page.pressed(u)), ['false', 'false', 'false']);
    });
  });

  describe(`T37 tester (${lang}): a press never lets bad input through (stand-in DOM)`, () => {
    test('a press on a box holding a pasted typographic minus (U+2212) still shows the "must be a number" message', async () => {
      const page = await openPage(lang);
      page.type('celsius', `${U2212}5`);
      assert.equal(page.error('celsius'), notNumberMessage('celsius', lang));
      page.tap('celsius');
      assert.equal(page.error('celsius'), notNumberMessage('celsius', lang));
      assert.equal(page.value('fahrenheit'), '');
    });

    test('a press that leaves only a minus shows no error, sets no aria-invalid and says nothing', async () => {
      const page = await openPage(lang);
      page.type('celsius', '30');
      page.wait(ANNOUNCE_DELAY_MS);
      const before = page.said();
      page.type('celsius', '');
      page.tap('celsius');
      assert.equal(page.value('celsius'), '-');
      assert.equal(page.error('celsius'), '');
      assert.equal(page.box('celsius').getAttribute('aria-invalid'), null);
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said(), before, 'the live region is not written again');
    });

    test('a press that takes the figure below its limit shows and reads out the range message', async () => {
      const page = await openPage(lang);
      page.type('celsius', '25');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said(), line('fahrenheit', '77.0'));
      page.tap('celsius');
      const message = rangeMessage('celsius', lang, '-20', '110');
      assert.equal(page.error('celsius'), message);
      assert.equal(page.box('celsius').getAttribute('aria-invalid'), 'true');
      assert.match(page.box('celsius').getAttribute('aria-describedby'), /\bcelsius-error\b/);
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said(), message);
    });
  });

  describe(`T37 tester (${lang}): where the caret ends up after a press (stand-in DOM)`, () => {
    test('with the whole figure selected, a press keeps the figure selected', async () => {
      const page = await openPage(lang);
      page.type('celsius', '18');
      page.box('celsius').selectionStart = 0;
      page.box('celsius').selectionEnd = 2;
      page.tap('celsius');
      assert.equal(page.value('celsius'), '-18');
      assert.deepEqual([page.box('celsius').selectionStart, page.box('celsius').selectionEnd], [1, 3]);
      page.tap('celsius');
      assert.equal(page.value('celsius'), '18');
      assert.deepEqual([page.box('celsius').selectionStart, page.box('celsius').selectionEnd], [0, 2]);
    });

    test('a caret between two digits stays between the same two digits', async () => {
      const page = await openPage(lang);
      page.type('fahrenheit', '-14');
      page.box('fahrenheit').selectionStart = 2;
      page.box('fahrenheit').selectionEnd = 2;
      page.tap('fahrenheit');
      assert.equal(page.value('fahrenheit'), '14');
      assert.deepEqual([page.box('fahrenheit').selectionStart, page.box('fahrenheit').selectionEnd], [1, 1]);
    });
  });
}

// ==========================================================================
// The pages, THAI.md and the stylesheet
// ==========================================================================

const tags = (html) => html.match(/<[a-zA-Z][^>]*>/g) ?? [];
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;
// Each tag with only its name, id and class: the "same elements and ids" shape.
const shape = (html) => tags(html).map((tag) => [tag.match(/^<([a-zA-Z0-9]+)/)[1].toLowerCase(), attr(tag, 'id'), attr(tag, 'class')].join('|'));

describe('T37 tester: the English and Thai converter pages', () => {
  test('units.html and th/units.html have the same elements, ids and classes, in the same order', () => {
    assert.deepEqual(shape(PAGE_HTML.th), shape(PAGE_HTML.en));
  });

  test('the minus buttons carry the same attributes in both languages, apart from their names', () => {
    const buttons = (html) => tags(html).filter((x) => /^<button\b/.test(x)).map((x) => x.replace(/\saria-label="[^"]*"/, ''));
    assert.deepEqual(buttons(PAGE_HTML.th), buttons(PAGE_HTML.en));
    assert.equal(buttons(PAGE_HTML.en).length, 3);
  });

  for (const lang of LANGS) {
    test(`${lang}: no inline styles, style blocks, inline scripts or inline event handlers`, () => {
      const html = PAGE_HTML[lang];
      assert.deepEqual(tags(html).filter((x) => /\sstyle\s*=/i.test(x)), []);
      assert.doesNotMatch(html, /<style\b/i);
      assert.deepEqual(tags(html).filter((x) => /^<script\b/i.test(x) && !/\ssrc="/.test(x)), []);
      assert.deepEqual(tags(html).filter((x) => /\son[a-z]+\s*=/i.test(x)), []);
    });

    test(`${lang}: every id a minus button or box points to (aria-controls, aria-describedby) is on the page`, () => {
      const html = PAGE_HTML[lang];
      const ids = new Set(tags(html).map((x) => attr(x, 'id')).filter(Boolean));
      for (const tag of tags(html).filter((x) => /^<(button|input)\b/.test(x))) {
        for (const name of ['aria-controls', 'aria-describedby']) {
          for (const id of (attr(tag, name) ?? '').split(/\s+/).filter(Boolean)) assert.ok(ids.has(id), `${name}="${id}" in ${tag}`);
        }
      }
    });

    test(`${lang}: each minus button's name starts with the word for the minus it shows, then names its box's label`, () => {
      // WCAG 2.5.3 label in name: the visible label is the symbol "−". A
      // speech user says the word for it, so the name starts with that word.
      const html = PAGE_HTML[lang];
      const word = lang === 'en' ? 'Minus' : 'เครื่องหมายลบ';
      for (const unit of SIGNED_FIELDS) {
        const id = FIELD_IDS[unit];
        const button = tags(html).find((x) => attr(x, 'id') === `${id}-sign`);
        const label = html.match(new RegExp(`<label for="${id}">([^<]+)</label>`))[1];
        const name = attr(button, 'aria-label');
        assert.ok(name.startsWith(word), name);
        assert.ok(name.toLowerCase().includes(label.toLowerCase()), `${name} / ${label}`);
        assert.match(html, new RegExp(`id="${id}-sign"[^>]*>${U2212}</button>`), 'shows the minus sign U+2212');
      }
    });
  }

  test('THAI.md lists each Thai minus-button name next to the English name of the button with the same id', () => {
    const named = (html) => Object.fromEntries(tags(html).filter((x) => /^<button\b/.test(x)).map((x) => [attr(x, 'id'), attr(x, 'aria-label')]));
    const en = named(PAGE_HTML.en);
    const th = named(PAGE_HTML.th);
    assert.deepEqual(Object.keys(th), Object.keys(en));
    for (const id of Object.keys(en)) {
      assert.ok(THAI_MD.includes(`| ${en[id]} | ${th[id]} |`), `${id}: "${en[id]}" next to "${th[id]}"`);
    }
  });
});

// Brand colours from site.css, and WCAG contrast worked out from them.
const token = (name) => {
  const hex = CSS.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1];
  assert.ok(hex, `--${name} in site.css`);
  return hex;
};
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const CSS_NO_COMMENTS = CSS.replace(/\/\*[\s\S]*?\*\//g, '');
// The innermost rules (also those inside @media) whose selector list has one starting with `selector`.
const rulesFor = (selector) => [...CSS_NO_COMMENTS.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter(([, sel]) => sel.split(',').some((s) => s.trim().startsWith(selector)))
  .map(([, sel, body]) => ({ sel: sel.trim(), body }));

describe('T37 tester: the minus button in site.css', () => {
  test('the colours are the brand tokens named in CLAUDE.md', () => {
    assert.equal(token('navy').toUpperCase(), '#022C54');
    assert.equal(token('white').toUpperCase(), '#FDFDFD');
    assert.equal(token('pale').toUpperCase(), '#EEF4F8');
    assert.equal(token('muted').toUpperCase(), '#4F5B6B');
    assert.equal(token('teal-deep').toUpperCase(), '#06727B');
  });

  test('the "−" meets AA (4.5:1) in both states: navy on white, and white on navy', () => {
    assert.ok(contrast(token('navy'), token('white')) >= 4.5);
    assert.ok(contrast(token('white'), token('navy')) >= 4.5);
  });

  test('the border (muted) is at least 3:1 against the button\'s white fill and the pale card around it (WCAG 1.4.11)', () => {
    assert.ok(contrast(token('muted'), token('white')) >= 3, contrast(token('muted'), token('white')).toFixed(2));
    assert.ok(contrast(token('muted'), token('pale')) >= 3, contrast(token('muted'), token('pale')).toFixed(2));
  });

  test('pressed, the navy button is at least 3:1 against the pale card, and the two states are told apart by more than colour hue', () => {
    assert.ok(contrast(token('navy'), token('pale')) >= 3);
    assert.ok(contrast(token('navy'), token('white')) >= 3, 'fill changes from white to navy');
  });

  test('the focus ring (deep teal) is at least 3:1 against the pale card', () => {
    assert.ok(contrast(token('teal-deep'), token('pale')) >= 3, contrast(token('teal-deep'), token('pale')).toFixed(2));
  });

  test('the minus button keeps the site\'s focus ring: none of its rules touch outline', () => {
    const rules = rulesFor('.input-unit__sign');
    assert.ok(rules.length >= 3);
    for (const { sel, body } of rules) assert.doesNotMatch(body, /outline/, sel);
  });

  test('nothing makes the minus button smaller than 44 px: no height, min-height, max-width or font-size on the root', () => {
    for (const { sel, body } of rulesFor('.input-unit__sign')) {
      assert.doesNotMatch(body, /(^|[\s;])(height|min-height|max-height|max-width|min-width)\s*:/, sel);
    }
    assert.doesNotMatch(CSS_NO_COMMENTS, /(^|\n)\s*(html|:root)\s*\{[^}]*(^|[\s;{])font-size\s*:/, 'the root font size stays the browser\'s, so 2.75rem is 44 px');
  });
});
