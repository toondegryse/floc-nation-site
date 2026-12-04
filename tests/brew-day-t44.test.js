// Tests for T44: on the printed brew day sheet, long notes run on from
// page 2 instead of jumping whole to the next page, and still no page holds
// only ruled lines (docs/js/brew-day-page.js, and the brew day print rules
// in docs/css/site.css).
//
// T40 kept the notes part whole while any ruled line showed, so no page
// held only ruled lines. But notes with fewer than 8 typed lines can still
// be long (500 to 1000 characters in paragraphs): they jumped whole to the
// next page, leaving the page before up to 62 % empty, and at 175 and
// 200 % split anyway, one page longer than before T40. Now:
//   - brew-day-page.js marks the notes part with the class
//     sheet__part--run-on when the notes may run on: LONG_NOTES (400)
//     characters or more on the printout, or no ruled lines left;
//   - site.css keeps the notes part whole otherwise (break-inside: avoid,
//     as for every part), and lets it break with the class;
//   - the script hides the ruled lines' box once every line is taken, so
//     the inline-block rule needs no :has() either. Browsers without :has()
//     print the notes as Chromium does.
//
// npm test has no browser. The printouts were checked by hand in Chromium
// (Playwright, fallback fonts Inter and Loma) on Fri 4 Dec 2026:
//   - tests/brew-day-t40-tester-print.cjs, the grid (1248 printouts): no
//     page of ruled lines alone (165 before T40, 0 after T40, 0 now), and
//     no printout longer than before T40 (44 after T40, 0 now; 3 shorter).
//     At 100 % the notes start on page 2 every time; long ones run on and
//     page 3 starts with typed lines. The same with the :has() rules
//     dropped from site.css (a browser without :has(): 165 before T40, 171
//     after T40, 0 now), and --no-js (72): no change.
//   - Why 400: kept whole, notes of 425 to 499 characters printed one page
//     longer than before T40 in Thai on Letter at 200 % (5 of 1248 in the
//     T40 builder's --sweep, 300 to 600 characters); with 400, none.
//     Running on every note with typed text brings the T40 bug back for
//     three short lines (32 of 1248); from 400 characters there are lines
//     enough for orphans and widows (0 of 768 for 399 to 430 characters in
//     one, two or seven lines, every setup and scale).
// Node's built-in runner only; no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { IDS, LONG_NOTES, NOTES_PART, RUN_ON, initPage, notesForPrint, notesRunOn, ruledLines } from '../docs/js/brew-day-page.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const LANGS = ['en', 'th'];
const PAGE = { en: read('docs/brew-day.html'), th: read('docs/th/brew-day.html') };
const SCRIPT = read('docs/js/brew-day-page.js');
const CSS = read('docs/css/site.css').replace(/\/\*[\s\S]*?\*\//g, '');

/** Every style rule: { selectors, decls, media }, in order. */
function cssRules(css) {
  const text = css.replace(/@import\s+url\([^)]*\)\s*;/g, '');
  const rules = [];
  const walk = (start, end, media) => {
    let i = start;
    while (i < end) {
      const open = text.indexOf('{', i);
      if (open < 0 || open >= end) break;
      let depth = 1;
      let j = open + 1;
      for (; j < end && depth > 0; j += 1) {
        if (text[j] === '{') depth += 1;
        else if (text[j] === '}') depth -= 1;
      }
      const prelude = text.slice(i, open).trim();
      if (prelude.startsWith('@media')) walk(open + 1, j - 1, prelude.slice(6).trim());
      else if (!prelude.startsWith('@')) {
        const decls = {};
        for (const d of text.slice(open + 1, j - 1).split(';')) {
          const c = d.indexOf(':');
          if (c > 0) decls[d.slice(0, c).trim()] = d.slice(c + 1).trim();
        }
        rules.push({ selectors: prelude.split(',').map((s) => s.trim().replace(/\s+/g, ' ')), decls, media });
      }
      i = j;
    }
  };
  walk(0, text.length, null);
  return rules;
}

const RULES = cssRules(CSS);
const PRINT = RULES.filter((r) => r.media === 'print');
const printDecl = (selector, prop) => PRINT.filter((r) => r.selectors.includes(selector) && r.decls[prop] !== undefined).at(-1)?.decls[prop];
const at = (selector) => PRINT.findIndex((r) => r.selectors.includes(selector));

