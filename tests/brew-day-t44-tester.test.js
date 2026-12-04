// T44 tester (Fri 4 Dec 2026): checks of the run-on mark on the printed
// brew day notes that the builder's tests (brew-day-t44.test.js) leave out.
//
// The printouts were checked by hand in Chromium (Playwright, fallback fonts
// Inter and Loma), on 0ed6ff1 against 5bd6ccd (before T40):
//   - tests/brew-day-t40-tester-print.cjs, the grid (1248 printouts), --sweep
//     and --no-js;
//   - tests/brew-day-t44-tester-print.cjs --edge: notes of 300 to 400
//     characters in one to four paragraphs and in four or seven lines, every
//     setup, both languages, A4 and Letter, 100 to 200 %; --typing: the mark
//     while typing, deleting, undoing, switching setups, Back and reload;
//     --no-has and --styles: a browser without :has() (the CSS rules that
//     use it renamed so Chromium's own parser drops them);
//   - tests/brew-day-t44-tester-screen.cjs: the screen before and after T44.
// The tests below keep what those runs relied on from changing unseen.
// Node's built-in runner only; no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { LONG_NOTES, NOTES_PART, RUN_ON, initPage, notesForPrint, notesRunOn, ruledLines } from '../docs/js/brew-day-page.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const CSS = read('docs/css/site.css').replace(/\/\*[\s\S]*?\*\//g, '');
const PAGES = { en: read('docs/brew-day.html'), th: read('docs/th/brew-day.html') };

/** Every style rule: { selectors, decls, media }, in order. */
function cssRules(css) {
  const rules = [];
  const walk = (start, end, media) => {
    let i = start;
    while (i < end) {
      const open = css.indexOf('{', i);
      if (open < 0 || open >= end) break;
      let depth = 1;
      let j = open + 1;
      for (; j < end && depth > 0; j += 1) {
        if (css[j] === '{') depth += 1;
        else if (css[j] === '}') depth -= 1;
      }
      const prelude = css.slice(i, open).trim();
      if (prelude.startsWith('@media')) walk(open + 1, j - 1, prelude.slice(6).trim());
      else if (!prelude.startsWith('@')) {
        const decls = {};
        for (const d of css.slice(open + 1, j - 1).split(';')) {
          const c = d.indexOf(':');
          if (c > 0) decls[d.slice(0, c).trim()] = d.slice(c + 1).trim();
        }
        rules.push({ selectors: prelude.split(',').map((s) => s.trim().replace(/\s+/g, ' ')), decls, media });
      }
      i = j;
    }
  };
  walk(0, css.length, null);
  return rules;
}
const RULES = cssRules(CSS);

/** What the page decides for notes typed as `typed`. */
const decide = (typed) => {
  const printed = notesForPrint(typed);
  return notesRunOn(printed, ruledLines(printed, 8));
};

/** Exactly n characters of brewing notes, no space at either end. */
const SENTENCE = { en: 'Mash in at 67 °C, settled at 66 °C after ten minutes. ', th: 'แมชที่ 67 °C แล้วลดลงเหลือ 66 °C หลังสิบนาที ' };
const text = (lang, n) => SENTENCE[lang].repeat(Math.ceil(n / SENTENCE[lang].length) + 1).slice(0, n).replace(/\s$/, '.');
/** `parts` pieces joined by `sep`, `total` characters in all (the --edge fills). */
const shape = (lang, total, parts, sep) => {
  const body = total - sep.length * (parts - 1);
  const each = Math.floor(body / parts);
  return Array.from({ length: parts }, (_, i) => text(lang, each + (i === 0 ? body - each * parts : 0))).join(sep);
};

