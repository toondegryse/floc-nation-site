// T40 tester checks: the brew day sheet printed scaled up never puts ruled
// lines alone on a page (docs/css/site.css print rules, merge d0fe894,
// against 5bd6ccd).
//
// npm test has no browser. The printouts were checked in Chromium 158
// (Playwright) on Thu 3 Dec 2026 with two scripts of this review, run by
// hand (Playwright and poppler-utils needed):
//   - tests/brew-day-t40-tester-print.cjs: every setup, English and Thai,
//     A4 and Letter, at 100, 110, 125, 150, 175 and 200 %, 13 fills (blank;
//     normal; every box filled; 50-character recipe and longest names; 7, 8
//     and 18 typed lines; short lines with blank lines between; one
//     1000-character paragraph; three paragraphs; 40 lines, taller than a
//     page at 200 %; lines around a long paragraph): 1248 printouts. Then
//     --sweep (1 to 40 lines, 1 to 20 lines with blank lines between, Brew
//     in a bag and Extract): 2880, and --no-js: 72.
//     Before T40 (5bd6ccd): 165 of the 1248 had a page holding only ruled
//     lines (11 at 100 %, 42 at 125 %, 58 at 200 %), among them the ticket's
//     blank English sheet on Letter at 125 %. After (d0fe894): 0 of 4200,
//     with every other check passing (pages, heading, run-on, text, breaks,
//     ruled lines, dividers).
//     One side effect, not in the ticket: notes under 8 typed lines but long
//     (500 to 1000 characters in paragraphs) still keep ruled lines, so the
//     new break-inside: avoid moves them whole to a new page. At 175 and
//     200 % that is one page more than before in 44 of the 1248 (the page
//     before left 27 to 62 % empty, the notes then split anyway); at 100 %
//     11 such sheets leave page 2 about half empty (before, page 3 held
//     ruled lines alone). Taking the rule out brings the bug back (32 of
//     1248 in a scratch copy).
//   - tests/brew-day-t40-tester-screen.cjs: the screen before and after
//     (both pages, every setup, blank and filled, 320, 360, 768 and
//     1280 px, text at 100 % and 200 % both ways): 192 states, every
//     element box and screenshot the same. On paper at 100 %, blank, normal
//     and full sheets, A4 and Letter: 48 sheets, every page the same pixel
//     for pixel at 96 dpi.
// Fonts were the fallbacks (Inter for Latin, Loma for Thai): the network is
// off, so Google Fonts can't load.
//
// The tests below keep what those runs relied on from changing unseen.
// Node's built-in runner only; no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const CSS = read('../docs/css/site.css');

/**
 * Every style rule with its selectors, declarations (in order) and the
 * at-rules around it. Comments dropped first. Enough for site.css.
 */
function cssRules(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import[^;]*;/g, '');
  const rules = [];
  const walk = (start, end, within) => {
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
      const prelude = text.slice(i, open).trim().replace(/\s+/g, ' ');
      if (prelude.startsWith('@media') || prelude.startsWith('@container') || prelude.startsWith('@supports')) {
        walk(open + 1, j - 1, [...within, prelude]);
      } else if (!prelude.startsWith('@')) {
        const decls = text.slice(open + 1, j - 1).split(';').map((d) => d.trim()).filter(Boolean)
          .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim().replace(/\s+/g, ' ')]);
        rules.push({ selectors: prelude.split(',').map((s) => s.trim()), decls, within });
      }
      i = j;
    }
  };
  walk(0, text.length, []);
  return rules;
}

const RULES = cssRules(CSS);
const PRINT = RULES.filter((r) => r.within.length === 1 && r.within[0] === '@media print');

describe('T40 tester: what browsers without :has() drop', () => {
  test('site.css has four :has() rules, T38\'s two for the converter\'s rows on screen and T40\'s two for the printed notes, so narrowing the T38 checks to .input-unit hides none', () => {
    // The T38 checks (units-t38.test.js, units-t38-tester.test.js) used to
    // count every :has() rule; T40 narrowed them to the converter's rows.
    // This keeps the whole list, so a new :has() rule anywhere shows here.
    const withHas = RULES.filter((r) => r.selectors.some((s) => s.includes(':has(')));
    assert.deepEqual(withHas.map((r) => [r.within.join(' '), r.selectors]), [
      ['', ['.input-unit:has(> .input-unit__sign)']],
      ['', ['.input-unit:has(> .input-unit__sign) > input']],
      ['@media print', ['.sheet__part--notes:has(.sheet__lines span:not([hidden]))']],
      ['@media print', ['.sheet__copy:not([hidden]) ~ .sheet__lines:has(span:not([hidden]))']],
    ]);
  });

  test('T40\'s :has() rules only keep the notes whole and lay the ruled lines out: nothing in them that a browser without :has() would need to show the notes', () => {
    for (const r of PRINT.filter((x) => x.selectors.some((s) => s.includes(':has(') && s.includes('sheet')))) {
      for (const [prop] of r.decls) assert.ok(['break-inside', 'page-break-inside', 'display', 'width', 'vertical-align'].includes(prop), `${r.selectors[0]} sets ${prop}`);
    }
  });
});

describe('T40 tester: the print rules the Chromium runs checked', () => {
  test('every print rule for the notes part, the notes copy and the ruled lines is the set checked on 3 Dec 2026 (if this changes, run tests/brew-day-t40-tester-print.cjs again and update the list)', () => {
    const notesRules = PRINT.filter((r) => r.selectors.some((s) => /sheet__part--notes|sheet__copy|sheet__lines|sheet__textarea/.test(s)));
    assert.deepEqual(notesRules.map((r) => `${r.selectors.join(', ')} { ${r.decls.map(([p, v]) => `${p}: ${v}`).join('; ')} }`), [
      '.sheet__part--notes { break-inside: auto; page-break-inside: auto; orphans: 3; widows: 3 }',
      '.sheet__part--notes:has(.sheet__lines span:not([hidden])) { break-inside: avoid; page-break-inside: avoid }',
      '.sheet__copy:not([hidden]) + .sheet__textarea { display: none }',
      '.sheet__copy { padding: 0 var(--space-1); white-space: pre-wrap; -webkit-box-decoration-break: clone; box-decoration-break: clone }',
      '.sheet__copy:not([hidden]) { display: inline }',
      '.sheet__copy:empty { display: none }',
      '.sheet__textarea { max-width: none; height: 10.5rem; resize: none }',
      '.sheet__lines span { display: block; height: 1.75rem; border-bottom: 1px solid var(--teal) }',
      '.sheet__lines span[hidden] { display: none }',
      '.sheet__copy[hidden] ~ .sheet__lines { display: none }',
      '.sheet__copy:not([hidden]) ~ .sheet__lines:has(span:not([hidden])) { display: inline-block; width: 100%; vertical-align: top }',
    ]);
  });

  test('orphans and widows sit on the notes part, whose lines the copy\'s now are; none are left on the inline copy, where they would do nothing', () => {
    for (const r of RULES.filter((x) => x.selectors.some((s) => s.includes('sheet__copy')))) {
      for (const [prop] of r.decls) assert.ok(!['orphans', 'widows'].includes(prop), `${r.selectors.join(', ')} sets ${prop}`);
    }
  });

  test('no rule outside print reaches the notes copy or the ruled lines, so the screen is as before T40', () => {
    const outside = RULES.filter((r) => !r.within.includes('@media print') && r.selectors.some((s) => /sheet__copy|sheet__lines/.test(s)));
    assert.deepEqual(outside.map((r) => r.selectors), []);
  });
});
