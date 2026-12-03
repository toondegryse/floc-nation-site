// T38 tester checks: the unit converter's °C, °F and °P boxes stay usable
// with large text (docs/css/site.css, commit 6473b17).
//
// The builder's tests (units-t38.test.js) check the two new rules and work
// the widths out with generous font bounds. These tests add:
//   - the page structure the wrapped layout relies on (row order, error
//     message outside the row, English and Thai alike);
//   - the CSS a wrapped minus relies on (44 px square, gap wider than the
//     focus rings, older browsers falling back to T37's layout);
//   - a small model of the row's flex layout that reproduces, to half a
//     pixel, the widths measured in Chromium 158 on 1 Dec 2026 (Playwright,
//     fallback font Inter because Google Fonts can't load there). With it the
//     done-when sizes, page zoom and "normal text unchanged" are checked on
//     every npm test run.
// If a CSS change makes the model test fail, measure the converter again in
// a browser and update MEASURED below. Node's built-in runner only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const CSS = read('../docs/css/site.css');
const PAGES = { en: read('../docs/units.html'), th: read('../docs/th/units.html') };
const SIGNED = [
  { id: 'celsius', unit: '°C' },
  { id: 'fahrenheit', unit: '°F' },
  { id: 'plato', unit: '°P' },
];

// --------------------------------------------------------------------------
// CSS reading: innermost rules with selectors, declarations and the at-rules
// around them. Enough for site.css.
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
        const decls = {};
        for (const part of buf.split(';')) {
          const at = part.indexOf(':');
          if (at > 0) decls[part.slice(0, at).trim()] = part.slice(at + 1).trim().replace(/\s+/g, ' ');
        }
        rules.push({ selectors: block.prelude.split(',').map((s) => s.trim().replace(/\s+/g, ' ')), decls, within: stack.map((s) => s.prelude) });
      }
      buf = '';
    } else if (ch === ';' && stack.length === 0) {
      buf = '';
    } else {
      buf += ch;
    }
  }
  return rules;
}
const RULES = parseRules(CSS);
const TOP = RULES.filter((r) => r.within.length === 0);
const decl = (selector, prop) => {
  const found = TOP.filter((r) => r.selectors.includes(selector) && prop in r.decls);
  assert.equal(found.length, 1, `one top-level rule sets ${prop} for ${selector}`);
  return found[0].decls[prop];
};
const custom = (name) => decl(':root', name);
/** rem, px or var(--x) to px at a given root size. */
const px = (value, root) => {
  const v = value.trim();
  const ref = v.match(/^var\((--[a-z0-9-]+)\)$/);
  if (ref) return px(custom(ref[1]), root);
  if (v.endsWith('rem')) return Number(v.slice(0, -3)) * root;
  if (v.endsWith('px')) return Number(v.slice(0, -2));
  if (v === '0') return 0;
  throw new Error(`not a length: ${v}`);
};

// --------------------------------------------------------------------------
// The row's layout, as Chromium lays it out (flex, row, wrap since T38).
// --------------------------------------------------------------------------

// Fallback font metrics measured in Chromium 158 (Inter, the font Chromium
// used for Manrope there), as a share of the font size.
const FONT = {
  zero: 20.65625 / 32, // "0", which is 1ch: 0.6455 em
  figure: 2.2319, // "-17.8" in weight 500
  unit: { celsius: 1.1797, fahrenheit: 1.0459, plato: 1.1035 }, // "°C", "°F", "°P" in weight 600
};