describe('T44 tester: what counts toward the 400 characters', () => {
  test('spaces and blank lines at the end of the notes do not count, as they do not print', () => {
    const typed = `${text('en', 396)}          \n\n\n\n   `;
    assert.ok(typed.length >= LONG_NOTES, 'over 400 as typed');
    assert.equal(notesForPrint(typed).length, 396);
    assert.equal(decide(typed), false);
  });

  test('a run of blank lines between paragraphs counts as one blank line, as it prints', () => {
    const typed = `${text('en', 197)}\n\n\n\n\n${text('en', 200)}`;
    assert.equal(typed.length, 402);
    assert.equal(notesForPrint(typed).length, 399);
    assert.equal(decide(typed), false);
    assert.equal(decide(`${text('en', 198)}\n\n\n\n\n${text('en', 200)}`), true, '400 as printed');
  });

  test('Windows line breaks count once, as they print', () => {
    const typed = `${text('en', 198)}\r\n\r\n${text('en', 199)}`;
    assert.equal(typed.length, 401);
    assert.equal(decide(typed), false);
  });

  test('Thai vowel and tone marks each count, as they do for the box\'s 1000-character limit', () => {
    const word = 'ที่นี่';
    assert.equal(word.length, 6, 'three letters, three marks');
    assert.equal(notesRunOn(word.repeat(66) + 'ก'.repeat(3), 7), false, '399');
    assert.equal(notesRunOn(word.repeat(66) + 'ก'.repeat(4), 7), true, '400');
  });
});

describe('T44 tester: the notes either side of 400, in the shapes the --edge run printed', () => {
  for (const lang of ['en', 'th']) {
    test(`${lang}: 399 characters in one to four paragraphs or in four or seven lines stay whole, with ruled lines left`, () => {
      for (const [parts, sep] of [[1, '\n\n'], [2, '\n\n'], [3, '\n\n'], [4, '\n\n'], [4, '\n'], [7, '\n']]) {
        const notes = shape(lang, 399, parts, sep);
        assert.equal(notesForPrint(notes), notes, 'prints as typed');
        assert.equal(notes.length, 399);
        assert.ok(ruledLines(notes, 8) > 0, `${parts} x ${JSON.stringify(sep)} keeps a ruled line`);
        assert.equal(decide(notes), false, `${parts} x ${JSON.stringify(sep)}`);
      }
    });

    test(`${lang}: 400 characters in one to three paragraphs or seven lines run on`, () => {
      for (const [parts, sep] of [[1, '\n\n'], [2, '\n\n'], [3, '\n\n'], [7, '\n']]) {
        const notes = shape(lang, 400, parts, sep);
        assert.equal(notes.length, 400);
        assert.equal(decide(notes), true, `${parts} x ${JSON.stringify(sep)}`);
      }
    });
  }
});

// A stand-in DOM, just enough for the notes in brew-day-page.js.
function fakePage() {
  const el = (id, props = {}) => {
    const listeners = {};
    return Object.assign({ id, hidden: false, value: '', textContent: '', type: 'text', addEventListener: (t, fn) => (listeners[t] ??= []).push(fn), fire: (t, e = {}) => (listeners[t] ?? []).forEach((fn) => fn(e)) }, props);
  };
  const names = new Set(['card', 'card--accent', 'sheet__part', 'sheet__part--notes']);
  const part = el('', { classList: { contains: (n) => names.has(n), toggle: (n, on) => (on ? names.add(n) : names.delete(n), on) } });
  const rules = Array.from({ length: 8 }, (_, i) => el(`rule-${i}`));
  const notes = el('notes', { type: 'textarea' });
  const notesPrint = el('notes-print', { hidden: true });
  const notesLines = el('notes-lines', { children: rules, closest: (sel) => (sel === NOTES_PART ? part : null) });
  const sheet = el('sheet', { querySelectorAll: () => [notes] });
  const win = el('window');
  const byId = { sheet, notes, 'notes-print': notesPrint, 'notes-lines': notesLines };
  const doc = { readyState: 'interactive', defaultView: win, getElementById: (id) => byId[id] ?? null };
  const type = (value) => {
    notes.value = value;
    notes.fire('input');
    sheet.fire('input');
  };
  const marked = () => part.classList.contains(RUN_ON);
  return { doc, win, notes, notesPrint, notesLines, rules, names, type, marked };
}

