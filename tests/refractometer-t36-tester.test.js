// T36 tester checks: the refractometer page's "check your readings" notes.
//
// These fill gaps the builder's tests leave:
//   - the rule at the resolution a refractometer reads (0.1 Brix), where the
//     edge around 100 % shows up (the builder's sweep is in 0.25 Brix steps);
//   - the edge itself: a final gravity shown as 1.0000 can come with 100.1 %
//     and the high note. That is the ticket's rule ("judged on the figure as
//     shown") and the ABV page does the same with a temperature-corrected
//     final gravity, so these tests pin it as the T36 behaviour. A follow-up
//     that changes it should change both pages;
//   - the screen-reader line after a key that changes no figure;
//   - what THAI.md's T36 section says.
//
// Checked in a real browser too (Chromium via Playwright: both languages,
// before/after comparison with the pre-T36 page, 360 and 320 px, keyboard
// only, print on A4 and Letter); that run is in the T36 tester report, not
// here: npm test has no browser.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { computeRefractometerView, refractometerAnnouncement } from '../docs/js/refractometer-page.js';
import { abvAnnouncement, computeAbvView } from '../docs/js/abv-page.js';
import { TEXT, fill } from '../docs/js/i18n.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const THAI_MD = read('../THAI.md');
const LANGS = ['en', 'th'];

const lowNote = (lang) => fill(TEXT[lang].abv.notes.lowAttenuation, { percent: 50 });
const highNote = (lang) => fill(TEXT[lang].abv.notes.highAttenuation, { percent: 100 });
const view = (input, lang = 'en') => computeRefractometerView({ originalBrix: '12.5', ...input }, { lang });

/** Every pair a digital refractometer can show (0.1 Brix steps), original 0.1 to 40, final 0 to the original. */
function* readingPairs() {
  for (let i = 1; i <= 400; i += 1) {
    for (let j = 0; j <= i; j += 1) yield [(i / 10).toFixed(1), (j / 10).toFixed(1)];
  }
}

// ==========================================================================
// The rule at refractometer resolution
// ==========================================================================

describe('T36 tester: the notes at refractometer resolution (0.1 Brix steps)', () => {
  test('every 0.1 Brix pair at 1.00, 1.04 and 1.10 gets at most one note, judged on the attenuation shown, and none without figures', () => {
    for (const correctionFactor of ['1.00', '1.04', '1.10']) {
      let low = 0;
      let high = 0;
      for (const [originalBrix, finalBrix] of readingPairs()) {
        const v = computeRefractometerView({ originalBrix, finalBrix, correctionFactor });
        const label = `${originalBrix} / ${finalBrix} at ${correctionFactor}`;
        if (!v.hasFinal) {
          assert.deepEqual(v.notes, [], `${label}: no final figures, no note`);
          continue;
        }
        const shown = Number(v.attenuationText);
        const want = shown < 50 ? [lowNote('en')] : shown > 100 ? [highNote('en')] : [];
        assert.deepEqual(v.notes, want, `${label}: ${v.attenuationText} %`);
        if (shown < 50) low += 1;
        if (shown > 100) high += 1;
      }
      assert.ok(low > 0 && high > 0, `${correctionFactor}: the sweep reaches both notes`);
    }
  });

  test('the high note never shows next to a final gravity above 1.0000', () => {
    // The note says "the final gravity is below 1.000": it must never sit
    // next to an FG that reads 1.0001 or more.
    for (const correctionFactor of ['1.00', '1.04', '1.10']) {
      for (const [originalBrix, finalBrix] of readingPairs()) {
        const v = computeRefractometerView({ originalBrix, finalBrix, correctionFactor });
        if (!v.notes.includes(highNote('en'))) continue;
        assert.ok(Number(v.fgText) <= 1, `${originalBrix} / ${finalBrix} at ${correctionFactor}: FG ${v.fgText} with the high note`);
      }
    }
  });
});

// ==========================================================================
// The edge around 100 %, as specified: judged on the attenuation shown
// ==========================================================================