const RUN_ON_RULE = `${NOTES_PART}.${RUN_ON}`;
const LINES_SHOWN = '.sheet__copy:not([hidden]) ~ .sheet__lines:not([hidden])';

// The fills of the T40 tester's print grid (tests/brew-day-t40-tester-print.cjs)
// that keep ruled lines, rebuilt here: which stay whole and which run on.
const POOL = {
  en: [
    'Mash in at 67 °C, settled at 66 °C after ten minutes.',
    'Added 1 L of hot water to bring the mash back up.',
    'Pre-boil gravity 1.044, two points under the plan.',
    'Boil-off was higher than expected: 4.5 L an hour.',
    'Chilled to 22 °C in twenty minutes with the coil.',
    'Pitched one packet of yeast, no starter this time.',
    'Next time: mill finer and mash a little longer.',
    'Whirlpool hops sat for fifteen minutes at 80 °C.',
  ],
  th: [
    'แมชที่ 67 °C แล้วลดลงเหลือ 66 °C หลังสิบนาที',
    'เติมน้ำร้อน 1 ลิตรเพื่อให้อุณหภูมิแมชกลับขึ้นมา',
    'ค่าความถ่วงก่อนต้ม 1.044 ต่ำกว่าแผนสองจุด',
    'น้ำระเหยระหว่างต้มมากกว่าที่คิด 4.5 ลิตรต่อชั่วโมง',
    'ทำให้เย็นลงถึง 22 °C ภายในยี่สิบนาทีด้วยคอยล์',
    'ใส่ยีสต์หนึ่งซอง ครั้งนี้ไม่ได้ทำสตาร์ทเตอร์',
    'ครั้งหน้า บดมอลต์ให้ละเอียดขึ้นและแมชนานขึ้นอีกนิด',
    'แช่ฮอปส์ในวังน้ำวนสิบห้านาทีที่ 80 °C',
  ],
};
const SHORT = { en: ['Mash 66 °C', 'Boil 60 min', 'OG 1.050', 'Yeast in', 'Lid on'], th: ['แมช 66 °C', 'ต้ม 60 นาที', 'OG 1.050', 'ใส่ยีสต์', 'ปิดฝา'] };
const line = (lang, n) => `${n}. ${POOL[lang][(n - 1) % POOL[lang].length]}`;
const lines = (lang, n, from = 1) => Array.from({ length: n }, (_, i) => line(lang, from + i)).join('\n');
const shortLines = (lang, n, sep) => Array.from({ length: n }, (_, i) => `${i + 1}. ${SHORT[lang][i % 5]}`).join(sep);
const paragraph = (lang, chars, from = 1) => {
  let out = '';
  for (let n = from; out.length < chars; n += 1) out += `${out ? ' ' : ''}${line(lang, n)}`;
  return out.slice(0, chars).replace(/\s+$/, '');
};
const GRID = {
  blank: () => '',
  normal: (l) => lines(l, 3),
  lines7: (l) => lines(l, 7),
  spaced4: (l) => shortLines(l, 4, '\n\n'),
  para1: (l) => paragraph(l, 1000),
  para3: (l) => [paragraph(l, 330, 1), paragraph(l, 330, 11), paragraph(l, 330, 21)].join('\n\n'),
  mixed: (l) => `${lines(l, 2)}\n\n${paragraph(l, 500, 3)}\n${lines(l, 2, 20)}`,
};

/** What the page script decides for notes typed as `typed`. */
const runsOn = (typed) => {
  const printed = notesForPrint(typed);
  return notesRunOn(printed, ruledLines(printed, 8));
};

