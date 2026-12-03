// Tests for T38: the unit converter's °C, °F and °P boxes stay usable with
// large text (docs/css/site.css; docs/units.html and docs/th/units.html are
// unchanged).
//
// T37 put a 44 px minus button after those three boxes, in the box's row.
// With the phone's text at 200 % on a 360 px screen the box shrank to about
// 56 px, room for barely one digit. Now the rows with a minus button may
// wrap: the box keeps room for five digits plus its padding and border, and
// what doesn't fit beside it (the minus, then the unit) moves to the next
// line. At the normal text size all three still fit on one line, so nothing
// moves, and no other tool's boxes match the new rules.
//
// npm test has no browser, so these tests check the stylesheet and the pages,
// and work the widths out from the CSS values with generous font bounds. The
// layout itself was measured in Chromium (Playwright, fallback fonts because
// Google Fonts can't load there; see the T38 builder report). Node's built-in
// runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { FIELD_IDS, SIGNED_FIELDS, computeUnitsView } from '../docs/js/units-page.js';
import { GROUPS, RANGES, UNITS } from '../docs/js/units.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const CSS = read('../docs/css/site.css');
const DOCS = new URL('../docs/', import.meta.url);
const HTML_FILES = readdirSync(DOCS, { recursive: true }).map(String).filter((f) => f.endsWith('.html')).sort();
const PAGE = Object.fromEntries(HTML_FILES.map((f) => [f, readFileSync(new URL(f, DOCS), 'utf8')]));
const CONVERTERS = ['th/units.html', 'units.html'];

const ROW = '.input-unit:has(> .input-unit__sign)';
const BOX = '.input-unit:has(> .input-unit__sign) > input';

// --------------------------------------------------------------------------
// A small CSS reader: every innermost rule with its selectors, declarations
// and the at-rules around it. Enough for site.css (no commas inside :has()).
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
/** The one top-level (phone-first, outside any @media) rule for a selector. */
const only = (selector) => {
  const found = RULES.filter((r) => r.selectors.includes(selector) && r.within.length === 0);
  assert.equal(found.length, 1, `one top-level rule for ${selector}`);
  return found[0];
};
const custom = (name) => {
  const root = RULES.find((r) => r.selectors.includes(':root') && r.within.length === 0 && name in r.decls);
  assert.ok(root, `--${name} in :root`);
  return root.decls[name];
};
/** A length in rem or px, or var(--space-N), as rem. */
const rem = (value) => {
  const v = value.trim();
  const ref = v.match(/^var\((--[a-z0-9-]+)\)$/);
  if (ref) return rem(custom(ref[1]));
  if (v.endsWith('rem')) return Number(v.slice(0, -3));
  if (v === '0') return 0;
  assert.fail(`not a rem length: ${v}`);
};

// The parts of the box's flex-basis: calc(<ch>ch + <rem>rem + <px>px).
const basisParts = () => {
  const m = only(BOX).decls['flex-basis'].match(/^calc\((\d+(?:\.\d+)?)ch \+ (\d+(?:\.\d+)?)rem \+ (\d+(?:\.\d+)?)px\)$/);
  assert.ok(m, 'flex-basis is calc(Nch + Nrem + Npx)');
  return { ch: Number(m[1]), rem: Number(m[2]), px: Number(m[3]) };
};

// ==========================================================================
// The two new rules
// ==========================================================================