const css = {
  gutter: (root) => px(custom('--gutter'), root),
  cardInline: (root) => px(decl('.card', 'padding').split(' ')[1], root),
  cardBorder: () => Number(decl('.card', 'border').match(/^(\d+)px /)[1]),
  rowGap: (root) => px(decl('.input-unit', 'gap'), root),
  rowMax: (root) => px(decl('.input-unit', 'max-width'), root),
  boxPadInline: (root) => px(decl('input[type="text"]', 'padding').split(' ')[1], root),
  boxBorder: (invalid) => (invalid ? px(decl('[aria-invalid="true"]', 'border-width')) : Number(decl('input[type="text"]', 'border').match(/^(\d+)px /)[1])),
  minus: (root) => px(decl('.input-unit__sign', 'width'), root),
  basis: (root) => {
    const m = decl('.input-unit:has(> .input-unit__sign) > input', 'flex-basis').match(/^calc\(([\d.]+)ch \+ ([\d.]+)rem \+ ([\d.]+)px\)$/);
    assert.ok(m, 'flex-basis is calc(Nch + Nrem + Npx)');
    return Number(m[1]) * FONT.zero * root + Number(m[2]) * root + Number(m[3]);
  },
};

/** The width of a °C, °F or °P row on a phone (one card per line, below 40em). */
function rowWidth(viewport, root) {
  return Math.min(viewport - 2 * (css.gutter(root) + css.cardInline(root)) - 2 * css.cardBorder(), css.rowMax(root));
}

/**
 * Lay out one row: box, unit, minus. t38: true for the stylesheet as it is
 * (wrap + flex-basis), false for T37's (no wrap, the box shrinks).
 * Returns the lines (names), the box width and the text room in the box.
 */
function layRow(id, viewport, root, { t38 = true, invalid = false } = {}) {
  const W = rowWidth(viewport, root);
  const gap = css.rowGap(root);
  const items = [
    { name: 'box', size: t38 ? Math.min(css.basis(root), css.rowMax(root)) : W },
    { name: 'unit', size: FONT.unit[id] * root },
    { name: 'minus', size: css.minus(root) },
  ];
  const lines = [];
  if (t38) {
    let line = [];
    let used = 0;
    for (const it of items) {
      const add = line.length ? gap + it.size : it.size;
      if (line.length && used + add > W + 0.01) {
        lines.push(line);
        line = [];
        used = 0;
      }
      used += line.length ? gap + it.size : it.size;
      line.push(it);
    }
    lines.push(line);
  } else {
    lines.push(items);
  }
  // The box grows (or shrinks, min-width 0) to fill what its line leaves.
  const boxLine = lines.find((l) => l.some((it) => it.name === 'box'));
  const others = boxLine.filter((it) => it.name !== 'box');
  const box = Math.min(css.rowMax(root), Math.max(0, W - others.reduce((a, it) => a + it.size, 0) - gap * others.length));
  const room = box - 2 * css.boxPadInline(root) - 2 * css.boxBorder(invalid);
  const widest = Math.max(...lines.map((l) => l.reduce((a, it) => a + (it.name === 'box' ? box : it.size), 0) + gap * (l.length - 1)));
  return { W, lines: lines.map((l) => l.map((it) => it.name)), box, room, widest };
}

const shape = (lines) => {
  const s = JSON.stringify(lines);
  if (s === '[["box","unit","minus"]]') return 'one row';
  if (s === '[["box","unit"],["minus"]]') return 'minus below';
  if (s === '[["box"],["unit","minus"]]') return 'unit and minus below';
  return s;
};

