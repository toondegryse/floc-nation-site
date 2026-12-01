// Tests for T39: headings break cleanly with large text (docs/css/site.css
// only; no page changed).
//
// With the phone's text at 200 %, a long heading word was wider than its
// column on a 320 or 360 px screen, and the body's overflow-wrap cut it
// wherever it ran out ("Temperatur / e" on the unit converter, "Refracto /
// meter", "calculato / r"). Now every heading's size is held to the size at
// which an 8 em word still fits its column, so words stay whole. At the
// normal text size every heading is well under that size from 320 px up, so
// nothing moves.
//
// hyphens: auto was tried first and isn't used: Chrome never hyphenates a
// word that starts with a capital (Temperature, Refractometer), and it split
// words that would have fitted on the next line ("Keg carb- / onation").
//
// npm test has no browser, so these tests check the stylesheet and the pages
// and work the sizes out from the CSS values. The layout itself was measured
// in Chromium (Playwright) on all 16 pages, with fallback fonts because
// Google Fonts can't load there: Inter for Latin, Loma for Thai. See the T39
// builder report. Node's built-in runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const CSS = read('../docs/css/site.css');
const DOCS = new URL('../docs/', import.meta.url);
const PAGES = readdirSync(DOCS, { recursive: true }).map(String).filter((f) => f.endsWith('.html')).sort();
const HTML = Object.fromEntries(PAGES.map((f) => [f, readFileSync(new URL(f, DOCS), 'utf8')]));

// --------------------------------------------------------------------------
// A small CSS reader: every innermost rule with its selectors, its
// declarations in order (a property may appear twice, as a fallback) and
// the at-rules around it.
// --------------------------------------------------------------------------
function parseRules(css) {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  const stack = [];
  let buf = '';
  for (const ch of plain) {
    if (ch === '{') {
      if (stack.length) stack.at(-1).nested = true;
      stack.push({ prelude: buf.trim(), nested: false });
      buf = '';
    } else if (ch === '}') {
      const block = stack.pop();
      if (!block.nested && !block.prelude.startsWith('@')) {
        const decls = [];
        for (const part of buf.split(';')) {
          const at = part.indexOf(':');
          if (at > 0) decls.push([part.slice(0, at).trim(), part.slice(at + 1).trim().replace(/\s+/g, ' ')]);
        }
        rules.push({
          selectors: block.prelude.split(',').map((s) => s.trim().replace(/\s+/g, ' ')),
          decls,
          within: stack.map((s) => s.prelude),
        });
      }
      buf = '';
    } else if (ch === ';' && stack.length === 0) {
      buf = ''; // a top-level statement such as @import
    } else {
      buf += ch;
    }
  }
  return rules;
}

const RULES = parseRules(CSS);
const topLevel = (selector) => RULES.filter((r) => r.selectors.includes(selector) && r.within.length === 0);
/** Every value of a property set by top-level (screen, phone-first) rules for a selector, in order. */
const values = (selector, prop) => topLevel(selector).flatMap((r) => r.decls.filter(([p]) => p === prop).map(([, v]) => v));
/** The value that wins: the last one. */
const last = (selector, prop) => values(selector, prop).at(-1);
const rootToken = (name) => last(':root', `--${name}`);

// --------------------------------------------------------------------------
// A small evaluator for the size values used here: rem, vw and px terms,
// + and -, a division by a number, clamp() and min().
// --------------------------------------------------------------------------
function px(expr, { rem, vw }) {
  const s = expr.trim();
  const fn = s.match(/^(clamp|min)\((.*)\)$/);
  if (fn) {
    const args = splitTop(fn[2]).map((a) => px(a, { rem, vw }));
    if (fn[1] === 'min') return Math.min(...args);
    const [lo, mid, hi] = args;
    return Math.max(lo, Math.min(mid, hi));
  }
  const div = s.match(/^\((.*)\)\s*\/\s*([\d.]+)$/);
  if (div) return px(div[1], { rem, vw }) / Number(div[2]);
  let total = 0;
  for (const m of s.matchAll(/([+-]?)\s*([\d.]+)(rem|vw|px)/g)) {
    const n = Number(m[2]) * { rem, vw: vw / 100, px: 1 }[m[3]];
    total += m[1] === '-' ? -n : n;
  }
  return total;
}