describe('T36 tester: the edge around 100 % is judged on the attenuation shown, as on the ABV page', () => {
  for (const lang of LANGS) {
    test(`${lang}: a final gravity shown as 1.0000 can come with 100.1 % and the high note (6.5 / 2.10 and 5 / 1.69 Brix)`, () => {
      for (const [originalBrix, finalBrix, og, abv] of [['6.5', '2.10', '1.0247', '3.24'], ['5', '1.69', '1.0189', '2.48']]) {
        const v = view({ originalBrix, finalBrix }, lang);
        assert.deepEqual([v.ogText, v.fgText, v.abvText, v.attenuationText], [og, '1.0000', abv, '100.1'], `${originalBrix} / ${finalBrix}`);
        assert.ok(v.result.fg < 1, 'the real final gravity is just under 1.000');
        assert.deepEqual(v.notes, [highNote(lang)]);
      }
    });

    test(`${lang}: a final gravity shown as 1.0000 with 100.0 % gets no note (6.0 / 1.97 Brix)`, () => {
      const v = view({ originalBrix: '6.0', finalBrix: '1.97' }, lang);
      assert.deepEqual([v.fgText, v.attenuationText], ['1.0000', '100.0']);
      assert.deepEqual(v.notes, []);
    });

    test(`${lang}: above about 25 Brix a final gravity shown as 0.9999 can come with 100.0 % and no note (30 / 13.3 Brix)`, () => {
      const v = view({ originalBrix: '30', finalBrix: '13.3' }, lang);
      assert.deepEqual([v.ogText, v.fgText, v.attenuationText], ['1.1237', '0.9999', '100.0']);
      assert.deepEqual(v.notes, []);
    });

    test(`${lang}: the ABV page does the same with a temperature-corrected final gravity of 1.0000 (1.040 / 0.9991 at 24 °C)`, () => {
      const a = computeAbvView({ og: '1.040', fg: '0.9991', fgTempC: '24' }, { lang });
      assert.ok(a.correctedText.includes('FG 1.0000'), a.correctedText);
      assert.equal(a.attenuationText, '100.1');
      assert.deepEqual(a.notes, [highNote(lang)]);
    });
  }
});

// ==========================================================================
// The screen-reader line
// ==========================================================================

describe('T36 tester: the screen-reader line after a key that changes no figure', () => {
  for (const lang of LANGS) {
    test(`${lang}: just after the note was read, a key that changes no figure (0.7 to 0.70) doesn't read the note again`, () => {
      const usual = view({ finalBrix: '6.5' }, lang);
      const odd = view({ finalBrix: '0.7' }, lang);
      const same = view({ finalBrix: '0.70' }, lang);
      const first = refractometerAnnouncement(odd, usual, lang);
      const next = refractometerAnnouncement(same, odd, lang);
      assert.ok(first.endsWith(` ${highNote(lang)}`), first);
      assert.ok(!next.includes(highNote(lang)), next);
      // The figures alone differ from the line with the note in the live
      // region, so the page writes them and they are read once more. The
      // ABV page does exactly the same (seen in Chromium on both pages).
      assert.equal(next, first.slice(0, -(highNote(lang).length + 1)));
      const abvOdd = computeAbvView({ og: '1.050', fg: '0.998' }, { lang });
      const abvFirst = abvAnnouncement(abvOdd, computeAbvView({ og: '1.050', fg: '1.010' }, { lang }), lang);
      const abvNext = abvAnnouncement(computeAbvView({ og: '1.050', fg: '0.9980' }, { lang }), abvOdd, lang);
      assert.equal(abvNext, abvFirst.slice(0, -(highNote(lang).length + 1)), 'the ABV page: the same pattern');
    });
  }
});

// ==========================================================================
// THAI.md
// ==========================================================================

/** THAI.md from a "## " heading to the next one. */
function thaiSection(heading) {
  const from = THAI_MD.indexOf(`\n${heading}\n`);
  assert.ok(from >= 0, `THAI.md has "${heading}"`);
  const to = THAI_MD.indexOf('\n## ', from + 1);
  return THAI_MD.slice(from, to < 0 ? undefined : to);
}

describe('T36 tester: THAI.md says what the T36 change does', () => {
  test('the T36 section adds no Thai rows, as it says ("No new Thai")', () => {
    const section = thaiSection('## Added Mon 30 Nov (T36)');
    assert.match(section, /No new Thai/);
    assert.deepEqual(section.split('\n').filter((line) => line.startsWith('|')), []);
  });

  test('both notes sit in the T28 table for i18n.js, next to their English, as the T36 section says', () => {
    const t28 = thaiSection('## Added Sun 29 Nov (T28)');
    for (const key of ['lowAttenuation', 'highAttenuation']) {
      const row = `| ${TEXT.en.abv.notes[key]} | ${TEXT.th.abv.notes[key]} |`;
      assert.ok(t28.includes(`\n${row}\n`), row);
    }
  });

  test('the example screen-reader line in the T36 section is how the Thai page starts reading 12.5 / 0.7', () => {
    const section = thaiSection('## Added Mon 30 Nov (T36)');
    const example = section.match(/e\.g\. "([^"]+?) …"/)?.[1];
    assert.ok(example, 'the section quotes an example line');
    const line = refractometerAnnouncement(view({ finalBrix: '0.7' }, 'th'), view({ finalBrix: '' }, 'th'), 'th');
    assert.ok(line.startsWith(example), `${line}\ndoes not start with\n${example}`);
    assert.ok(line.endsWith(highNote('th')));
  });
});