// Box widths Chromium 158 drew on docs/units.html and docs/th/units.html
// (the same in both), 1 Dec 2026, fallback font Inter. Text size set with the
// browser's default font size (CDP Page.setFontSizes), so the page's own CSS
// is untouched; setting the root font-size inline gave the same widths.
// "zoom" rows: Safari's page zoom and Chrome's Android page zoom make the
// page narrower instead (360 px at 200 % = a 180 px page at 16 px text).
const MEASURED = [
  { viewport: 360, root: 16, shape: 'one row', box: { celsius: 207.13, fahrenheit: 209.27, plato: 208.34 } },
  { viewport: 360, root: 24, shape: 'one row', box: { celsius: 131.69, fahrenheit: 134.89, plato: 133.52 } },
  { viewport: 360, root: 32, shape: 'minus below', box: { celsius: 160.25, fahrenheit: 164.53, plato: 162.7 } },
  { viewport: 320, root: 16, shape: 'one row', box: { celsius: 167.13, fahrenheit: 169.27, plato: 168.34 } },
  { viewport: 320, root: 24, shape: 'minus below', box: { celsius: 169.69, fahrenheit: 172.89, plato: 171.52 } },
  { viewport: 320, root: 32, shape: 'unit and minus below', box: { celsius: 174, fahrenheit: 174, plato: 174 } },
  { viewport: 240, root: 16, zoom: true, shape: 'one row', box: { celsius: 87.13, fahrenheit: 89.27, plato: 88.34 } },
  { viewport: 180, root: 16, zoom: true, shape: { celsius: 'unit and minus below', fahrenheit: 'minus below', plato: 'minus below' }, box: { celsius: 106, fahrenheit: 81.27, plato: 80.34 } },
  { viewport: 213, root: 16, zoom: true, shape: 'minus below', box: { celsius: 112.13, fahrenheit: 114.27, plato: 113.34 } },
  { viewport: 160, root: 16, zoom: true, shape: 'unit and minus below', box: { celsius: 86, fahrenheit: 86, plato: 86 } },
];

// ==========================================================================
// Page structure the wrapped layout relies on
// ==========================================================================

/** The .field block of a box: label, row, error, in source order. */
function fieldOf(html, id) {
  const m = html.match(new RegExp(`<div class="field">\\s*<label for="${id}">[^<]+</label>\\s*<div class="input-unit">([\\s\\S]*?)</div>\\s*(<p class="field-error" id="${id}-error" hidden></p>)\\s*</div>`));
  assert.ok(m, `field block for #${id}`);
  return { row: m[1], error: m[2] };
}

describe('T38 tester: page structure a wrapped row relies on', () => {
  test('each °C, °F and °P row holds its box, its unit and its minus, in that order, so the minus wraps first and Tab goes box then minus', () => {
    for (const [lang, html] of Object.entries(PAGES)) {
      for (const { id, unit } of SIGNED) {
        const { row } = fieldOf(html, id);
        const parts = [...row.matchAll(/<(input|span|button)\b([^>]*)>/g)].map((m) => [m[1], m[2]]);
        assert.deepEqual(parts.map(([tag]) => tag), ['input', 'span', 'button'], `${lang} ${id}`);
        assert.match(parts[0][1], new RegExp(`id="${id}"`), `${lang} ${id} box`);
        assert.match(row, new RegExp(`<span class="input-unit__unit" aria-hidden="true">${unit}</span>`), `${lang} ${id} unit`);
        assert.match(parts[2][1], new RegExp(`class="input-unit__sign" id="${id}-sign"`), `${lang} ${id} minus`);
        assert.doesNotMatch(row, /tabindex|\border\b/, `${lang} ${id}: nothing changes the Tab order`);
      }
    }
  });

  test('each error message is after its row, not inside it, so it stays under the box when the row wraps', () => {
    for (const [lang, html] of Object.entries(PAGES)) {
      for (const { id } of SIGNED) {
        const { row, error } = fieldOf(html, id);
        assert.doesNotMatch(row, /field-error/, `${lang} ${id}`);
        assert.equal(error, `<p class="field-error" id="${id}-error" hidden></p>`, `${lang} ${id}`);
      }
    }
  });

  test('the English and Thai converter pages have the same three rows: same elements, ids and classes', () => {
    const skeleton = (html, id) => fieldOf(html, id).row.replace(/aria-label="[^"]*"/g, 'aria-label=""').replace(/\s+/g, ' ').trim();
    for (const { id } of SIGNED) assert.equal(skeleton(PAGES.th, id), skeleton(PAGES.en, id), id);
  });
});

// ==========================================================================
// CSS a wrapped minus relies on
// ==========================================================================