/** Split a function's arguments at top-level commas. */
function splitTop(s) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out;
}

const rem = (v) => Number(String(v).match(/^([\d.]+)rem$/)[1]);

// The heading sizes before T39, and the room each kind of heading has.
const PAGE_ROOM = '100vw - 2.5rem';
const CARD_ROOM = '100vw - 4.5rem - 2px';
const HEADINGS = {
  h1: { old: 'clamp(1.75rem, 1.25rem + 2.5vw, 2.75rem)', room: PAGE_ROOM },
  h2: { old: 'clamp(1.375rem, 1.1rem + 1.4vw, 1.875rem)', room: PAGE_ROOM },
  h3: { old: '1.125rem', room: PAGE_ROOM },
  '.hero': { old: 'clamp(1.875rem, 1.3rem + 2.8vw, 3rem)', room: PAGE_ROOM },
  '.card__title': { old: '1.125rem', room: CARD_ROOM },
};
const WORD_EM = 8;

// "Refractometer", the longest heading word on the site, measured in
// Chromium in the fallback font (Inter ExtraBold, letter-spacing -0.01em).
const REFRACTOMETER_EM = 7.03;
const MANROPE_MARGIN = 1.12; // Manrope is wider: allow 12 % on top

describe('T39: every heading is held to an 8 em word across its column', () => {
  for (const [selector, { old, room }] of Object.entries(HEADINGS)) {
    test(`${selector}: font-size is min(the old size, (${room}) / ${WORD_EM})`, () => {
      assert.equal(last(selector, 'font-size'), `min(${old}, (${room}) / ${WORD_EM})`);
    });
  }

  test('h3 and .card__title keep the plain 1.125rem first, for browsers without min()', () => {
    for (const selector of ['h3', '.card__title']) {
      assert.deepEqual(values(selector, 'font-size'), ['1.125rem', `min(1.125rem, (${HEADINGS[selector].room}) / ${WORD_EM})`], selector);
    }
  });

  test('the page room is the screen less the two phone gutters', () => {
    assert.equal(rem(rootToken('gutter')) * 2, 2.5, '--gutter is 1.25rem on phones');
  });

  test('the card room also takes off the card\'s padding and its 1px border, both sides', () => {
    assert.equal(last('.card', 'padding'), 'var(--space-5) var(--space-4)', 'inline padding is --space-4');
    assert.equal(rem(rootToken('space-4')), 1);
    assert.match(last('.card', 'border'), /^1px solid /);
    assert.equal(rem(rootToken('gutter')) * 2 + rem(rootToken('space-4')) * 2, 4.5, '4.5rem, then 2px of border');
  });

  test('"Refractometer" fits in 8 em with 12 % to spare for Manrope', () => {
    assert.ok(REFRACTOMETER_EM * MANROPE_MARGIN <= WORD_EM, `${REFRACTOMETER_EM} em x ${MANROPE_MARGIN}`);
  });
});

describe('T39: at the normal text size nothing changes', () => {
  for (const width of [320, 360, 768, 1280]) {
    test(`${width} px: every heading keeps its old size`, () => {
      for (const [selector, { old }] of Object.entries(HEADINGS)) {
        const at = { rem: 16, vw: width };
        const before = px(old, at);
        const now = px(last(selector, 'font-size'), at);
        assert.equal(now, before, `${selector}: ${now} px, was ${before} px`);
      }
    });
  }

  // The closest is the home page's headline at 320 px: 30 px, cap 35 px.
  test('the cap is at least 15 % above every heading size from 320 px up', () => {
    for (const width of [320, 360, 768, 1280]) {
      for (const [selector, { old, room }] of Object.entries(HEADINGS)) {
        const at = { rem: 16, vw: width };
        const cap = px(`(${room}) / ${WORD_EM}`, at);
        assert.ok(cap >= px(old, at) * 1.15, `${selector} at ${width} px: cap ${cap.toFixed(1)} px, size ${px(old, at).toFixed(1)} px`);
      }
    }
  });
});

