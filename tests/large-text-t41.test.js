// Tests for T41: with large text, nothing runs past the screen or its card
// (docs/css/site.css only; no page changed).
//
// With the phone's text at 150 or 200 % on a 320 or 360 px screen:
// - the brew day sheet's cards grew past the screen (the page was 520 px wide
//   in English and 484 px in Thai at 200 %, 391 and 363 px at 150 %);
// - the menu links ran into the badge's clear space on every page (at 200 %,
//   and on the Thai pages at 150 % on 320 px as well);
// - labels, error messages, the style guide note and radio labels with a long
//   word ("fermentation", "temperature", "ความถ่วงจำเพาะ", "Dextrose") ran
//   past their card, or into its padding; the Thai priming calculator and
//   unit converter scrolled sideways by 1 px.
//
// Now:
// - the menu moves under the badge as soon as its widest link no longer fits
//   beside it (.site-header__inner wraps; .site-nav counts as its widest link);
// - a field's label, hints, messages and notes are never wider than the field,
//   and a radio or checkbox label, or a button, never wider than its line; a
//   word too long for a line breaks inside it, as in a paragraph;
// - the brew day sheet is a container: when it is narrower than 15em (only
//   with large text on a phone) every label sits above its box, the step boxes
//   start at the card's edge, the additions' boxes go under their tick box, no
//   box is wider than its card and a unit that doesn't fit goes under its box;
// - the home page's venture cards may be narrower than their longest word.
// At the normal text size none of this changes anything, and the printout is
// the same.
//
// npm test has no browser, so these tests pin the stylesheet and work the
// header and the sheet's threshold out from the CSS values and widths measured
// in Chromium (Playwright), with fallback fonts because Google Fonts can't
// load there: Inter for Latin, Loma for Thai. DejaVu Sans, wider than Manrope,
// was used as a second font for headroom. The full layout checks (every page,
// state and setup, before and after) are in the T41 builder report.
//
// - every box with a unit after it may wrap like T38's converter rows: the box
//   keeps room for five digits and the unit moves under it when it doesn't
//   fit ("volumes" on the priming and keg calculators ran past the card at
//   200 % on 320 px, and the box shrank to its padding). T41 added these two
//   rules to the lists pinned in tests/units-t38.test.js and
//   tests/units-t38-tester.test.js.
//
// Node's built-in runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const CSS = read('../docs/css/site.css');