describe('T38 tester: CSS a wrapped minus relies on', () => {
  test('a minus on its own line stays a 44 px square: fixed width, the 44 px minimum height of every button, never stretched or shrunk', () => {
    assert.equal(px(decl('.input-unit__sign', 'width'), 16), 44);
    assert.equal(decl('.input-unit__sign', 'flex'), 'none');
    assert.equal(px(decl('button', 'min-height'), 16), 44);
    assert.equal(decl('.input-unit', 'align-items'), 'center', 'no stretching across a line');
    // Rules whose subject is the minus button itself (not rules that only test for it, like :has()).
    const onMinus = (s) => /\.input-unit__sign(\[[^\]]*\]|:[a-z-]+)*$/.test(s);
    assert.ok(RULES.some((x) => x.selectors.some(onMinus)));
    for (const r of RULES.filter((x) => x.selectors.some(onMinus))) {
      for (const prop of ['height', 'max-height', 'max-width', 'min-width', 'flex-basis', 'flex-shrink']) {
        assert.ok(!(prop in r.decls), `${r.selectors.join(', ')} sets ${prop}`);
      }
    }
  });

  test('the gap between a wrapped minus and the box above it is wider than either focus ring, so a ring never covers the other control', () => {
    const gap = decl('.input-unit', 'gap');
    assert.equal(gap.split(' ').length, 1, 'one value: the same gap between lines as between items');
    const gapPx = px(gap, 16); // the smallest it gets: 16 px text
    const ring = (selector) => px(decl(selector, 'outline').split(' ')[0]) + px(decl(selector, 'outline-offset'));
    const boxRing = ring('input[type="text"]:focus-visible');
    const minusRing = px(decl(':focus-visible', 'outline').split(' ')[0]) + px(decl(':focus-visible', 'outline-offset'));
    assert.ok(gapPx > boxRing && gapPx > minusRing, `gap ${gapPx} px, box ring ${boxRing} px, minus ring ${minusRing} px`);
  });

  test('browsers without :has() (before Safari 15.4, Chrome 105, Firefox 121) drop only the two T38 rules; the only wrap they keep is T41\'s, with T38\'s values', () => {
    // A selector a browser can't read drops its whole rule, and only that rule.
    // T40: the brew day sheet's print rules use :has() too; only the
    // converter's rows (.input-unit) count here (brew-day-t40.test.js
    // checks the sheet's).
    const withHas = RULES.filter((r) => r.selectors.some((s) => s.includes(':has(') && s.includes('input-unit')));
    assert.equal(withHas.length, 2);
    for (const r of withHas) {
      assert.equal(r.selectors.length, 1, 'no other selector shares the rule');
      assert.ok(Object.keys(r.decls).every((p) => p === 'flex-wrap' || p === 'flex-basis'), r.selectors[0]);
    }
    // Without them nothing makes a row wrap or gives its box a basis: T37's layout.
    // T41 added two rules without :has() that let every box-and-unit row wrap
    // (large text on the priming and keg calculators). Browsers without :has()
    // get those on the converter's rows too: the same wrap and basis as T38's.
    const T41 = { '.field > .input-unit': { 'flex-wrap': 'wrap' }, '.field > .input-unit > input': { 'flex-basis': decl('.input-unit:has(> .input-unit__sign) > input', 'flex-basis') } };
    for (const [sel, decls] of Object.entries(T41)) assert.deepEqual(RULES.filter((x) => x.selectors.includes(sel)).map((x) => x.decls), [decls], sel);
    for (const r of RULES.filter((x) => !withHas.includes(x) && !x.selectors.every((s) => s in T41) && x.selectors.some((s) => s.includes('input-unit')))) {
      for (const prop of ['flex-wrap', 'flex-flow', 'flex-basis']) assert.ok(!(prop in r.decls), `${r.selectors.join(', ')} sets ${prop}`);
    }
    assert.equal(decl('.input-unit input', 'flex'), '1 1 auto');
  });
});

// ==========================================================================
// The row's layout at large text, from the model
// ==========================================================================