describe('T39: with the text at 150 % and 200 %, an 8 em word fits the column', () => {
  // The column on a phone, from the layout: the container's gutters, and
  // for a card its padding and border (see the tests above).
  const column = (room, { rem: r, vw }) => px(room, { rem: r, vw });

  for (const scale of [150, 200]) {
    for (const width of [320, 360]) {
      test(`${scale} % at ${width} px`, () => {
        const at = { rem: 16 * scale / 100, vw: width };
        for (const [selector, { room }] of Object.entries(HEADINGS)) {
          const size = px(last(selector, 'font-size'), at);
          const col = column(room, at);
          assert.ok(size * WORD_EM <= col + 1e-9, `${selector}: ${size} px x ${WORD_EM} > ${col} px`);
          assert.ok(size * REFRACTOMETER_EM * MANROPE_MARGIN <= col, `${selector}: "Refractometer" in Manrope would not fit`);
        }
      });
    }
  }

  test('the sizes measured in Chromium at 200 %', () => {
    const at320 = { rem: 32, vw: 320 };
    const at360 = { rem: 32, vw: 360 };
    assert.equal(px(last('h1', 'font-size'), at320), 30);
    assert.equal(px(last('h1', 'font-size'), at360), 35);
    assert.equal(px(last('.card__title', 'font-size'), at320), 21.75);
    assert.equal(px(last('.card__title', 'font-size'), at360), 26.75);
  });
});

describe('T39: the heading words stay within the 8 em budget', () => {
  // A word longer than "Refractometer" needs the budget measured again.
  const headingTexts = (html) => [...html.matchAll(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/g)]
    .map((m) => m[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim());

  test('no English heading word is longer than "Refractometer" (13 letters)', () => {
    const words = PAGES.filter((f) => !f.startsWith('th/'))
      .flatMap((f) => headingTexts(HTML[f]).flatMap((t) => t.split(/\s+|(?<=-)/)).map((w) => [f, w.replace(/[^\p{L}\p{N}]/gu, '')]));
    assert.ok(words.length > 40, 'headings found');
    const long = words.filter(([, w]) => w.length > 13);
    assert.deepEqual(long, []);
    assert.ok(words.some(([, w]) => w === 'Refractometer'), 'the longest word is still on the site');
  });

  test('no Thai heading word (as the browser finds words) has more than 13 spacing letters', () => {
    // "ความถ่วงจำเพาะ" (specific gravity) is one word to the browser's Thai
    // dictionary, 13 letters that take space (tone marks don't). It fits on
    // one line at 200 % on 320 and 360 px in the fallback Thai font.
    const seg = new Intl.Segmenter('th', { granularity: 'word' });
    const words = PAGES.filter((f) => f.startsWith('th/'))
      .flatMap((f) => headingTexts(HTML[f]).flatMap((t) => [...seg.segment(t)].filter((s) => s.isWordLike).map((s) => [f, s.segment])));
    assert.ok(words.length > 40, 'headings found');
    const spacing = (w) => [...w].filter((c) => !/\p{M}/u.test(c)).length;
    const long = words.filter(([, w]) => spacing(w) > 13);
    assert.deepEqual(long, []);
  });
});

describe('T39: nothing else changed', () => {
  test('the body still wraps any word too long for the screen, as a last resort', () => {
    assert.equal(last('body', 'overflow-wrap'), 'break-word');
  });

  test('no hyphenation anywhere: Thai keeps breaking between words, English words stay whole', () => {
    assert.doesNotMatch(CSS.replace(/\/\*[\s\S]*?\*\//g, ''), /(^|[\s;{])(-webkit-)?hyphens\s*:/);
  });

  test('no heading rule changes how words break', () => {
    for (const selector of Object.keys(HEADINGS)) {
      for (const prop of ['word-break', 'overflow-wrap', 'word-wrap', 'white-space']) {
        assert.deepEqual(values(selector, prop), [], `${selector} ${prop}`);
      }
    }
  });

  test('the printed brew day sheet keeps its 1rem part headings', () => {
    const print = RULES.filter((r) => r.within.includes('@media print') && r.selectors.includes('.sheet .card__title'));
    assert.equal(print.length, 1);
    assert.deepEqual(print[0].decls.filter(([p]) => p === 'font-size'), [['font-size', '1rem']]);
  });

  test('every page still sets its language (Thai line breaking needs lang="th")', () => {
    for (const f of PAGES) {
      assert.match(HTML[f], new RegExp(`<html lang="${f.startsWith('th/') ? 'th' : 'en'}">`), f);
    }
  });
});