describe('T44: notesRunOn() says which notes may run on to the next page', () => {
  test('long notes are 400 characters or more, as they go on the printout', () => {
    assert.equal(LONG_NOTES, 400);
    assert.equal(notesRunOn('x'.repeat(399), 7), false);
    assert.equal(notesRunOn('x'.repeat(400), 7), true);
    assert.equal(notesRunOn('x'.repeat(1000), 7), true);
    assert.equal(notesRunOn('ก'.repeat(399), 7), false, 'Thai counts the same way');
    assert.equal(notesRunOn('ก'.repeat(400), 7), true);
  });

  test('blank and short notes, with ruled lines left, stay whole', () => {
    assert.equal(notesRunOn('', 8), false);
    assert.equal(notesRunOn(undefined, 8), false);
    assert.equal(notesRunOn(null, 8), false);
    assert.equal(notesRunOn('Mash pH 5.3.\nBoil-over at 10 min.', 6), false);
    assert.equal(notesRunOn(`${'x'.repeat(199)}\n\n${'x'.repeat(198)}`, 5), false, 'line breaks count: 399 characters in all');
    assert.equal(notesRunOn(`${'x'.repeat(199)}\n\n${'x'.repeat(199)}`, 5), true, '400 with the line breaks');
  });

  test('notes with no ruled lines left run on, however short (T35)', () => {
    assert.equal(notesRunOn(Array(8).fill('x').join('\n'), 0), true);
    assert.equal(notesRunOn(Array(40).fill('x').join('\n'), 0), true);
    assert.equal(runsOn(Array(8).fill('Lid on').join('\n')), true);
  });

  for (const lang of LANGS) {
    test(`${lang}: on the tester's grid, blank and short notes stay whole and the long ones in paragraphs run on`, () => {
      const got = Object.fromEntries(Object.entries(GRID).map(([name, notes]) => [name, runsOn(notes(lang))]));
      assert.deepEqual(got, { blank: false, normal: false, lines7: false, spaced4: false, para1: true, para3: true, mixed: true });
      for (const name of ['para1', 'para3', 'mixed']) assert.ok(ruledLines(notesForPrint(GRID[name](lang)), 8) > 0, `${name} still has ruled lines`);
    });
  }
});

// A stand-in DOM, just enough for the notes in brew-day-page.js.
class FakeElement {
  constructor(id, props = {}) {
    Object.assign(this, { id, hidden: false, value: '', textContent: '', type: 'text', listeners: {} }, props);
  }
  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }
  dispatch(type, event = {}) {
    for (const fn of this.listeners[type] ?? []) fn(event);
  }
}

class FakeClassList {
  constructor(names) {
    this.names = new Set(names);
  }
  contains(name) {
    return this.names.has(name);
  }
  toggle(name, force) {
    const on = force === undefined ? !this.names.has(name) : Boolean(force);
    if (on) this.names.add(name);
    else this.names.delete(name);
    return on;
  }
}

function fakePage({ withPart = true } = {}) {
  const notes = new FakeElement('notes', { type: 'textarea' });
  const notesPrint = new FakeElement('notes-print', { hidden: true });
  const rules = Array.from({ length: 8 }, (_, i) => new FakeElement(`rule-${i}`));
  const part = new FakeElement('', { classList: new FakeClassList(['card', 'card--accent', 'sheet__part', 'sheet__part--notes']) });
  const notesLines = new FakeElement('notes-lines', { children: rules });
  notesLines.closest = (selector) => {
    assert.equal(selector, NOTES_PART);
    return withPart ? part : null;
  };
  const sheet = new FakeElement('sheet');
  sheet.querySelectorAll = () => [notes];
  const win = new FakeElement('window');
  const all = { sheet, notes, 'notes-print': notesPrint, 'notes-lines': notesLines };
  const doc = { readyState: 'interactive', defaultView: win, getElementById: (id) => all[id] ?? null };
  const type = (value) => {
    notes.value = value;
    notes.dispatch('input');
    sheet.dispatch('input');
  };
  return { doc, win, notes, notesPrint, notesLines, rules, part, type };
}