describe('T44 tester: the mark follows the notes as they are typed', () => {
  test('deleting long notes one character at a time, the mark is on exactly while 400 or more characters print', () => {
    const p = fakePage();
    initPage(p.doc);
    let typed = text('en', 450);
    const seen = [];
    while (typed.length > 380) {
      p.type(typed);
      assert.equal(p.marked(), notesForPrint(typed).length >= LONG_NOTES, `${typed.length} characters`);
      seen.push(p.marked());
      typed = typed.slice(0, -1);
    }
    assert.ok(seen.includes(true) && seen.includes(false), 'went through 400');
  });

  test('typing back over 400 puts the mark back on', () => {
    const p = fakePage();
    initPage(p.doc);
    p.type(text('th', 399));
    assert.equal(p.marked(), false);
    p.type(`${text('th', 399)}ก`);
    assert.equal(p.marked(), true);
  });

  test('spaces typed after 396 characters leave the mark off', () => {
    const p = fakePage();
    initPage(p.doc);
    p.type(`${text('en', 396)}          \n\n\n   `);
    assert.equal(p.marked(), false);
    assert.equal(p.rules.filter((r) => !r.hidden).length, 7, 'and the blank lines at the end take no ruled line');
  });

  test('Back from the page cache keeps the notes and their mark together', () => {
    const p = fakePage();
    initPage(p.doc);
    p.type(text('en', 450));
    p.win.fire('pageshow', { persisted: true });
    assert.equal(p.notes.value.length, 450);
    assert.equal(p.marked(), true);
  });

  test('the mark is the only class the script changes on the notes part', () => {
    const p = fakePage();
    initPage(p.doc);
    for (const notes of [text('en', 450), Array(8).fill('Lid on').join('\n'), 'Short.', '']) {
      p.type(notes);
      const others = [...p.names].filter((n) => n !== RUN_ON);
      assert.deepEqual(others, ['card', 'card--accent', 'sheet__part', 'sheet__part--notes'], JSON.stringify(notes.slice(0, 20)));
    }
  });
});

describe('T44 tester: the print rules a hidden ruled-lines box and a browser without :has() rely on', () => {
  test('no rule shows the ruled lines\' box while it is hidden: any rule that gives .sheet__lines a display other than none needs it not hidden', () => {
    const showing = RULES.filter((r) => r.decls.display && r.decls.display !== 'none' && r.selectors.some((s) => /\.sheet__lines(?![\w-])/.test(s.split(' ').at(-1))));
    assert.ok(showing.length > 0);
    for (const r of showing) {
      for (const s of r.selectors.filter((x) => /\.sheet__lines(?![\w-])/.test(x.split(' ').at(-1)))) {
        assert.match(s.split(' ').at(-1), /:not\(\[hidden\]\)/, s);
      }
    }
    // .print-only shows it on paper only while it isn't hidden, and the
    // sheet's [hidden] rule hides it otherwise.
    assert.ok(RULES.some((r) => r.media === 'print' && r.selectors.includes('.print-only:not([hidden])')));
    assert.ok(RULES.some((r) => r.media === null && r.selectors.includes('.sheet [hidden]') && r.decls.display === 'none'));
  });

  test('every :has() rule left in site.css styles something the brew day pages do not have, so a browser without :has() prints the sheet the same', () => {
    const withHas = RULES.filter((r) => r.selectors.some((s) => s.includes(':has(')));
    for (const r of withHas) {
      for (const s of r.selectors) {
        const subject = s.match(/^\.([\w-]+)/)?.[1];
        assert.ok(subject, `${s} starts with a class`);
        for (const [lang, html] of Object.entries(PAGES)) assert.doesNotMatch(html, new RegExp(`class="[^"]*\\b${subject}\\b`), `${lang}: ${s}`);
      }
    }
  });

  test('the run-on rule needs no newer selector than the classes the script sets: a compound of two classes, print only', () => {
    const r = RULES.filter((x) => x.selectors.some((s) => s.includes(RUN_ON)));
    assert.deepEqual(r.map((x) => [x.media, x.selectors]), [['print', [`${NOTES_PART}.${RUN_ON}`]]]);
  });
});