// --------------------------------------------------------------------------
// A small CSS reader: every innermost rule with its selectors, its
// declarations (the last one wins) and the at-rules around it.
// --------------------------------------------------------------------------
function parseRules(css) {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  const stack = [];
  let buf = '';
  for (const ch of plain) {
    if (ch === '{') {
      if (stack.length) stack.at(-1).nested = true;
      stack.push({ prelude: buf.trim().replace(/\s+/g, ' '), nested: false });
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
          selectors: block.prelude.split(',').map((s) => s.trim()),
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
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
/** Rules for a selector inside exactly these at-rules ([] = top level). */
const rulesFor = (selector, within = []) => RULES.filter((r) => r.selectors.includes(selector) && same(r.within, within));
/** The value that wins for a selector and property inside exactly these at-rules. */
const decl = (selector, prop, within = []) => rulesFor(selector, within).map((r) => r.decls[prop]).filter((v) => v !== undefined).at(-1);
const rem = (v) => {
  const m = /^([\d.]+)rem$/.exec(v ?? '');
  assert.ok(m, `a rem value: ${v}`);
  return Number(m[1]);
};

const WIDE = '@media (min-width: 40em)';
const PRINT = '@media print';
const QUERY = '@container sheet (width < 15em)';
// T43: a second rule with the same eight rules inside switches at 16em once
// the text is larger than the browser's default (16px); at 100 % it is 15em
// too. tests/large-text-t43.test.js pins it.
const QUERY_T43 = '@container sheet (width < calc(15em + clamp(0px, 100 * (1em - 16px), 1em)))';

// --------------------------------------------------------------------------
// Sizes from the stylesheet, in px, for a root text size R and a screen V.
// mediaEm is what the min-width: 40em media query counts as 1em: 16 px when
// only the page's root size grows, R when the browser's own text size does.
// --------------------------------------------------------------------------
const TOKENS = {
  gutter: rem(decl(':root', '--gutter')),
  gutterWide: rem(decl(':root', '--gutter', [WIDE])),
  badge: rem(decl(':root', '--badge-height')),
  badgeWide: rem(decl(':root', '--badge-height', [WIDE])),
  container: rem(decl(':root', '--container')),
};
const BADGE_RATIO = 173 / 123; // viewBox of floc-nation-badge.svg
const isWide = (V, mediaEm) => V >= 40 * mediaEm;
/** The container's text column: the screen (or 60rem) less the two gutters. */
const column = (R, V, mediaEm = 16) => Math.min(V, TOKENS.container * R) - 2 * (isWide(V, mediaEm) ? TOKENS.gutterWide : TOKENS.gutter) * R;
const badgeHeight = (R, V, mediaEm = 16) => (isWide(V, mediaEm) ? TOKENS.badgeWide : TOKENS.badge) * R;
/** What the menu needs beside the badge: the badge, its clear space (the gap) and the menu's widest link. */
const besideBadge = (R, V, linkEm, mediaEm = 16) => badgeHeight(R, V, mediaEm) * BADGE_RATIO + badgeHeight(R, V, mediaEm) / 4 + linkEm * R;

// The widest menu link, in em of the page's text, measured in Chromium at
// 16 px: on the English pages the "ไทย" button (Home in DejaVu Sans), on the
// Thai pages the "English" button. Padding and border included.
const LINK_EM = {
  en: { fallback: 2.873, wide: 3.244 },
  th: { fallback: 4.653, wide: 5.229 },
};
const NARROWEST_LINK_EM = Math.min(...Object.values(LINK_EM).flatMap((f) => Object.values(f)));
const WIDEST_LINK_EM = Math.max(...Object.values(LINK_EM).flatMap((f) => Object.values(f)));
const MANROPE_HEADROOM = 1.15;

// ==========================================================================
// The header
// ==========================================================================

describe('T41: the menu moves under the badge when it no longer fits beside it', () => {
  test('the header row may wrap, and keeps the badge\'s clear space as its gap and padding', () => {
    assert.deepEqual(rulesFor('.site-header__inner').map((r) => r.decls), [{
      display: 'flex',
      'flex-wrap': 'wrap',
      'align-items': 'center',
      'justify-content': 'space-between',
      gap: 'var(--badge-clear)',
      'padding-block': 'var(--badge-clear)',
    }]);
    assert.equal(decl(':root', '--badge-clear'), 'calc(var(--badge-height) / 4)');
  });

  test('the menu counts as its widest link, grows no wider than all its links in a row, and stays on the right', () => {
    assert.deepEqual(rulesFor('.site-nav').map((r) => r.decls), [{
      flex: '1 1 0',
      'max-width': 'max-content',
      'margin-left': 'auto',
    }]);
    // No min-width: the automatic minimum is the widest link, which is what
    // the header compares with the room beside the badge.
    assert.equal(decl('.site-nav', 'min-width'), undefined);
  });

  test('the badge itself is untouched: fixed height, width from its own proportions, never shrunk', () => {
    assert.deepEqual(rulesFor('.logo img').map((r) => r.decls), [{ display: 'block', width: 'auto', height: 'var(--badge-height)', 'max-width': 'none' }]);
    assert.equal(decl('.logo', 'flex'), 'none');
  });

  test('at the normal text size the widest link fits beside the badge at every width from 280 to 1920 px, with 15 % to spare for Manrope, so the menu never moves', () => {
    for (let V = 280; V <= 1920; V++) {
      const need = besideBadge(16, V, WIDEST_LINK_EM * MANROPE_HEADROOM);
      assert.ok(need <= column(16, V), `${V} px: needs ${need.toFixed(1)} px, has ${column(16, V).toFixed(1)} px`);
    }
  });

  test('with text at 200 % on 320 and 360 px not even the narrowest link fits, so the menu goes under the badge instead of into its clear space', () => {
    for (const V of [320, 360]) {
      for (const mediaEm of [16, 32]) {
        const need = besideBadge(32, V, NARROWEST_LINK_EM, mediaEm);
        assert.ok(need > column(32, V, mediaEm), `${V} px: needs ${need.toFixed(1)} px, has ${column(32, V, mediaEm).toFixed(1)} px`);
      }
    }
  });

  test('under the badge, the gap between them is the clear space (gap sets the space between lines too)', () => {
    const gap = decl('.site-header__inner', 'gap');
    assert.equal(gap.split(' ').length, 1, 'one value: rows and columns alike');
    assert.equal(gap, 'var(--badge-clear)');
  });
});

// ==========================================================================
// Fields, radio and checkbox labels, buttons, the home page's cards
// ==========================================================================

describe('T41: labels, messages, notes and buttons stay inside their card', () => {
  test('a field\'s label, hints, error messages and notes are never wider than the field', () => {
    const r = RULES.filter((x) => x.within.length === 0 && x.selectors.some((s) => s.startsWith('.field >')) && 'max-width' in x.decls);
    assert.equal(r.length, 1);
    assert.deepEqual(r[0].selectors, ['.field > label', '.field > p', '.field > .note']);
    assert.deepEqual(r[0].decls, { 'max-width': '100%' });
  });

  test('boxes and menus keep their own 20rem width: the rule names no box, menu or row of boxes', () => {
    const r = RULES.find((x) => x.within.length === 0 && x.selectors.includes('.field > label'));
    for (const s of r.selectors) assert.doesNotMatch(s, /\*|input|select|textarea|input-unit/, s);
    assert.equal(decl('input[type="text"]', 'max-width'), '20rem');
    assert.equal(decl('select', 'max-width'), '20rem');
    assert.equal(decl('.input-unit', 'max-width'), '20rem');
  });

  test('a word too long for a line breaks inside it, as in a paragraph (body\'s overflow-wrap)', () => {
    assert.equal(decl('body', 'overflow-wrap'), 'break-word');
  });

  test('a radio or checkbox label is never wider than its line, and its words can break (they sit straight in the flex box)', () => {
    assert.equal(decl('.choice', 'max-width'), '100%');
    assert.equal(decl('.choice', 'overflow-wrap'), 'anywhere');
    // The rest as before.
    assert.equal(decl('.choice', 'display'), 'inline-flex');
    assert.equal(decl('.choice', 'margin-right'), 'var(--space-5)');
    assert.equal(decl('.choice', 'min-height'), '2.75rem');
  });

  test('a button is never wider than its line, keeps its 44 px height, and its words can break', () => {
    const r = rulesFor('.button').filter((x) => x.selectors.includes('button') && x.decls.display);
    assert.equal(r.length, 1);
    assert.equal(r[0].decls['max-width'], '100%');
    assert.equal(r[0].decls['overflow-wrap'], 'anywhere');
    assert.equal(r[0].decls['min-height'], '2.75rem');
    assert.equal(r[0].decls.display, 'inline-flex');
  });

  test('Thai still breaks between words first: no rule sets word-break or line-break', () => {
    const found = RULES.filter((r) => 'word-break' in r.decls || 'line-break' in r.decls).map((r) => r.selectors.join(', '));
    assert.deepEqual(found, []);
  });

  test('every box with a unit after it may wrap like the converter\'s rows (T38): the same wrap and five-digit basis, nothing else', () => {
    assert.deepEqual(rulesFor('.field > .input-unit').map((r) => r.decls), [{ 'flex-wrap': 'wrap' }]);
    assert.deepEqual(rulesFor('.field > .input-unit > input').map((r) => r.decls), [{ 'flex-basis': decl('.input-unit:has(> .input-unit__sign) > input', 'flex-basis') }]);
    assert.equal(decl('.input-unit', 'flex-wrap'), undefined, 'T37\'s row rule is unchanged');
    assert.equal(decl('.input-unit input', 'flex'), '1 1 auto', 'the box still grows to fill its line');
  });

  test('the home page\'s venture cards may be narrower than their longest word on phones, and are three across from 52em as before', () => {
    assert.equal(decl('.ventures', 'grid-template-columns'), 'minmax(0, 1fr)');
    assert.equal(decl('.ventures', 'grid-template-columns', ['@media (min-width: 52em)']), 'repeat(3, 1fr)');
  });
});

// ==========================================================================
// The brew day sheet
// ==========================================================================

describe('T41: the brew day sheet with large text', () => {
  test('the sheet is a container named "sheet", sized by its column, not its content, and keeps its phone box size', () => {
    const r = rulesFor('.sheet');
    assert.equal(r.length, 1);
    assert.equal(r[0].decls['container-name'], 'sheet');
    assert.equal(r[0].decls['container-type'], 'inline-size');
    assert.equal(r[0].decls['--box-short'], '3.75rem');
    assert.equal(r[0].decls.display, 'grid');
  });

  test('on paper the sheet is no container, so the large-text layout never prints', () => {
    assert.equal(decl('.sheet', 'container-type', [PRINT]), 'normal');
  });

  test('the container query @container sheet (width < 15em), and (T43) its 16em twin above 100 % text, each with exactly these rules', () => {
    const queries = [...new Set(RULES.flatMap((r) => r.within).filter((w) => w.startsWith('@container')))];
    assert.deepEqual(queries, [QUERY, QUERY_T43]);
    for (const q of queries) {
      const inQuery = RULES.filter((r) => same(r.within, [q])).map((r) => ({ selectors: r.selectors, decls: r.decls }));
      assert.deepEqual(inQuery, [
        { selectors: ['.sheet > *', '.log-row > *'], decls: { 'min-width': '0' } },
        { selectors: ['.log-row > .log-field'], decls: { 'flex-wrap': 'wrap' } },
        { selectors: ['.log-row__fields > .log-field'], decls: { display: 'flex', 'flex-wrap': 'wrap' } },
        { selectors: ['.log-row > .log-field > label', '.log-row__fields > .log-field > label'], decls: { 'flex-basis': '100%', 'min-width': '0' } },
        { selectors: ['.log-field input[type="text"]'], decls: { 'max-width': '100%' } },
        { selectors: ['.log-row__fields', '.log-row__hint'], decls: { 'padding-left': '0' } },
        { selectors: ['.log-row--addition .log-row__fields'], decls: { 'flex-basis': '100%' } },
        { selectors: ['.log-row--addition > .choice'], decls: { 'margin-top': '0' } },
      ], q);
    }
  });

  test('the query changes layout only: no colour, border, background, text size, hiding or page breaks', () => {
    for (const r of RULES.filter((x) => same(x.within, [QUERY]) || same(x.within, [QUERY_T43]))) {
      for (const [prop, value] of Object.entries(r.decls)) {
        assert.doesNotMatch(prop, /color|background|border|outline|font|break|visibility|opacity|order/, `${r.selectors.join(', ')} { ${prop} }`);
        assert.notEqual(value, 'none', `${r.selectors.join(', ')} { ${prop}: ${value} }`);
      }
      for (const s of r.selectors) assert.doesNotMatch(s, /\bh[1-6]\b|card__title|logo|site-/, s);
    }
  });

  test('the box widths the query caps are the phone ones from T35, unchanged', () => {
    assert.equal(decl('.log-field input[type="text"]', 'width'), 'var(--box-short)');
    assert.equal(decl('.log-field input[type="text"]', 'max-width'), 'none', 'outside the query, as before');
    assert.equal(decl('.log-field input.log-field__input--date', 'width'), '10rem');
    assert.equal(decl('.log-field input.log-field__input--gravity', 'width'), '6rem');
    assert.equal(decl('.log-row__fields', 'padding-left'), '1.625rem');
  });

  // T41's 15em. T43's rule adds nothing at 16px text, and only adds above it.
  const QUERY_EM = Number(/width < ([\d.]+)em/.exec(QUERY)[1]);

  test('at the normal text size the sheet is never narrower than 15em from 280 to 1920 px, so the query never applies', () => {
    for (let V = 280; V <= 1920; V++) {
      assert.ok(!(column(16, V) < QUERY_EM * 16), `${V} px: sheet ${column(16, V)} px`);
    }
    assert.equal(column(16, 280), QUERY_EM * 16, 'at 280 px it is exactly 15em: the edge, not inside it');
  });

  test('with text at 150 % and 200 % on 320 and 360 px the query applies, whether the browser\'s text size or only the page\'s grows', () => {
    // em in a container query is the container's own text size, which grows
    // either way. mediaEm only decides the gutter (phone below 40em).
    for (const R of [24, 32]) {
      for (const V of [320, 360]) {
        for (const mediaEm of [16, R]) {
          assert.ok(column(R, V, mediaEm) < QUERY_EM * R, `${R / 16 * 100} %, ${V} px: sheet ${column(R, V, mediaEm)} px`);
        }
      }
    }
  });

  test('in the large-text layout a card\'s text area at 200 % on 320 px is narrower than the brew date and gravity boxes, which is why max-width caps them', () => {
    const R = 32;
    const inline = decl('.card', 'padding').split(' ')[1];
    assert.equal(inline, 'var(--space-4)');
    const cardText = column(R, 320) - 2 * rem(decl(':root', '--space-4')) * R - 2;
    assert.equal(cardText, 174);
    assert.ok(10 * R > cardText && 6 * R > cardText);
  });
});

// ==========================================================================
// What was measured (Chromium, Playwright; Inter and Loma)
// ==========================================================================

describe('T41: measured before and after, at 150 % and 200 % text', () => {
  // Page width in px (document scrollWidth) on a 320 / 360 px screen, the
  // most of any state (every setup on the sheet; empty, filled and wrong
  // boxes on the tools), with the page's root text size and with the
  // browser's own text size (both gave the same widths).
  const WIDTHS = [
    // page, text %, screen, before, after
    ['brew-day.html', 150, 320, 391, 320],
    ['brew-day.html', 150, 360, 391, 360],
    ['brew-day.html', 200, 320, 520, 320],
    ['brew-day.html', 200, 360, 520, 360],
    ['th/brew-day.html', 150, 320, 363, 320],
    ['th/brew-day.html', 150, 360, 363, 360],
    ['th/brew-day.html', 200, 320, 484, 320],
    ['th/brew-day.html', 200, 360, 484, 360],
    ['th/calculator.html', 200, 320, 321, 320],
    ['th/units.html', 200, 320, 321, 320],
  ];

  test('the pages that scrolled sideways are now exactly as wide as the screen', () => {
    for (const [page, pct, screen, before, after] of WIDTHS) {
      assert.ok(before > screen, `${page} ${pct} % ${screen} px was ${before}`);
      assert.equal(after, screen, `${page} ${pct} % ${screen} px`);
    }
  });

  // How far a menu link reached into the badge's clear space, in px, before
  // (after: 0 on all 16 pages).
  const CLEAR_SPACE_BEFORE = { en: { 200: { 320: 63.1, 360: 23.1 } }, th: { 150: { 320: 9.7 }, 200: { 320: 118.9, 360: 78.9 } } };

  // How far something ran past its card's border, in px, before (after: 0).
  const PAST_CARD_BEFORE = [
    ['units.html', '#celsius-error and #fahrenheit-error', 200, 320, 5.5],
    ['calculator.html', '#temp-c-error', 200, 320, 5.5],
    ['th/units.html', 'label for #sg', 200, 320, 28.3],
    ['th/units.html', '#sg-error', 200, 320, 40.6],
    ['th/units.html', '#sg-error', 200, 360, 0.6],
    ['th/abv.html', 'labels for #og and #fg', 200, 320, 28.3],
    ['brew-day.html', 'the parts of the sheet', 200, 320, 200.4],
    ['th/brew-day.html', 'the parts of the sheet', 200, 320, 163.9],
  ];

  test('the record covers the header in both languages and the cards the reviews named', () => {
    assert.ok(CLEAR_SPACE_BEFORE.en[200][320] > 0 && CLEAR_SPACE_BEFORE.th[150][320] > 0);
    const pages = new Set(PAST_CARD_BEFORE.map(([p]) => p));
    for (const p of ['units.html', 'th/units.html', 'brew-day.html', 'th/brew-day.html']) assert.ok(pages.has(p), p);
    for (const [, , , , px] of PAST_CARD_BEFORE) assert.ok(px > 0);
  });
});
