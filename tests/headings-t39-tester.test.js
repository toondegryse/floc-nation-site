// T39 tester checks: headings break cleanly with large text
// (docs/css/site.css, commit cae6b43).
//
// The builder's tests (headings-t39.test.js) check the five new font-size
// values, the room at 320 and 360 px, and the length of the heading words.
// These tests add:
//   - that the cap reaches every heading: headings in a card are card titles
//     (the narrower cap), no other rule sets a heading's size, and no page or
//     script uses a heading the cap doesn't cover;
//   - the normal text size swept over every width from 280 to 1920 px, and
//     large text (125 % to 200 %) over every phone width from 320 to 639 px,
//     with an evaluator of their own;
//   - the trade-off: headings never drop below two-thirds of the body size
//     at 200 % on a phone, and stay ExtraBold against body weight 500;
//   - Thai line breaking, and browsers without min() or clamp().
//
// The layout was checked in Chromium 158 (Playwright) on 1 Dec 2026, on all
// 16 pages: 150 % and 200 % text on 320 and 360 px (both by the root
// font-size and by the browser's default text size), page zoom at 160 to
// 240 px, and 100 % text at 280 to 1920 px and in print, against a copy of
// docs/ at 6473b17. Fonts were the fallbacks, because Google Fonts can't load
// there: Inter for Latin, Loma for Thai. MEASURED below comes from that run.
// Node's built-in runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const DOCS = new URL('../docs/', import.meta.url);
const CSS = readFileSync(new URL('css/site.css', DOCS), 'utf8');
const PAGES = readdirSync(DOCS, { recursive: true }).map(String).filter((f) => f.endsWith('.html')).sort();
const HTML = Object.fromEntries(PAGES.map((f) => [f, readFileSync(new URL(f, DOCS), 'utf8').replace(/<!--[\s\S]*?-->/g, '')]));
const SCRIPTS = readdirSync(new URL('js/', DOCS)).filter((f) => f.endsWith('.js'))
  .map((f) => [f, readFileSync(new URL(`js/${f}`, DOCS), 'utf8')]);

// The five capped rules and their sizes before T39 (site.css at 6473b17).
const CAPPED = ['h1', 'h2', 'h3', '.hero', '.card__title'];
const BEFORE = {
  h1: ['clamp(1.75rem, 1.25rem + 2.5vw, 2.75rem)'],
  h2: ['clamp(1.375rem, 1.1rem + 1.4vw, 1.875rem)'],
  h3: ['1.125rem'],
  '.hero': ['clamp(1.875rem, 1.3rem + 2.8vw, 3rem)'],
  '.card__title': ['1.125rem'],
};

// Widest unbreakable heading words, measured in Chromium 158 with the
// fallback fonts (width of the word / font size).
const MEASURED = {
  en: { word: 'Refractometer', em: 7.03, font: 'Inter ExtraBold' },
  th: { word: 'ความถ่วงจำเพาะ', em: 7.35, font: 'Loma' },
};
const BUDGET_EM = 8;

// --------------------------------------------------------------------------
// CSS: every innermost rule, with the at-rules around it.
// --------------------------------------------------------------------------
function rules(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  const open = [];
  let buf = '';
  for (const ch of text) {
    if (ch === '{') { open.push({ head: buf.trim(), inner: false }); if (open.length > 1) open.at(-2).inner = true; buf = ''; continue; }
    if (ch === '}') {
      const b = open.pop();
      if (!b.inner && !b.head.startsWith('@')) {
        const decls = buf.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
          const i = d.indexOf(':');
          return [d.slice(0, i).trim(), d.slice(i + 1).trim().replace(/\s+/g, ' ')];
        });
        out.push({ selectors: b.head.split(',').map((s) => s.trim().replace(/\s+/g, ' ')), decls, at: open.map((o) => o.head) });
      }
      buf = '';
      continue;
    }
    if (ch === ';' && !open.length) { buf = ''; continue; }
    buf += ch;
  }
  return out;
}
const RULES = rules(CSS);
const SCREEN = RULES.filter((r) => !r.at.some((a) => /print/.test(a)));
const top = (sel) => RULES.filter((r) => !r.at.length && r.selectors.includes(sel));
const declared = (sel, prop) => top(sel).flatMap((r) => r.decls.filter(([p]) => p === prop).map(([, v]) => v));
const token = (name) => declared(':root', `--${name}`).at(-1);