describe('site.css: the T38 rules', () => {
  test('two rules, outside any @media so they hold at every width: the row with a minus button, and its box', () => {
    // T40: the brew day sheet's print rules use :has() too; only the
    // converter's rows count here.
    const t38 = RULES.filter((r) => r.selectors.some((s) => s.includes(':has(') && s.includes('input-unit')));
    assert.deepEqual(t38.map((r) => r.selectors), [[ROW], [BOX]]);
    for (const r of t38) assert.deepEqual(r.within, [], r.selectors[0]);
  });

  test('the row may wrap, and that is all it changes', () => {
    assert.deepEqual(only(ROW).decls, { 'flex-wrap': 'wrap' });
  });

  test('the box gets a flex-basis, and that is all it changes: it still grows to fill its line and never pushes past the row', () => {
    assert.deepEqual(Object.keys(only(BOX).decls), ['flex-basis']);
    const shared = only('.input-unit input').decls;
    assert.equal(shared.flex, '1 1 auto', 'grows and shrinks as before');
    assert.equal(shared['min-width'], '0', 'can shrink to the row on the narrowest screens');
  });

  test('the basis is five digits of the page\'s own font, plus the box\'s padding and its thickest border', () => {
    const { ch, rem: padding, px } = basisParts();
    assert.equal(ch, 5);
    const box = only('input[type="text"]').decls;
    const [, inline] = box.padding.split(' ');
    assert.equal(padding, 2 * rem(inline), 'left and right padding');
    const normal = Number(box.border.match(/^(\d+)px /)[1]);
    const invalid = Number(only('[aria-invalid="true"]').decls['border-width'].replace('px', ''));
    assert.equal(px, 2 * Math.max(normal, invalid), 'left and right border, the 2 px error border included');
  });

  test('nothing reorders the row, so what you see stays in the Tab order: box, unit, minus', () => {
    for (const r of RULES.filter((x) => x.selectors.some((s) => s.includes('input-unit')))) {
      assert.ok(!('order' in r.decls), r.selectors.join(', '));
      for (const value of Object.values(r.decls)) assert.doesNotMatch(value, /reverse/, r.selectors.join(', '));
    }
  });

  test('no colours, sizes or outlines in the new rules: the minus button stays a 44 px square on the brand colours', () => {
    for (const selector of [ROW, BOX]) {
      for (const prop of Object.keys(only(selector).decls)) assert.match(prop, /^flex-(wrap|basis)$/, selector);
    }
    const sign = only('.input-unit__sign').decls;
    assert.equal(sign.width, '2.75rem');
    assert.equal(sign.flex, 'none');
  });
});

// ==========================================================================
// Who the rules reach
// ==========================================================================

describe('T38: the rules reach the converter\'s °C, °F and °P rows only', () => {
  // A row is <div class="input-unit"> with no <div> inside, so a button in it is a direct child (">").
  const rowsWithMinus = (html) => [...html.matchAll(/<div class="input-unit">([\s\S]*?)<\/div>/g)]
    .filter((m) => /<button [^>]*class="input-unit__sign"/.test(m[1]))
    .map((m) => {
      assert.doesNotMatch(m[1], /<div\b/);
      return m[1].match(/<input [^>]*id="([^"]+)"/)[1];
    });

  test('on the two converter pages: the °C, °F and °P rows, in that order', () => {
    const expected = SIGNED_FIELDS.map((unit) => FIELD_IDS[unit]);
    assert.deepEqual(expected, ['celsius', 'fahrenheit', 'plato']);
    for (const file of CONVERTERS) assert.deepEqual(rowsWithMinus(PAGE[file]), expected, file);
  });

  test('on every other page, including the priming, ABV, keg and refractometer tools and the brew day sheet: none', () => {
    const others = HTML_FILES.filter((f) => !CONVERTERS.includes(f));
    for (const tool of ['calculator', 'abv', 'keg', 'refractometer', 'brew-day']) {
      assert.ok(others.includes(`${tool}.html`) && others.includes(`th/${tool}.html`), tool);
    }
    for (const file of others) assert.deepEqual(rowsWithMinus(PAGE[file]), [], file);
  });

  test('the shared .input-unit rules the other tools use are word for word as T37 left them', () => {
    const selectors = RULES.flatMap((r) => r.selectors).filter((s) => s.includes('input-unit')).sort();
    // T41 added the two .field > .input-unit rules: with large text the
    // priming and keg calculators' "volumes" ran past the card, so every
    // box-and-unit row may now wrap like T38's. T37's rules below are unchanged.
    assert.deepEqual(selectors, [
      ROW,
      BOX,
      '.field > .input-unit',
      '.field > .input-unit > input',
      '.input-unit',
      '.input-unit input',
      '.input-unit__sign',
      '.input-unit__sign:hover',
      '.input-unit__sign[aria-pressed="true"]',
      '.input-unit__sign[aria-pressed="true"]:hover',
      '.input-unit__unit',
    ].sort());
    assert.deepEqual(only('.input-unit').decls, {
      display: 'flex',
      'align-items': 'center',
      gap: 'var(--space-2)',
      width: '100%',
      'max-width': '20rem',
    });
    assert.deepEqual(only('.input-unit input').decls, { flex: '1 1 auto', 'min-width': '0' });
    assert.deepEqual(only('.input-unit__unit').decls, { flex: 'none', color: 'var(--muted)', 'font-weight': 'var(--weight-strong)' });
    // T41: the same wrap and five-digit basis as T38's rows, and nothing else.
    assert.deepEqual(only('.field > .input-unit').decls, { 'flex-wrap': 'wrap' });
    assert.deepEqual(only('.field > .input-unit > input').decls, { 'flex-basis': only(BOX).decls['flex-basis'] });
  });

  test('the converter pages carry no inline styles (the CSP blocks them)', () => {
    for (const file of CONVERTERS) {
      assert.doesNotMatch(PAGE[file], /\sstyle\s*=|<style\b/i, file);
    }
  });
});

