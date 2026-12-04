// Tests for T40: the brew day sheet, printed scaled up (125, 150 or 200 % in
// the print dialog), never puts ruled lines alone on a page (the brew day
// print rules in docs/css/site.css).
//
// Before T40, Chromium broke the notes' ruled lines away from the rest and
// printed one to eight of them alone on an extra page, even with
// break-before and break-after: avoid on every line. Now:
//   - notes that still have ruled lines stay whole, with their heading
//     (break-inside: avoid on the notes part, while a ruled line shows);
//   - the typed lines and the ruled lines are lines of one block: the copy
//     prints inline and all the ruled lines are one unbreakable line after
//     it, so widows keeps typed lines with them when notes taller than a
//     page (a few hundred characters at 200 %) have to break.
//
// npm test has no browser. The printed PDFs were checked in Chromium with
// tests/brew-day-print-check.cjs (run by hand: every setup, blank to long
// notes, A4 and Letter, both languages, at 100, 125, 150 and 200 %).
// Node's built-in runner only; no packages.
//
// T44 (Fri 4 Dec) replaced T40's two :has() rules: brew-day-page.js now
// marks the notes that may run on (long notes, or no ruled lines left) with
// a class, and hides the ruled lines' box once every line is taken. The
// checks below that named the :has() selectors are brought up to date and
// marked T44; the new behaviour is tested in brew-day-t44.test.js.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const LANGS = ['en', 'th'];
const PAGE = { en: read('docs/brew-day.html'), th: read('docs/th/brew-day.html') };
const CSS = read('docs/css/site.css').replace(/\/\*[\s\S]*?\*\//g, '');

/** Every style rule: { selectors, decls, media }. @container blocks are skipped. */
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
const printRules = (selector) => PRINT.filter((r) => r.selectors.includes(selector));
const printDecl = (selector, prop) => printRules(selector).filter((r) => r.decls[prop] !== undefined).at(-1)?.decls[prop];

// T44: no :has(). The notes part stays whole unless the script marks it to
// run on, and the script hides the ruled lines' box once every line is taken.
const NOTES = '.sheet__part--notes';
const RUN_ON = '.sheet__part--notes.sheet__part--run-on';
const COPY_SHOWN = '.sheet__copy:not([hidden])';
const LINES_SHOWN = '.sheet__copy:not([hidden]) ~ .sheet__lines:not([hidden])';

describe('T40: no page of ruled lines alone, printed at any scale', () => {
  test('notes that still have ruled lines stay whole on paper, with their heading', () => {
    // T44: like every part (.sheet__part), unless the script marks them.
    assert.equal(printDecl('.sheet__part', 'break-inside'), 'avoid');
    assert.equal(printDecl('.sheet__part', 'page-break-inside'), 'avoid');
    assert.equal(printDecl(NOTES, 'break-inside'), undefined);
    assert.equal(printDecl(NOTES, 'page-break-inside'), undefined);
  });

  test('long notes, with every ruled line taken, still run on to the next page (T35)', () => {
    // T44: the script marks them (and long notes with ruled lines left).
    assert.equal(printDecl(RUN_ON, 'break-inside'), 'auto');
    assert.equal(printDecl(RUN_ON, 'page-break-inside'), 'auto');
  });

  test('the heading keeps three lines with it, and a page the notes run on to starts with at least three', () => {
    assert.equal(printDecl(NOTES, 'orphans'), '3');
    assert.equal(printDecl(NOTES, 'widows'), '3');
    assert.equal(printDecl('h2', 'break-after'), 'avoid', 'the heading stays with the lines under it');
  });

  test('the copy prints inline, so its lines belong to the notes part, with its padding on every line', () => {
    assert.equal(printDecl(COPY_SHOWN, 'display'), 'inline');
    assert.equal(printDecl('.sheet__copy', 'white-space'), 'pre-wrap', 'line breaks print as typed');
    assert.equal(printDecl('.sheet__copy', 'padding'), '0 var(--space-1)');
    assert.equal(printDecl('.sheet__copy', 'box-decoration-break'), 'clone');
    assert.equal(printDecl('.sheet__copy', '-webkit-box-decoration-break'), 'clone', 'Chromium and Safari');
    assert.equal(printDecl('.sheet__copy:empty', 'display'), 'none');
    const at = (sel) => PRINT.findIndex((r) => r.selectors.includes(sel) && r.decls.display);
    assert.ok(at('.sheet__copy:empty') > at(COPY_SHOWN), 'empty notes print nothing, not an empty line');
    assert.ok(at(COPY_SHOWN) > at('.print-only:not([hidden])'), 'inline wins over the block every print-only element gets');
  });

  test('the ruled lines print as one unbreakable line, a page wide, after the typed lines', () => {
    assert.equal(printDecl(LINES_SHOWN, 'display'), 'inline-block');
    assert.equal(printDecl(LINES_SHOWN, 'width'), '100%');
    assert.equal(printDecl(LINES_SHOWN, 'vertical-align'), 'top', 'no gap under the lines for a baseline');
    // Inside it, each ruled line is still a block with a teal rule, and a
    // typed line still takes the place of one.
    assert.equal(printDecl('.sheet__lines span', 'display'), 'block');
    assert.equal(printDecl('.sheet__lines span', 'height'), '1.75rem');
    assert.equal(printDecl('.sheet__lines span', 'border-bottom'), '1px solid var(--teal)');
    assert.equal(printDecl('.sheet__lines span[hidden]', 'display'), 'none');
  });

  test('with every ruled line taken, the lines stay an empty block, not an empty line at the end of the notes', () => {
    // T44: the script hides the lines' box then (brew-day-t44.test.js), so
    // the inline-block rule, which needs it shown, leaves it alone.
    const inline = PRINT.filter((r) => r.decls.display === 'inline-block' && r.selectors.some((s) => s.includes('sheet__lines')));
    assert.deepEqual(inline.map((r) => r.selectors), [[LINES_SHOWN]], 'only while the lines\' box shows');
  });

  test('without JavaScript the textarea prints as the notes box and the ruled lines stay off', () => {
    assert.equal(printDecl('.sheet__copy[hidden] ~ .sheet__lines', 'display'), 'none');
    assert.equal(printDecl(`${COPY_SHOWN} + .sheet__textarea`, 'display'), 'none');
  });

  test('the old break rules on single ruled lines are gone: Chromium didn\'t keep to them', () => {
    for (const r of PRINT.filter((x) => x.selectors.some((s) => /sheet__lines span:nth/.test(s)))) {
      assert.fail(`${r.selectors.join(', ')} is still there`);
    }
  });

  test('T44: the sheet has no :has() rules left, so browsers without :has() print the notes as Chromium does', () => {
    const withHas = RULES.filter((r) => r.selectors.some((s) => s.includes(':has(') && /sheet/.test(s)));
    assert.deepEqual(withHas.map((r) => r.selectors), []);
  });

  test('nothing T40 adds reaches the screen', () => {
    for (const sel of [RUN_ON, COPY_SHOWN, LINES_SHOWN]) {
      for (const r of RULES.filter((x) => x.selectors.includes(sel))) {
        if (sel === COPY_SHOWN && r.decls.display === undefined) continue;
        assert.equal(r.media, 'print', sel);
      }
    }
    for (const r of RULES.filter((x) => x.media !== 'print' && x.selectors.some((s) => s.includes('sheet__copy')))) {
      for (const p of ['orphans', 'widows', 'box-decoration-break', '-webkit-box-decoration-break']) assert.ok(!(p in r.decls), `${r.selectors.join(', ')} { ${p} }`);
    }
  });

  for (const lang of LANGS) {
    test(`${lang}: the copy, the textarea and the ruled lines are siblings in the notes part, in that order, so the ~ rules reach the lines`, () => {
      const part = PAGE[lang].match(/<section class="card card--accent sheet__part sheet__part--notes"[\s\S]*?<\/section>/)?.[0] ?? '';
      assert.match(part, /<div class="print-only sheet__copy" id="notes-print" hidden><\/div>\s*<textarea id="notes" class="sheet__textarea"[^>]*><\/textarea>\s*<div class="print-only sheet__lines" id="notes-lines" aria-hidden="true">(<span><\/span>){8}<\/div>\s*<\/section>$/);
    });
  }
});