// A size value as a function of the root font size R and the viewport width
// V, both in px: rem, vw and px terms, + - * /, min(), max() and clamp().
function sizeFn(value) {
  const js = value
    .replace(/(\d*\.?\d+)rem\b/g, '($1*R)')
    .replace(/(\d*\.?\d+)vw\b/g, '($1*V/100)')
    .replace(/(\d*\.?\d+)px\b/g, '($1)')
    .replace(/\bmin\(/g, 'Math.min(')
    .replace(/\bmax\(/g, 'Math.max(');
  assert.match(js, /^[\d\s.()+\-*/,RVMathminaxclp]*$/, `unexpected value: ${value}`);
  return new Function('R', 'V', `const clamp = (a, b, c) => Math.max(a, Math.min(b, c)); return ${js};`);
}
const sizeNow = Object.fromEntries(CAPPED.map((s) => [s, sizeFn(declared(s, 'font-size').at(-1))]));
const sizeBefore = Object.fromEntries(CAPPED.map((s) => [s, sizeFn(BEFORE[s].at(-1))]));

// The column each heading really has on a phone (below 40em): the screen
// less the gutters, and for a card title the card's padding and border too.
const rem = (v) => Number(/^([\d.]+)rem$/.exec(v)[1]);
const GUTTER = rem(token('gutter'));
const CARD_PAD = rem(token('space-4'));
const column = (sel, R, V) => V - 2 * GUTTER * R - (sel === '.card__title' ? 2 * CARD_PAD * R + 2 : 0);

// --------------------------------------------------------------------------
// HTML: headings, and the stretch of a page inside each card.
// --------------------------------------------------------------------------
const headingsOf = (html) => [...html.matchAll(/<(h[1-6])\b([^>]*)>([\s\S]*?)<\/\1>/g)].map((m) => ({
  tag: m[1],
  classes: (/\bclass="([^"]*)"/.exec(m[2])?.[1] ?? '').split(/\s+/).filter(Boolean),
  id: /\bid="([^"]*)"/.exec(m[2])?.[1] ?? '',
  inner: m[3],
  at: m.index,
}));

/** [start, end] of every element whose class list has "card", by counting its own tag. */
function cardSpans(html) {
  const spans = [];
  for (const m of html.matchAll(/<([a-z]+)\b[^>]*\bclass="(?:[^"]*\s)?card(?:\s[^"]*)?"[^>]*>/g)) {
    const tag = m[1];
    const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'g');
    re.lastIndex = m.index + m[0].length;
    let depth = 1;
    let t;
    while (depth && (t = re.exec(html))) depth += t[1] ? -1 : 1;
    assert.ok(t, `unclosed <${tag} class="card">`);
    spans.push([m.index, t.index]);
  }
  return spans;
}

const HEADINGS = PAGES.flatMap((f) => headingsOf(HTML[f]).map((h) => ({ ...h, file: f })));
const HEADING_CLASSES = new Set(HEADINGS.flatMap((h) => h.classes));
const HEADING_IDS = new Set(HEADINGS.map((h) => h.id).filter(Boolean));