describe('T44: initPage() marks the notes part that may run on', () => {
  test('blank notes on load: the part stays whole and every ruled line shows', () => {
    const p = fakePage();
    initPage(p.doc);
    assert.equal(p.part.classList.contains(RUN_ON), false);
    assert.equal(p.notesLines.hidden, false);
    assert.equal(p.rules.filter((r) => !r.hidden).length, 8);
  });

  test('long notes run on, and stay whole again when cut back', () => {
    const p = fakePage();
    initPage(p.doc);
    p.type(GRID.para1('en'));
    assert.equal(p.part.classList.contains(RUN_ON), true);
    assert.equal(p.notesLines.hidden, false, 'seven ruled lines still print under one paragraph');
    assert.equal(p.rules.filter((r) => !r.hidden).length, 7);
    p.type(GRID.normal('en'));
    assert.equal(p.part.classList.contains(RUN_ON), false);
    p.type('');
    assert.equal(p.part.classList.contains(RUN_ON), false);
    assert.deepEqual(p.part.classList.names, new Set(['card', 'card--accent', 'sheet__part', 'sheet__part--notes']), 'the page\'s own classes are left alone');
  });

  test('with every ruled line taken, the lines\' box is hidden and the notes run on; it comes back when a line is free', () => {
    const p = fakePage();
    initPage(p.doc);
    p.type(lines('en', 8));
    assert.equal(p.notesLines.hidden, true);
    assert.equal(p.part.classList.contains(RUN_ON), true);
    p.type(lines('en', 7));
    assert.equal(p.notesLines.hidden, false);
    assert.equal(p.part.classList.contains(RUN_ON), false, '7 short lines: one ruled line left, whole');
  });

  test('a fresh load clears the notes and the mark with them', () => {
    const p = fakePage();
    p.notes.value = GRID.para3('th');
    initPage(p.doc);
    assert.equal(p.part.classList.contains(RUN_ON), true, 'notes put back by the browser, before the page has loaded');
    p.win.dispatch('pageshow', { persisted: false });
    assert.equal(p.notes.value, '');
    assert.equal(p.part.classList.contains(RUN_ON), false);
    assert.equal(p.notesLines.hidden, false);
  });

  test('a page whose ruled lines sit outside a notes part still copies the notes', () => {
    const p = fakePage({ withPart: false });
    initPage(p.doc);
    p.type(GRID.para1('en'));
    assert.equal(p.notesPrint.textContent, notesForPrint(GRID.para1('en')));
  });

  test('the script finds the part from #notes-lines, and changes only the mark and the hidden attribute', () => {
    assert.match(SCRIPT, /notesLines\.closest\(NOTES_PART\)/);
    assert.match(SCRIPT, /setHidden\(notesLines, keep === 0\)/);
    assert.match(SCRIPT, /classList\.toggle\(RUN_ON, notesRunOn\(text, keep\)\)/);
    assert.equal(IDS.notesLines, 'notes-lines');
  });
});

describe('T44: the print rules', () => {
  test('the notes part stays whole like every part, unless marked to run on', () => {
    assert.equal(printDecl('.sheet__part', 'break-inside'), 'avoid');
    assert.equal(printDecl('.sheet__part', 'page-break-inside'), 'avoid');
    assert.equal(printDecl(NOTES_PART, 'break-inside'), undefined, 'nothing undoes it for every notes part');
    assert.equal(printDecl(RUN_ON_RULE, 'break-inside'), 'auto');
    assert.equal(printDecl(RUN_ON_RULE, 'page-break-inside'), 'auto');
    assert.ok(at(RUN_ON_RULE) > at('.sheet__part'));
    assert.equal(RUN_ON, 'sheet__part--run-on');
    assert.equal(NOTES_PART, '.sheet__part--notes');
  });

  test('the notes that run on keep three lines under the heading and start the next page with three', () => {
    assert.equal(printDecl(NOTES_PART, 'orphans'), '3');
    assert.equal(printDecl(NOTES_PART, 'widows'), '3');
  });

  test('the ruled lines print as one line only while their box shows; hidden, the sheet\'s [hidden] rule wins', () => {
    assert.equal(printDecl(LINES_SHOWN, 'display'), 'inline-block');
    const hiddenRule = RULES.find((r) => r.media === null && r.selectors.includes('.sheet [hidden]'));
    assert.equal(hiddenRule?.decls.display, 'none');
  });

  test('no :has() anywhere in the sheet\'s rules, on screen or on paper', () => {
    assert.deepEqual(RULES.filter((r) => r.selectors.some((s) => s.includes(':has(') && /sheet/.test(s))).map((r) => r.selectors), []);
  });

  test('the run-on mark reaches nothing on screen', () => {
    assert.deepEqual(RULES.filter((r) => r.media !== 'print' && r.selectors.some((s) => s.includes(RUN_ON))).map((r) => r.selectors), []);
    assert.deepEqual(PRINT.filter((r) => r.selectors.some((s) => s.includes(RUN_ON))).map((r) => r.selectors), [[RUN_ON_RULE]]);
  });

  for (const lang of LANGS) {
    test(`${lang}: the ruled lines sit in the notes part, which doesn't start marked, and their box doesn't start hidden`, () => {
      const part = PAGE[lang].match(/<section class="([^"]*)"[^>]*>(?:(?!<\/section>)[\s\S])*id="notes-lines"/);
      assert.ok(part, '#notes-lines is inside a section');
      assert.ok(part[1].split(' ').includes(NOTES_PART.slice(1)), 'the section is the notes part');
      assert.doesNotMatch(PAGE[lang], new RegExp(RUN_ON));
      assert.match(PAGE[lang], /<div class="print-only sheet__lines" id="notes-lines" aria-hidden="true">/);
    });
  }
});