describe('T38 tester: the °C, °F and °P rows at large text (layout model)', () => {
  test('the model reproduces the box widths and line breaks Chromium measured, to half a pixel', () => {
    for (const m of MEASURED) {
      for (const { id } of SIGNED) {
        const got = layRow(id, m.viewport, m.root);
        const where = `${m.viewport} px page, ${m.root} px text, ${id}`;
        assert.ok(Math.abs(got.box - m.box[id]) <= 0.5, `${where}: model ${got.box.toFixed(2)}, Chromium ${m.box[id]}`);
        assert.equal(shape(got.lines), typeof m.shape === 'string' ? m.shape : m.shape[id], where);
      }
    }
  });

  for (const [viewport, percent] of [[360, 200], [320, 150], [320, 200], [360, 150]]) {
    test(`at ${percent} % text on a ${viewport} px screen, "-17.8" fits whole in the °C, °F and °P boxes, error border included`, () => {
      const root = (16 * percent) / 100;
      for (const { id } of SIGNED) {
        for (const invalid of [false, true]) {
          const { room, box } = layRow(id, viewport, root, { invalid });
          const need = FONT.figure * root;
          assert.ok(room >= need, `${id}${invalid ? ' (error border)' : ''}: box ${box.toFixed(1)} px, room ${room.toFixed(1)} px, "-17.8" needs ${need.toFixed(1)} px`);
        }
      }
    });
  }

  test('before T38 the boxes had no room for "-17.8" at 200 % text on 360 and 320 px (the bug the ticket fixes)', () => {
    // At 150 % on 320 px T37 left the °C box 53.7 px for a 53.6 px figure in
    // Inter, about a pixel or less in all three: not checked here.
    for (const [viewport, percent] of [[360, 200], [320, 200]]) {
      const root = (16 * percent) / 100;
      for (const { id } of SIGNED) {
        const { room } = layRow(id, viewport, root, { t38: false });
        assert.ok(room < FONT.figure * root, `${viewport} px ${percent} %: ${id} room ${room.toFixed(1)} px`);
      }
    }
  });

  test('no line of a °C, °F or °P row is wider than the card, on phones from 320 to 412 px at 100, 150 and 200 % text', () => {
    for (const viewport of [320, 360, 375, 390, 412]) {
      for (const percent of [100, 125, 150, 175, 200]) {
        const root = (16 * percent) / 100;
        for (const { id } of SIGNED) {
          const { widest, W, room } = layRow(id, viewport, root);
          assert.ok(widest <= W + 0.01, `${viewport} px ${percent} % ${id}: widest line ${widest.toFixed(1)} px, row ${W.toFixed(1)} px`);
          assert.ok(room >= FONT.figure * root, `${viewport} px ${percent} % ${id}: room ${room.toFixed(1)} px`);
        }
      }
    }
  });

  test('at normal text size the box, unit and minus stay on one line with the same box width as before T38, at every row width a page gives', () => {
    // The row is never wider than 20rem, and a 320 px phone gives the narrowest row.
    const narrowest = rowWidth(320, 16);
    for (let viewport = 320; viewport <= 1280; viewport += 1) {
      const W = rowWidth(viewport, 16);
      if (W < narrowest) continue;
      for (const { id } of SIGNED) {
        const now = layRow(id, viewport, 16);
        const before = layRow(id, viewport, 16, { t38: false });
        assert.equal(shape(now.lines), 'one row', `${viewport} px ${id}`);
        assert.ok(Math.abs(now.box - before.box) < 1e-9, `${viewport} px ${id}: ${now.box} vs ${before.box}`);
      }
    }
  });

  test('with page zoom instead of larger text (Safari, Chrome on Android), "-17.8" still fits at 150 and 200 % on 320 and 360 px screens', () => {
    for (const [viewport, percent] of [[360, 150], [360, 200], [320, 150], [320, 200]]) {
      const page = Math.round((viewport * 100) / percent);
      for (const { id } of SIGNED) {
        const { room, widest, W } = layRow(id, page, 16, { invalid: true });
        assert.ok(room >= FONT.figure * 16, `${viewport} px at ${percent} % (a ${page} px page) ${id}: room ${room.toFixed(1)} px`);
        assert.ok(widest <= W + 0.01, `${page} px page ${id}: a line is wider than the row`);
      }
    }
  });
});