/** Could the subject of this selector be a heading? */
function reachesHeading(selector) {
  const subject = selector.split(/\s*[>+~]\s*|\s+/).at(-1).replace(/::?[a-z-]+(\([^)]*\))?/g, '');
  if (/^h[1-6]\b/.test(subject) || subject === '*') return true;
  if (/^[a-z]/.test(subject)) return false; // another element
  const classes = [...subject.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
  const ids = [...subject.matchAll(/#([\w-]+)/g)].map((m) => m[1]);
  if (!classes.length && !ids.length) return subject !== ''; // attribute-only selectors: assume they can
  return classes.every((c) => HEADING_CLASSES.has(c)) && ids.every((i) => HEADING_IDS.has(i));
}

// --------------------------------------------------------------------------

describe('T39 tester: the cap reaches every heading', () => {
  test('every heading inside a card is a .card__title, so it gets the card\'s narrower cap', () => {
    let inCards = 0;
    for (const f of PAGES) {
      const spans = cardSpans(HTML[f]);
      for (const h of headingsOf(HTML[f])) {
        if (!spans.some(([a, b]) => h.at > a && h.at < b)) continue;
        inCards++;
        assert.ok(h.classes.includes('card__title'), `${f}: <${h.tag}${h.id ? ` id="${h.id}"` : ''}> is in a card without class card__title`);
      }
    }
    assert.ok(inCards >= 30, `headings in cards found: ${inCards}`);
  });

  test('pages use only h1, h2 and h3, and no script adds a heading', () => {
    const others = HEADINGS.filter((h) => !['h1', 'h2', 'h3'].includes(h.tag)).map((h) => `${h.file}: ${h.tag}`);
    assert.deepEqual(others, []);
    for (const [f, js] of SCRIPTS) {
      assert.doesNotMatch(js, /createElement\(\s*['"`]h[1-6]['"`]|<h[1-6]\b/, `docs/js/${f} makes a heading`);
    }
  });

  test('no screen rule besides the five capped ones sets a heading\'s font size', () => {
    const offenders = [];
    for (const r of SCREEN) {
      if (!r.decls.some(([p]) => p === 'font-size' || p === 'font')) continue;
      for (const s of r.selectors) {
        if (reachesHeading(s) && !(CAPPED.includes(s) && !r.at.length)) offenders.push(`${r.at.join(' ')} ${s}`.trim());
      }
    }
    assert.deepEqual(offenders, []);
  });

  test('no heading has an inline style that could set its size', () => {
    for (const f of PAGES) {
      for (const m of HTML[f].matchAll(/<h[1-6]\b[^>]*>/g)) assert.doesNotMatch(m[0], /\bstyle=/, `${f}: ${m[0]}`);
    }
  });
});

describe('T39 tester: at the normal text size nothing moves', () => {
  test('at 100 % text no heading changes size at any width from 280 to 1920 px', () => {
    for (let V = 280; V <= 1920; V++) {
      for (const s of CAPPED) {
        assert.equal(sizeNow[s](16, V), sizeBefore[s](16, V), `${s} at ${V} px`);
      }
    }
  });

  test('page zoom below 280 px makes only headings smaller, never larger', () => {
    for (let V = 120; V < 280; V++) {
      for (const s of CAPPED) assert.ok(sizeNow[s](16, V) <= sizeBefore[s](16, V), `${s} at ${V} px`);
    }
  });
});

describe('T39 tester: large text on phones', () => {
  test('with text at 125 % to 200 %, an 8 em word fits each heading\'s column at every width from 320 to 639 px', () => {
    for (const scale of [125, 150, 175, 200]) {
      const R = 16 * scale / 100;
      for (let V = 320; V < 640; V++) {
        for (const s of CAPPED) {
          const size = sizeNow[s](R, V);
          assert.ok(size * BUDGET_EM <= column(s, R, V) + 1e-9, `${s} at ${scale} %, ${V} px: ${size.toFixed(2)} px x 8 > ${column(s, R, V).toFixed(2)} px`);
        }
      }
    }
  });

  test('with page zoom down to 160 px, an 8 em word still fits each heading\'s column', () => {
    for (let V = 160; V < 320; V++) {
      for (const s of CAPPED) assert.ok(sizeNow[s](16, V) * BUDGET_EM <= column(s, 16, V) + 1e-9, `${s} at ${V} px`);
    }
  });

  test('the widest English heading word, "Refractometer", measured at 7.03 em, fits the 8 em budget', () => {
    const words = HEADINGS.filter((h) => !h.file.startsWith('th/'))
      .flatMap((h) => h.inner.replace(/<[^>]+>/g, ' ').split(/[\s-]+/)).map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''));
    assert.ok(words.includes(MEASURED.en.word), 'still on the site');
    assert.ok(MEASURED.en.em < BUDGET_EM, `${MEASURED.en.em} em in ${MEASURED.en.font}`);
  });

  test('the widest Thai heading word, "ความถ่วงจำเพาะ", measured at 7.35 em, fits the 8 em budget', () => {
    assert.ok(HEADINGS.some((h) => h.file === 'th/units.html' && h.inner.includes(MEASURED.th.word)), 'still on the site');
    assert.ok(MEASURED.th.em < BUDGET_EM, `${MEASURED.th.em} em in ${MEASURED.th.font}`);
  });

  test('at 150 % and 200 % on 320 and 360 px, no heading is smaller than two-thirds of the body text', () => {
    // Measured in Chromium at 200 %: card titles 21.75 / 26.75 px and page
    // headings 30 / 35 px, against 32 px body text.
    for (const scale of [150, 200]) {
      const R = 16 * scale / 100;
      for (const V of [320, 360]) {
        for (const s of CAPPED) {
          const size = sizeNow[s](R, V);
          assert.ok(size >= (2 / 3) * R, `${s} at ${scale} %, ${V} px: ${size} px against ${R} px body`);
        }
      }
    }
  });

  test('headings stay ExtraBold (800) and body text 500, so a heading smaller than the body still stands out', () => {
    assert.equal(token('weight-heading'), '800');
    assert.equal(token('weight-body'), '500');
    assert.deepEqual(top('h1').filter((r) => r.selectors.includes('h2') && r.selectors.includes('h3'))
      .flatMap((r) => r.decls.filter(([p]) => p === 'font-weight').map(([, v]) => v)), ['var(--weight-heading)']);
    assert.equal(declared('body', 'font-weight').at(-1), 'var(--weight-body)');
    const lighter = SCREEN.filter((r) => r.decls.some(([p]) => p === 'font-weight') && r.selectors.some(reachesHeading)
      && !(r.selectors.includes('h1') && r.selectors.includes('h3')));
    assert.deepEqual(lighter.map((r) => r.selectors.join(', ')), []);
  });
});

describe('T39 tester: Thai headings break only between words', () => {
  test('no rule anywhere sets word-break or line-break, so Thai keeps the browser\'s word breaking', () => {
    const found = RULES.filter((r) => r.decls.some(([p]) => p === 'word-break' || p === 'line-break')).map((r) => r.selectors.join(', '));
    assert.deepEqual(found, []);
  });

  test('no Thai heading has a soft hyphen, so a hyphen never appears in Thai', () => {
    const thai = HEADINGS.filter((h) => h.file.startsWith('th/'));
    assert.ok(thai.length >= 40, `Thai headings found: ${thai.length}`);
    for (const h of thai) assert.doesNotMatch(h.inner, /­|&shy;|&#x?0*(173|ad);/i, `${h.file}: ${h.inner}`);
  });
});

describe('T39 tester: older browsers', () => {
  // A browser drops a declaration it can't parse, and the one before it wins.
  const winning = (values, unsupported) => values.filter((v) => !unsupported.some((fn) => v.includes(`${fn}(`))).at(-1);

  test('a browser without min() (and so without clamp()) keeps the heading sizes it had before T39', () => {
    for (const s of CAPPED) {
      assert.equal(winning(declared(s, 'font-size'), ['min', 'clamp']), winning(BEFORE[s], ['min', 'clamp']), s);
    }
  });

  test('a browser with min() but not clamp() (Safari 11.1 to 13.0) keeps the sizes it had before T39 at 280 px and wider', () => {
    for (const s of CAPPED) {
      const now = winning(declared(s, 'font-size'), ['clamp']);
      const before = winning(BEFORE[s], ['clamp']);
      if (before === undefined) { assert.equal(now, undefined, s); continue; }
      for (let V = 280; V <= 1920; V += 8) assert.equal(sizeFn(now)(16, V), sizeFn(before)(16, V), `${s} at ${V} px`);
    }
  });
});