// ==========================================================================
// The widths, worked out from the CSS
// ==========================================================================

describe('T38: room for the figure at large text, nothing moves at normal text', () => {
  // A phone row is the screen less the page gutter and the card's padding on
  // both sides (below 40em; the grid is one column there). Root text 16 px
  // at 100 %, 24 px at 150 %, 32 px at 200 %.
  const ROOT = { '100%': 16, '150%': 24, '200%': 32 };
  const gutter = () => rem(custom('--gutter'));
  const cardInline = () => rem(only('.card').decls.padding.split(' ')[1]);
  const rowPx = (screen, text) => {
    const px = ROOT[text];
    return Math.min(screen - 2 * (gutter() + cardInline()) * px, rem(only('.input-unit').decls['max-width']) * px);
  };
  // Generous font bounds, so the sums hold for Manrope, Noto Sans Thai and
  // any fallback: a digit ("0", which is 1ch) at most 0.75em; the unit after
  // the box ("°C", "°F", "°P" in 600 weight) at most 2em.
  const CH_MAX = 0.75;
  const UNIT_MAX = 2;
  const basisPx = (px, chEm = CH_MAX) => {
    const b = basisParts();
    return b.ch * chEm * px + b.rem * px + b.px;
  };

  test('the card padding and gutter used here are the phone ones', () => {
    assert.equal(gutter(), 1.25);
    assert.equal(cardInline(), 1);
  });

  for (const [screen, text] of [[360, '200%'], [320, '150%'], [360, '150%'], [320, '200%'], [360, '100%'], [320, '100%']]) {
    test(`${screen} px, ${text} text: the row (${rowPx(screen, text).toFixed(0)} px) is at least the box's basis, so the box gets five digits of room`, () => {
      // On any line the box is at least its basis, or the whole row when the
      // row is narrower than that (min-width: 0). So it is at least the basis here.
      assert.ok(rowPx(screen, text) >= basisPx(ROOT[text]), `${rowPx(screen, text)} >= ${basisPx(ROOT[text])}`);
    });
  }

  for (const screen of [360, 320]) {
    test(`${screen} px, normal text: box, unit and minus still fit on one line, so the layout is T37's`, () => {
      const px = ROOT['100%'];
      const gap = rem(only('.input-unit').decls.gap) * px;
      const minus = rem(only('.input-unit__sign').decls.width) * px;
      const line = basisPx(px) + gap + UNIT_MAX * px + gap + minus;
      assert.ok(line <= rowPx(screen, '100%'), `${line} <= ${rowPx(screen, '100%')}`);
    });
  }

  test('every figure the page fills into °C, °F and °P is five characters or fewer, like "-17.8", so five digits of room shows it whole', () => {
    // A minus or a point is narrower than a digit, so five characters fit in 5ch.
    for (const unit of SIGNED_FIELDS) {
      const group = UNITS[unit].group;
      for (const mate of GROUPS[group].filter((u) => u !== unit)) {
        const { min, max } = RANGES[mate];
        for (let k = 0; k <= 400; k += 1) {
          const value = String(Math.round((min + ((max - min) * k) / 400) * 1e4) / 1e4);
          const view = computeUnitsView({ [mate]: value }, { lang: 'en', sources: { [group]: mate } });
          const shown = view.filled[unit];
          assert.ok(typeof shown === 'string' && shown.length > 0 && [...shown].length <= 5, `${value} ${mate} fills "${shown}" in ${unit}`);
        }
      }
    }
    assert.equal(computeUnitsView({ fahrenheit: '0' }, { lang: 'en', sources: { temperature: 'fahrenheit' } }).filled.celsius, '-17.8');
  });
});
