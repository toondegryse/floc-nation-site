// Tests for the refractometer page wiring (docs/js/refractometer-page.js), T33,
// and its "check your readings" notes for odd results (T36).
//
// Part 1 checks computeRefractometerView(), refractometerErrorMessage() and
// refractometerAnnouncement(), the pure functions that decide what the page
// shows and reads out. Part 2 runs the real DOM wiring (initPage) against a
// small stand-in DOM built from docs/refractometer.html and
// docs/th/refractometer.html, so what lands on the page is checked too.
// Part 3 checks that THAI.md pairs each piece of Thai on the page with its
// English. Expected figures come from PROJECT.md ("Refractometer reference").
// Node's built-in runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ANNOUNCE_DELAY_MS,
  DEFAULT_VALUES,
  FIELDS,
  HIGH_ATTENUATION_PERCENT,
  LOW_ATTENUATION_PERCENT,
  computeRefractometerView,
  refractometerAnnouncement,
  refractometerErrorMessage,
} from '../docs/js/refractometer-page.js';
import {
  HIGH_ATTENUATION_PERCENT as ABV_HIGH_ATTENUATION_PERCENT,
  LOW_ATTENUATION_PERCENT as ABV_LOW_ATTENUATION_PERCENT,
} from '../docs/js/abv-page.js';
import { ERROR_CODES, RefractometerInputError, calculateRefractometer } from '../docs/js/refractometer.js';
import { TEXT, fill } from '../docs/js/i18n.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const PAGE_HTML = { en: read('../docs/refractometer.html'), th: read('../docs/th/refractometer.html') };
const PROJECT = read('../PROJECT.md');
const THAI_MD = read('../THAI.md');
const PAGE_JS = read('../docs/js/refractometer-page.js');
const THAI = /[฀-๿]/;
const LANGS = ['en', 'th'];

// ==========================================================================
// Expected values, from PROJECT.md ("Refractometer reference")
// ==========================================================================

// [original Brix, final Brix, factor, OG, FG, ABV]; '' and null: no final reading.
const REFERENCE_CASES = [
  ['12.5', '', '1.04', '1.0485', null, null],
  ['12.5', '6.5', '1.04', '1.0485', '1.0125', '4.72'],
  ['15', '7.5', '1.04', '1.0587', '1.0131', '5.97'],
  ['12', '', '1.00', '1.0484', null, null],
];
const caseLabel = ([o, f, k]) => `${o}${f ? ` / ${f}` : ''} Brix at ${k}`;

// English messages, from refractometer.js.
const MSG = {
  originalEmpty: 'Enter the original Brix reading, like 12.5.',
  originalNotNumber: 'Original Brix must be a number, like 12.5.',
  originalRange: 'Original Brix must be more than 0 and at most 40.',
  finalNotNumber: 'Final Brix must be a number, like 6.5.',
  finalRange: 'Final Brix must be between 0 and 40.',
  aboveOriginal: "Final Brix can't be higher than the original Brix.",
  fgTooLow: 'These readings give a final gravity below 0.980. Check both Brix readings.',
  fgAboveOg: 'These readings give a final gravity above the starting gravity. Check both Brix readings.',
  factorNotNumber: 'Correction factor must be a number, like 1.04.',
  factorRange: 'Correction factor must be between 1.00 and 1.10.',
  gravity: 'That looks like a gravity reading. Enter the Brix figure, for example 12.5.',
};

// Thai messages, worked out from THAI.md's rows and the error's values.
const TH_MSG = {
  originalEmpty: 'ใส่ค่าบริกซ์เริ่มต้น เช่น 12.5',
  originalNotNumber: 'ค่าบริกซ์เริ่มต้นต้องเป็นตัวเลข เช่น 12.5',
  originalRange: 'ค่าบริกซ์เริ่มต้นต้องมากกว่า 0 และไม่เกิน 40',
  finalNotNumber: 'ค่าบริกซ์สุดท้ายต้องเป็นตัวเลข เช่น 6.5',
  finalRange: 'ค่าบริกซ์สุดท้ายต้องอยู่ระหว่าง 0 ถึง 40',
  aboveOriginal: 'ค่าบริกซ์สุดท้ายต้องไม่สูงกว่าค่าบริกซ์เริ่มต้น',
  fgTooLow: 'ค่าที่วัดได้ทั้งสองค่าให้ค่า FG ต่ำกว่า 0.980 ลองตรวจค่าบริกซ์ทั้งสองอีกครั้ง',
  fgAboveOg: 'ค่าที่วัดได้ทั้งสองค่าให้ค่า FG สูงกว่าค่า OG ลองตรวจค่าบริกซ์ทั้งสองอีกครั้ง',
  factorNotNumber: 'ค่าปรับแก้เวิร์ตต้องเป็นตัวเลข เช่น 1.04',
  factorRange: 'ค่าปรับแก้เวิร์ตต้องอยู่ระหว่าง 1.00 ถึง 1.10',
  gravity: 'ค่านี้ดูเหมือนค่าความถ่วงจำเพาะ ใส่ค่าบริกซ์แทน เช่น 12.5',
};
const msg = (lang, key) => (lang === 'en' ? MSG : TH_MSG)[key];

const PROMPT_FILL = {
  en: 'Fill in the original Brix to see the gravity.',
  th: 'กรอกค่าบริกซ์เริ่มต้น เพื่อดูค่าความถ่วงจำเพาะ',
};
const announceOg = (lang, og) => (lang === 'en' ? `Starting gravity ${og}.` : `ค่า OG ${og}`);
const announceAll = (lang, og, fg, abv, att) =>
  lang === 'en'
    ? `Starting gravity ${og}, final gravity ${fg}, ${abv} % ABV, ${att} % apparent attenuation.`
    : `ค่า OG ${og} ค่า FG ${fg} แอลกอฮอล์ ${abv} % ค่าการย่อยน้ำตาล ${att} %`;

const GOOD = { originalBrix: '12.5', finalBrix: '6.5', correctionFactor: '1.04' };

// One input for every error a page field can get: [field, code, input, message key].
const ERROR_CASES = [
  ['originalBrix', 'empty', { originalBrix: '' }, 'originalEmpty'],
  ['originalBrix', 'not-number', { originalBrix: '12,5' }, 'originalNotNumber'],
  ['originalBrix', 'not-number', { originalBrix: 'abc' }, 'originalNotNumber'],
  ['originalBrix', 'gravity', { originalBrix: '1.050' }, 'gravity'],
  ['originalBrix', 'out-of-range', { originalBrix: '0' }, 'originalRange'],
  ['originalBrix', 'out-of-range', { originalBrix: '41' }, 'originalRange'],
  ['finalBrix', 'not-number', { finalBrix: '6,5' }, 'finalNotNumber'],
  ['finalBrix', 'gravity', { finalBrix: '1.010' }, 'gravity'],
  ['finalBrix', 'out-of-range', { finalBrix: '-1' }, 'finalRange'],
  ['finalBrix', 'above-original', { finalBrix: '13' }, 'aboveOriginal'],
  ['finalBrix', 'fg-too-low', { finalBrix: '0.6' }, 'fgTooLow'],
  ['finalBrix', 'fg-above-og', { originalBrix: '15', finalBrix: '14.5' }, 'fgAboveOg'],
  ['correctionFactor', 'not-number', { correctionFactor: '1,04' }, 'factorNotNumber'],
  ['correctionFactor', 'out-of-range', { correctionFactor: '0.9' }, 'factorRange'],
  ['correctionFactor', 'out-of-range', { correctionFactor: '1.2' }, 'factorRange'],
];

const view = (overrides = {}, options) => computeRefractometerView({ ...GOOD, ...overrides }, options);

// ==========================================================================
// Part 1: what the page shows (pure)
// ==========================================================================

describe('refractometer page: the PROJECT.md reference cases (T33)', () => {
  test('the four cases here are the rows of PROJECT.md\'s refractometer table', () => {
    const from = PROJECT.indexOf('### Refractometer reference');
    assert.ok(from >= 0, 'PROJECT.md has "### Refractometer reference"');
    const rows = PROJECT.slice(from, PROJECT.indexOf('\n### ', from + 1))
      .split('\n')
      .filter((l) => /^\| \d/.test(l))
      .map((l) => l.slice(2, -2).split(' | '));
    const dash = (cell) => (cell === '–' ? null : cell);
    assert.deepEqual(
      rows.map(([o, f, k, og, fg, abv]) => [o, dash(f) ?? '', k, og, dash(fg), dash(abv)]),
      REFERENCE_CASES,
    );
  });

  for (const lang of LANGS) {
    for (const c of REFERENCE_CASES) {
      const [originalBrix, finalBrix, correctionFactor, og, fg, abv] = c;
      test(`${lang}: ${caseLabel(c)} shows OG ${og}${fg ? `, FG ${fg} and ${abv} % ABV` : ' only'}`, () => {
        const v = computeRefractometerView({ originalBrix, finalBrix, correctionFactor }, { lang });
        assert.deepEqual(v.errors, {});
        assert.equal(v.prompt, '');
        assert.equal(v.hasResult, true);
        assert.equal(v.ogText, og);
        assert.equal(v.hasFinal, fg !== null);
        assert.equal(v.fgText, fg ?? '');
        assert.equal(v.abvText, abv ?? '');
        if (fg === null) assert.equal(v.attenuationText, '');
        else assert.match(v.attenuationText, /^\d+\.\d$/);
      });
    }
  }

  test('the figures are calculateRefractometer()\'s, rounded with toFixed: 4 decimals for gravities, 2 for ABV, 1 for attenuation', () => {
    for (const [originalBrix, finalBrix, correctionFactor] of REFERENCE_CASES) {
      const r = calculateRefractometer({ originalBrix, finalBrix, correctionFactor });
      const v = computeRefractometerView({ originalBrix, finalBrix, correctionFactor });
      assert.deepEqual(v.result, r);
      assert.equal(v.ogText, r.og.toFixed(4));
      if (r.fg !== null) {
        assert.equal(v.fgText, r.fg.toFixed(4));
        assert.equal(v.abvText, r.abvPercent.toFixed(2));
        assert.equal(v.attenuationText, r.attenuationPercent.toFixed(1));
      }
    }
    assert.equal(view().attenuationText, '74.2');
    assert.equal(view({ originalBrix: '15', finalBrix: '7.5' }).attenuationText, '77.6');
  });

  test('a blank factor is 1.04, the same as typing it', () => {
    const blank = view({ correctionFactor: '' });
    assert.deepEqual(blank.errors, {});
    assert.equal(blank.ogText, view().ogText);
    assert.equal(blank.fgText, view().fgText);
  });

  test('every figure the page can show for typical readings is plain digits, never negative, -0, NaN or an exponent', () => {
    for (let o = 2; o <= 30; o += 0.5) {
      for (const k of ['1.00', '1.04', '1.10']) {
        const before = computeRefractometerView({ originalBrix: o.toFixed(1), correctionFactor: k });
        assert.match(before.ogText, /^1\.\d{4}$/, `${o} at ${k}`);
        for (let f = o * 0.3; f <= o * 0.7; f += 0.5) {
          const v = computeRefractometerView({ originalBrix: o.toFixed(1), finalBrix: f.toFixed(1), correctionFactor: k });
          if (!v.hasResult) continue; // the cubic's own errors are checked below
          assert.match(v.fgText, /^\d\.\d{4}$/, `${o} / ${f} at ${k}`);
          assert.match(v.abvText, /^\d+\.\d{2}$/, `${o} / ${f} at ${k}`);
          assert.match(v.attenuationText, /^\d+\.\d$/, `${o} / ${f} at ${k}`);
        }
      }
    }
  });
});

describe('refractometer page: before and after fermentation (T33)', () => {
  test('the page opens with the factor at 1.04 and both Brix fields empty', () => {
    assert.deepEqual({ ...DEFAULT_VALUES }, { originalBrix: '', finalBrix: '', correctionFactor: '1.04' });
  });

  test('with no final Brix only the starting gravity shows', () => {
    const v = view({ finalBrix: '' });
    assert.equal(v.hasResult, true);
    assert.equal(v.hasFinal, false);
    assert.equal(v.ogText, '1.0485');
    assert.equal(v.fgText, '');
    assert.equal(v.abvText, '');
    assert.equal(v.attenuationText, '');
    assert.equal(view({ finalBrix: '   ' }).hasFinal, false, 'spaces count as blank');
  });

  test('equal readings give a small ABV that isn\'t there, which is why the hint says to wait', () => {
    const v = view({ finalBrix: '12.5' });
    assert.deepEqual(v.errors, {});
    assert.equal(v.abvText, '1.00');
    assert.match(PAGE_HTML.en, /Leave it blank until the beer has fermented: with equal readings the formula shows a small ABV that isn't there\./);
  });
});

describe('refractometer page: one error message on each bad field (T33)', () => {
  for (const [field, code, input, key] of ERROR_CASES) {
    test(`${field} ${code} ${JSON.stringify(input)}: "${MSG[key]}" on ${field} only, no figures`, () => {
      for (const lang of LANGS) {
        const v = view(input, { lang });
        assert.deepEqual(v.errors, { [field]: msg(lang, key) }, lang);
        assert.equal(v.hasResult, false);
        assert.equal(v.hasFinal, false);
        assert.equal(v.ogText, '');
        assert.equal(v.fgText, '');
        assert.equal(v.prompt, TEXT[lang].promptFix);
      }
      const th = view(input, { lang: 'th' }).errors[field];
      assert.match(th, THAI);
      assert.notEqual(th, TEXT.th.errorFallback, 'not the catch-all');
      assert.doesNotMatch(th, /[{}]/);
    });
  }

  test('every refractometer.js code turns up on the page, and the list covers the codes each field can get', () => {
    assert.deepEqual([...new Set(ERROR_CASES.map((c) => c[1]))].sort(), [...ERROR_CODES].sort());
    assert.deepEqual([...new Set(ERROR_CASES.map((c) => `${c[0]}.${c[1]}`))].sort(), Object.keys(TEXT.th.refractometer.errors).sort());
  });

  test('a gravity typed in a Brix field gets the hint, not a range error, in both fields', () => {
    for (const [field, value] of [['originalBrix', '1.050'], ['finalBrix', '1.012'], ['originalBrix', '1'], ['finalBrix', '0.998']]) {
      assert.deepEqual(view({ [field]: value }).errors, { [field]: MSG.gravity }, `${field} ${value}`);
      assert.deepEqual(view({ [field]: value }, { lang: 'th' }).errors, { [field]: TH_MSG.gravity }, `${field} ${value}`);
    }
  });

  test('all three bad fields at once get their own message, in page order', () => {
    const v = view({ originalBrix: '1.050', finalBrix: 'abc', correctionFactor: '2' });
    assert.deepEqual(Object.keys(v.errors), FIELDS);
    assert.deepEqual(Object.values(v.errors), [MSG.gravity, MSG.finalNotNumber, MSG.factorRange]);
    assert.deepEqual(Object.values(view({ originalBrix: '1.050', finalBrix: 'abc', correctionFactor: '2' }, { lang: 'th' }).errors), [TH_MSG.gravity, TH_MSG.finalNotNumber, TH_MSG.factorRange]);
  });

  test('"above the original" goes on the final Brix next to a bad factor', () => {
    assert.deepEqual(view({ finalBrix: '13', correctionFactor: 'x' }).errors, { finalBrix: MSG.aboveOriginal, correctionFactor: MSG.factorNotNumber });
  });

  test('the "below 0.980" and "above the starting gravity" errors show only when no other field is marked', () => {
    // The stand-in for a bad field can bring these about, so they wait.
    assert.deepEqual(view({ originalBrix: 'x', finalBrix: '0.6' }).errors, { originalBrix: MSG.originalNotNumber });
    assert.deepEqual(view({ finalBrix: '0.6', correctionFactor: '2' }).errors, { correctionFactor: MSG.factorRange });
    assert.deepEqual(view({ originalBrix: '15', finalBrix: '14.5', correctionFactor: 'x' }).errors, { correctionFactor: MSG.factorNotNumber });
    // A bad original with a good final: the stand-in (40 Brix) would give "below 0.980".
    assert.deepEqual(view({ originalBrix: '41', finalBrix: '6.5' }).errors, { originalBrix: MSG.originalRange });
    // Once the other field is fixed, the cubic's error shows.
    assert.deepEqual(view({ finalBrix: '0.6' }).errors, { finalBrix: MSG.fgTooLow });
    assert.deepEqual(view({ originalBrix: '15', finalBrix: '14.5' }).errors, { finalBrix: MSG.fgAboveOg });
  });

  test('the Thai messages are built from the error\'s code and values, not the English words', () => {
    const err = (field, code, values) => new RefractometerInputError('', field, code, values);
    assert.equal(refractometerErrorMessage(err('originalBrix', 'out-of-range', { min: '1', max: '35' }), 'th'), 'ค่าบริกซ์เริ่มต้นต้องมากกว่า 1 และไม่เกิน 35');
    assert.equal(refractometerErrorMessage(err('finalBrix', 'fg-too-low', { min: '0.990' }), 'th'), 'ค่าที่วัดได้ทั้งสองค่าให้ค่า FG ต่ำกว่า 0.990 ลองตรวจค่าบริกซ์ทั้งสองอีกครั้ง');
    assert.equal(refractometerErrorMessage(err('correctionFactor', 'out-of-range', { min: '1.01', max: '1.08' }), 'th'), 'ค่าปรับแก้เวิร์ตต้องอยู่ระหว่าง 1.01 ถึง 1.08');
  });

  test('English keeps refractometer.js\'s own message; an error with no Thai words gets the Thai catch-all', () => {
    const err = new RefractometerInputError('Enter the final Brix reading, like 6.5.', 'finalBrix', 'empty');
    assert.equal(refractometerErrorMessage(err), 'Enter the final Brix reading, like 6.5.');
    assert.equal(refractometerErrorMessage(err, 'en'), 'Enter the final Brix reading, like 6.5.');
    assert.equal(refractometerErrorMessage(err, 'th'), TEXT.th.errorFallback, 'the page never asks for a final Brix: it may be blank');
    assert.equal(TEXT.en.refractometer.errors, null, 'English has no refractometer error words of its own');
  });

  test('the Thai messages give the same figures as the English ones', () => {
    for (const [, , input] of ERROR_CASES) {
      const en = Object.values(view(input).errors)[0];
      const th = Object.values(view(input, { lang: 'th' }).errors)[0];
      assert.deepEqual(th.match(/\d+(\.\d+)?/g), en.match(/\d+(\.\d+)?/g), en);
    }
  });
});

describe('refractometer page: empty fields and the prompt (T33)', () => {
  for (const lang of LANGS) {
    test(`${lang}: the page opens with a prompt for the original Brix and no errors`, () => {
      const v = computeRefractometerView({}, { touched: new Set(), lang });
      assert.deepEqual(v.errors, {});
      assert.equal(v.hasResult, false);
      assert.equal(v.prompt, PROMPT_FILL[lang]);
    });
  }

  test('a final Brix typed before the original still asks for the original, with no error', () => {
    const v = computeRefractometerView({ finalBrix: '6.5' }, { touched: ['finalBrix'] });
    assert.deepEqual(v.errors, {});
    assert.equal(v.prompt, PROMPT_FILL.en);
  });

  test('a touched empty original Brix gets its "Enter" message', () => {
    assert.deepEqual(computeRefractometerView({ originalBrix: '' }, { touched: ['originalBrix'] }).errors, { originalBrix: MSG.originalEmpty });
    assert.deepEqual(computeRefractometerView({ originalBrix: '' }, { touched: ['originalBrix'], lang: 'th' }).errors, { originalBrix: TH_MSG.originalEmpty });
  });

  test('an untouched empty original next to a real error gives the "fix the marked fields" prompt', () => {
    const v = computeRefractometerView({ originalBrix: '', correctionFactor: '3' }, { touched: ['correctionFactor'] });
    assert.deepEqual(v.errors, { correctionFactor: MSG.factorRange });
    assert.equal(v.prompt, TEXT.en.promptFix);
  });

  test('computeRefractometerView does not change its input and gives the same output twice', () => {
    const raw = { ...GOOD };
    assert.deepEqual(computeRefractometerView(raw), computeRefractometerView(raw));
    assert.deepEqual(raw, GOOD);
  });

  test('a lang other than "th" gives the English view', () => {
    assert.deepEqual(view({}, { lang: 'fr' }), view({}));
  });
});

describe('refractometer page: the screen-reader line (T33)', () => {
  for (const lang of LANGS) {
    test(`${lang}: before fermentation it reads the starting gravity; with a final reading all four figures`, () => {
      assert.equal(refractometerAnnouncement(view({ finalBrix: '' }, { lang }), null, lang), announceOg(lang, '1.0485'));
      assert.equal(refractometerAnnouncement(view({}, { lang }), null, lang), announceAll(lang, '1.0485', '1.0125', '4.72', '74.2'));
      assert.equal(fill(TEXT[lang].refractometer.announceOg, { og: '1.0484' }), announceOg(lang, '1.0484'));
    });
  }

  test('new errors are read word for word, in page order; errors already read are not read again', () => {
    const before = view();
    const bad = view({ originalBrix: '1.050', correctionFactor: '2' });
    assert.equal(refractometerAnnouncement(bad, before), `${MSG.gravity} ${MSG.factorRange}`);
    assert.equal(refractometerAnnouncement(bad, bad), '');
    const one = view({ correctionFactor: '2' });
    assert.equal(refractometerAnnouncement(view({ finalBrix: 'x', correctionFactor: '2' }), one), MSG.finalNotNumber);
  });

  test('fixing one marked field while another stays marked reads the "fix the marked fields" prompt', () => {
    const bad = view({ originalBrix: '1.050', correctionFactor: '2' });
    assert.equal(refractometerAnnouncement(view({ correctionFactor: '2' }), bad), TEXT.en.promptFix);
    assert.equal(refractometerAnnouncement(view({ correctionFactor: '2' }, { lang: 'th' }), view({ originalBrix: '1.050', correctionFactor: '2' }, { lang: 'th' }), 'th'), TEXT.th.promptFix);
  });

  test('with no result and nothing marked, the prompt is read', () => {
    assert.equal(refractometerAnnouncement(computeRefractometerView({}, { touched: [] })), PROMPT_FILL.en);
  });
});

// The ABV page's two notes (T36), filled in as abv-page.js fills them.
const lowNote = (lang) => fill(TEXT[lang].abv.notes.lowAttenuation, { percent: 50 });
const highNote = (lang) => fill(TEXT[lang].abv.notes.highAttenuation, { percent: 100 });

// [original Brix, final Brix, attenuation shown, note], all at 1.04.
// Worked out with refractometer.js; the unrounded figure is in the comment
// where it sits on the other side of a bound from the figure shown.
const NOTE_CASES = [
  ['12.5', '12.5', '15.8', 'low'], // equal readings: not fermented yet
  ['12.5', '11', '37.5', 'low'],
  ['12.5', '10', '48.4', 'low'],
  ['6.5', '4.32', '49.9', 'low'],
  ['6.0', '3.89', '50.0', null], // 49.97 % shows as 50.0: no note
  ['7.0', '4.76', '50.0', null], // 50.04 %
  ['12.5', '6.5', '74.2', null],
  ['15', '7.5', '77.6', null],
  ['7.5', '2.35', '100.0', null], // 99.97 %
  ['6.0', '1.97', '100.0', null], // 100.02 % shows as 100.0: no note
  ['6.5', '2.10', '100.1', 'high'],
  ['12.5', '1.5', '125.5', 'high'],
  ['12.5', '0.7', '140.3', 'high'],
];

describe('refractometer page: the "check your readings" notes for odd results (T36)', () => {
  test('the bounds are the ABV page\'s: below 50 % and above 100 %', () => {
    assert.equal(LOW_ATTENUATION_PERCENT, 50);
    assert.equal(HIGH_ATTENUATION_PERCENT, 100);
    assert.equal(LOW_ATTENUATION_PERCENT, ABV_LOW_ATTENUATION_PERCENT);
    assert.equal(HIGH_ATTENUATION_PERCENT, ABV_HIGH_ATTENUATION_PERCENT);
  });

  for (const lang of LANGS) {
    for (const [originalBrix, finalBrix, shown, kind] of NOTE_CASES) {
      test(`${lang}: ${originalBrix} / ${finalBrix} Brix shows ${shown} % and ${kind ? `the ${kind} note` : 'no note'}`, () => {
        const v = view({ originalBrix, finalBrix }, { lang });
        assert.deepEqual(v.errors, {});
        assert.equal(v.attenuationText, shown);
        assert.deepEqual(v.notes, kind === 'low' ? [lowNote(lang)] : kind === 'high' ? [highNote(lang)] : []);
      });
    }
  }

  test('the note follows the figure shown, not the unrounded one, at both bounds', () => {
    const at = (originalBrix, finalBrix) => view({ originalBrix, finalBrix });
    assert.ok(at('6.0', '3.89').result.attenuationPercent < 50, 'below 50 before rounding');
    assert.deepEqual(at('6.0', '3.89').notes, [], 'shown as 50.0: no note');
    assert.ok(at('6.0', '1.97').result.attenuationPercent > 100, 'above 100 before rounding');
    assert.deepEqual(at('6.0', '1.97').notes, [], 'shown as 100.0: no note');
  });

  test('the notes are the ABV page\'s words from i18n.js, word for word, in English and Thai', () => {
    assert.equal(lowNote('en'), 'Attenuation is below 50 %, low for most beers. Check your readings. If they are right, fermentation may not have finished.');
    assert.equal(highNote('en'), 'Attenuation is above 100 %: the final gravity is below 1.000. Very dry beers can get there, but check your readings.');
    assert.equal(lowNote('th'), 'ค่าการย่อยน้ำตาลต่ำกว่า 50 % ซึ่งต่ำสำหรับเบียร์ส่วนใหญ่ ลองตรวจค่าที่วัดอีกครั้ง ถ้าค่าถูกต้อง การหมักอาจยังไม่จบ');
    assert.equal(highNote('th'), 'ค่าการย่อยน้ำตาลเกิน 100 % แปลว่าค่า FG ต่ำกว่า 1.000 เบียร์ที่แห้งมากเป็นแบบนี้ได้ แต่ลองตรวจค่าที่วัดอีกครั้ง');
    // They fit this page as they are: neither names the hydrometer.
    for (const lang of LANGS) {
      for (const note of [lowNote(lang), highNote(lang)]) assert.doesNotMatch(note, /hydrometer|ไฮโดรมิเตอร์/i, note);
    }
    for (const lang of LANGS) assert.equal(TEXT[lang].refractometer.notes, undefined, `${lang}: no second copy under refractometer`);
  });

  test('before fermentation (no final Brix) no note shows, whatever the original and the factor', () => {
    for (const lang of LANGS) {
      for (const k of ['1.00', '1.04', '1.10']) {
        for (let o = 0.5; o <= 40; o += 0.5) {
          for (const finalBrix of ['', '   ']) {
            const v = computeRefractometerView({ originalBrix: String(o), finalBrix, correctionFactor: k }, { lang });
            if (!v.hasResult) continue; // e.g. 1.0: the gravity look-alike hint
            assert.equal(v.hasFinal, false);
            assert.deepEqual(v.notes, [], `${lang} ${o} at ${k}`);
          }
        }
      }
    }
  });

  test('no figures, no note: errors, the opening prompt and the cubic\'s guards', () => {
    for (const lang of LANGS) {
      for (const [, , input] of ERROR_CASES) assert.deepEqual(view(input, { lang }).notes, [], `${lang} ${JSON.stringify(input)}`);
      assert.deepEqual(computeRefractometerView({}, { touched: [], lang }).notes, []);
      // 12.5 / 0.6 would be far above 100 %, but the final gravity is below 0.980: an error, not a note.
      assert.deepEqual(view({ finalBrix: '0.6' }, { lang }).notes, []);
    }
  });

  test('every 0.25 Brix pair at 1.00, 1.04 and 1.10: one note at most, and it follows the attenuation shown', () => {
    for (const lang of LANGS) {
      for (const k of ['1.00', '1.04', '1.10']) {
        for (let o = 1.5; o <= 40; o += 0.5) {
          for (let f = 0; f <= o; f += 0.25) {
            const v = computeRefractometerView({ originalBrix: String(o), finalBrix: String(f), correctionFactor: k }, { lang });
            const label = `${lang} ${o} / ${f} at ${k}`;
            if (!v.hasFinal) {
              assert.deepEqual(v.notes, [], label);
              continue;
            }
            const shown = Number(v.attenuationText);
            const want = shown < 50 ? [lowNote(lang)] : shown > 100 ? [highNote(lang)] : [];
            assert.deepEqual(v.notes, want, `${label}: ${v.attenuationText} %`);
          }
        }
      }
    }
  });
});

describe('refractometer page: the screen-reader line mentions a note once, when it appears (T36)', () => {
  for (const lang of LANGS) {
    const odd = view({ finalBrix: '0.7' }, { lang });
    const odder = view({ finalBrix: '0.8' }, { lang });
    const usual = view({}, { lang });
    const low = view({ finalBrix: '10' }, { lang });
    const oddLine = announceAll(lang, '1.0485', '0.9805', '8.92', '140.3');

    test(`${lang}: the note follows the four figures when it first shows`, () => {
      assert.equal(refractometerAnnouncement(odd, usual, lang), `${oddLine} ${highNote(lang)}`);
      assert.equal(refractometerAnnouncement(odd, null, lang), `${oddLine} ${highNote(lang)}`, 'the first line too');
      assert.equal(refractometerAnnouncement(odd, view({ finalBrix: '' }, { lang }), lang), `${oddLine} ${highNote(lang)}`, 'after the starting gravity alone');
      assert.equal(refractometerAnnouncement(low, usual, lang), `${announceAll(lang, '1.0485', '1.0250', '3.08', '48.4')} ${lowNote(lang)}`);
    });

    test(`${lang}: while the note stays, only the figures are read again`, () => {
      assert.equal(refractometerAnnouncement(odder, odd, lang), announceAll(lang, '1.0485', '0.9815', '8.79', '138.3'));
      assert.equal(refractometerAnnouncement(odd, odd, lang), oddLine, 'same view: the figures, no note (the page skips a line that is already there)');
    });

    test(`${lang}: a note that went away is read again when it comes back, and a different note is read`, () => {
      assert.equal(refractometerAnnouncement(usual, odd, lang), announceAll(lang, '1.0485', '1.0125', '4.72', '74.2'));
      assert.equal(refractometerAnnouncement(odd, usual, lang), `${oddLine} ${highNote(lang)}`);
      assert.equal(refractometerAnnouncement(odd, low, lang), `${oddLine} ${highNote(lang)}`, 'low to high');
    });

    test(`${lang}: before fermentation and with an error, no note is read`, () => {
      assert.equal(refractometerAnnouncement(view({ finalBrix: '' }, { lang }), odd, lang), announceOg(lang, '1.0485'));
      assert.equal(refractometerAnnouncement(view({ finalBrix: '13' }, { lang }), odd, lang), msg(lang, 'aboveOriginal'));
    });
  }
});

describe('refractometer page: nothing stored, nothing sent (T33)', () => {
  // Comments say "Nothing is stored and nothing is sent", so leave them out.
  const code = PAGE_JS.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');

  test('refractometer-page.js imports only refractometer.js and i18n.js, from the site itself', () => {
    const imports = [...code.matchAll(/\bimport\b[^'"]*['"]([^'"]+)['"]/g)].map((m) => m[1]).sort();
    assert.deepEqual(imports, ['./i18n.js', './refractometer.js']);
    assert.doesNotMatch(code, /\bimport\s*\(/, 'no dynamic import');
  });

  test('refractometer-page.js uses no storage, cookies, network or address changes', () => {
    for (const api of [/localStorage/, /sessionStorage/, /indexedDB/, /document\.cookie/, /\bcaches\b/, /\bfetch\s*\(/, /XMLHttpRequest/, /sendBeacon/, /WebSocket/, /EventSource/, /serviceWorker/, /\b(pushState|replaceState)\b/, /location\s*(\.\s*\w+\s*)?=(?!=)/, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/]) {
      assert.doesNotMatch(code, api);
    }
  });

  test('both refractometer pages have no form, so nothing can be submitted', () => {
    for (const lang of LANGS) assert.doesNotMatch(PAGE_HTML[lang], /<form\b/i, lang);
  });
});

// ==========================================================================
// Part 2: the DOM wiring, run against a stand-in DOM (as in keg-page.test.js)
// ==========================================================================

class FakeElement {
  constructor(doc, tagName, attrs = {}) {
    this.ownerDocument = doc;
    this.tagName = tagName.toUpperCase();
    this.attrs = new Map(Object.entries(attrs));
    this.id = attrs.id ?? '';
    this.hidden = 'hidden' in attrs;
    this.value = attrs.value ?? '';
    this.textContent = '';
    this.listeners = new Map();
  }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  hasAttribute(name) { return this.attrs.has(name); }
  removeAttribute(name) { this.attrs.delete(name); }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  fire(type) {
    for (const fn of this.listeners.get(type) ?? []) fn({ type, target: this });
  }
}

/** A stand-in window clock: timers run only when the test moves time on. */
function makeClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    setTimeout(fn, ms = 0) {
      const id = nextId++;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    tick(ms) {
      const end = now + ms;
      for (;;) {
        const [due] = [...timers].filter(([, x]) => x.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0]);
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = end;
    },
    pending: () => timers.size,
  };
}

function buildDocument(html) {
  const all = [];
  const byId = new Map();
  const doc = {
    readyState: 'complete',
    defaultView: makeClock(),
    getElementById: (id) => byId.get(id) ?? null,
    addEventListener() {},
  };
  for (const [, tag, attrText = ''] of html.matchAll(/<([a-zA-Z][a-zA-Z0-9]*)(\s[^>]*)?>/g)) {
    const attrs = {};
    for (const [, name, value] of attrText.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*"([^"]*)")?/g)) {
      attrs[name] = value ?? '';
    }
    const el = new FakeElement(doc, tag, attrs);
    all.push(el);
    if (attrs.id) byId.set(attrs.id, el);
  }
  doc.documentElement = all.find((el) => el.tagName === 'HTML') ?? null;
  return doc;
}

let pageCount = 0;

/** Loads a fresh copy of refractometer-page.js with a stand-in document, so initPage() runs. */
async function openPage(lang = 'en') {
  const doc = buildDocument(PAGE_HTML[lang]);
  globalThis.document = doc;
  try {
    pageCount += 1;
    await import(`../docs/js/refractometer-page.js?page=${pageCount}`);
  } finally {
    delete globalThis.document;
  }
  const el = (id) => {
    const found = doc.getElementById(id);
    assert.ok(found, `#${id} is on the page`);
    return found;
  };
  // Track writes to the live region, so a test can see each line read out.
  const announcer = el('result-announce');
  const said = [];
  let text = announcer.textContent;
  Object.defineProperty(announcer, 'textContent', {
    get: () => text,
    set: (v) => { text = v; said.push(v); },
  });
  return {
    el,
    said,
    type(id, value) { el(id).value = value; el(id).fire('input'); },
    leave(id) { el(id).fire('blur'); },
    shown: (id) => !el(id).hidden,
    text: (id) => el(id).textContent,
    wait(ms) { doc.defaultView.tick(ms); },
    pendingTimers: () => doc.defaultView.pending(),
  };
}

const IDS = { originalBrix: 'original-brix', finalBrix: 'final-brix', correctionFactor: 'correction-factor' };
const FINAL_ROWS = ['result-fg', 'result-abv', 'result-attenuation'];

function typeAll(page, values) {
  for (const [key, value] of Object.entries(values)) if (key in IDS) page.type(IDS[key], value);
}

for (const lang of LANGS) {
  const file = lang === 'en' ? 'refractometer.html' : 'th/refractometer.html';
  const t = TEXT[lang];

  describe(`${file}: page wiring (stand-in DOM, T33)`, () => {
    test('the page opens with the factor at 1.04, the prompt, no figures, no errors and nothing read out', async () => {
      const page = await openPage(lang);
      assert.equal(page.el('correction-factor').value, '1.04');
      assert.equal(page.el('original-brix').value, '');
      assert.equal(page.el('final-brix').value, '');
      assert.ok(page.shown('result-prompt'));
      assert.equal(page.text('result-prompt'), PROMPT_FILL[lang]);
      assert.ok(!page.shown('result-values'));
      for (const id of Object.values(IDS)) {
        assert.ok(!page.shown(`${id}-error`), `#${id}-error hidden`);
        assert.equal(page.el(id).getAttribute('aria-invalid'), null);
        assert.equal(page.el(id).getAttribute('aria-describedby'), `${id}-hint`);
      }
      page.wait(ANNOUNCE_DELAY_MS * 3);
      assert.deepEqual(page.said, []);
      assert.equal(page.text('result-announce'), '');
    });

    for (const c of REFERENCE_CASES) {
      const [originalBrix, finalBrix, correctionFactor, og, fg, abv] = c;
      test(`${caseLabel(c)}: OG ${og}${fg ? `, FG ${fg} and ${abv} %` : ' only'} on the page`, async () => {
        const page = await openPage(lang);
        typeAll(page, { originalBrix, finalBrix, correctionFactor });
        assert.ok(!page.shown('result-prompt'));
        assert.ok(page.shown('result-values'));
        assert.ok(page.shown('result-og'));
        assert.equal(page.text('og-value'), og);
        for (const id of FINAL_ROWS) assert.equal(page.shown(id), fg !== null, `#${id}`);
        if (fg !== null) {
          assert.equal(page.text('fg-value'), fg);
          assert.equal(page.text('abv-percent'), abv);
          assert.equal(page.text('attenuation-percent'), computeRefractometerView({ originalBrix, finalBrix, correctionFactor }).attenuationText);
        }
      });
    }

    test('clearing the final Brix hides FG, ABV and attenuation and keeps the starting gravity', async () => {
      const page = await openPage(lang);
      typeAll(page, GOOD);
      for (const id of FINAL_ROWS) assert.ok(page.shown(id), id);
      page.type('final-brix', '');
      for (const id of FINAL_ROWS) assert.ok(!page.shown(id), id);
      assert.ok(page.shown('result-values'));
      assert.equal(page.text('og-value'), '1.0485');
      assert.ok(!page.shown('final-brix-error'), 'a blank final Brix is not an error');
    });

    test('changing the factor updates the figures at once', async () => {
      const page = await openPage(lang);
      page.type('original-brix', '12');
      assert.equal(page.text('og-value'), calculateRefractometer({ originalBrix: '12', correctionFactor: '1.04' }).og.toFixed(4));
      page.type('correction-factor', '1.00');
      assert.equal(page.text('og-value'), '1.0484');
    });

    for (const [field, code, input, key] of ERROR_CASES) {
      test(`${field} ${code} ${JSON.stringify(input)}: the message shows on #${IDS[field]}-error, the field is marked invalid and points to it`, async () => {
        const page = await openPage(lang);
        typeAll(page, { ...GOOD, ...input });
        for (const id of Object.values(IDS)) page.leave(id);
        const id = IDS[field];
        assert.ok(page.shown(`${id}-error`), `#${id}-error shown`);
        assert.equal(page.text(`${id}-error`), msg(lang, key));
        assert.equal(page.el(id).getAttribute('aria-invalid'), 'true');
        assert.equal(page.el(id).getAttribute('aria-describedby'), `${id}-hint ${id}-error`);
        for (const other of Object.values(IDS).filter((x) => x !== id)) {
          assert.ok(!page.shown(`${other}-error`), `#${other}-error stays hidden`);
          assert.equal(page.el(other).getAttribute('aria-invalid'), null, other);
        }
        assert.ok(!page.shown('result-values'), 'no figures');
        assert.equal(page.text('result-prompt'), t.promptFix);
      });
    }

    test('a gravity typed as Brix gets the hint on that field; typing the Brix clears it', async () => {
      const page = await openPage(lang);
      page.type('original-brix', '1.048');
      assert.ok(page.shown('original-brix-error'));
      assert.equal(page.text('original-brix-error'), msg(lang, 'gravity'));
      page.type('original-brix', '12.5');
      assert.ok(!page.shown('original-brix-error'));
      assert.equal(page.el('original-brix').getAttribute('aria-describedby'), 'original-brix-hint');
      page.type('final-brix', '1.012');
      assert.equal(page.text('final-brix-error'), msg(lang, 'gravity'));
      assert.ok(!page.shown('result-values'));
    });

    test('three bad fields at once are marked; fixing them one by one clears each message and brings the figures back', async () => {
      const page = await openPage(lang);
      typeAll(page, { originalBrix: '1.050', finalBrix: 'abc', correctionFactor: '2' });
      for (const id of Object.values(IDS)) assert.ok(page.shown(`${id}-error`), id);
      page.type('original-brix', '15');
      assert.ok(!page.shown('original-brix-error'));
      page.type('final-brix', '7.5');
      assert.ok(!page.shown('final-brix-error'));
      assert.ok(page.shown('correction-factor-error'));
      page.type('correction-factor', '1.04');
      assert.ok(!page.shown('correction-factor-error'));
      assert.equal(page.el('correction-factor').getAttribute('aria-invalid'), null);
      assert.equal(page.text('og-value'), '1.0587');
      assert.equal(page.text('fg-value'), '1.0131');
      assert.equal(page.text('abv-percent'), '5.97');
    });

    test('an empty original Brix gets its message once it is left, not before', async () => {
      const page = await openPage(lang);
      page.type('final-brix', '6.5');
      assert.ok(!page.shown('original-brix-error'));
      assert.equal(page.text('result-prompt'), PROMPT_FILL[lang]);
      page.leave('original-brix');
      assert.ok(page.shown('original-brix-error'));
      assert.equal(page.text('original-brix-error'), msg(lang, 'originalEmpty'));
    });

    test('the screen-reader line comes once, a moment after typing stops, and says only what changed', async () => {
      const page = await openPage(lang);
      page.type('original-brix', '1');
      page.type('original-brix', '12.5');
      page.wait(ANNOUNCE_DELAY_MS - 1);
      assert.deepEqual(page.said, [], 'nothing before the pause is over');
      page.wait(1);
      assert.deepEqual(page.said, [announceOg(lang, '1.0485')]);
      assert.equal(page.pendingTimers(), 0);

      // The same figures again: nothing new is read out.
      page.type('original-brix', '12.50');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.length, 1);

      // A final reading: all four figures.
      page.type('final-brix', '6.5');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.at(-1), announceAll(lang, '1.0485', '1.0125', '4.72', '74.2'));

      // A new error is read word for word.
      page.type('final-brix', '0.6');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.at(-1), msg(lang, 'fgTooLow'));

      page.type('final-brix', '1.010');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.at(-1), msg(lang, 'gravity'));
      assert.equal(page.text('result-announce'), page.said.at(-1));
    });

    test('the figures are painted at once, without waiting for the screen-reader pause', async () => {
      const page = await openPage(lang);
      typeAll(page, { originalBrix: '15', finalBrix: '7.5' });
      assert.equal(page.text('og-value'), '1.0587');
      assert.equal(page.text('fg-value'), '1.0131');
      assert.equal(page.text('abv-percent'), '5.97');
      assert.deepEqual(page.said, []);
    });
  });
}

/** The ids, in order, of the prompt, the note and the figures inside #result. */
const resultOrder = (html) => {
  const result = html.match(/<div id="result">[\s\S]*?id="result-announce"/)?.[0] ?? '';
  return [...result.matchAll(/ id="(result-prompt|note-attenuation|result-values)"/g)].map((m) => m[1]);
};

for (const lang of LANGS) {
  const file = lang === 'en' ? 'refractometer.html' : 'th/refractometer.html';
  const t = TEXT[lang];
  const oddLine = announceAll(lang, '1.0485', '0.9805', '8.92', '140.3');

  describe(`${file}: the attenuation note (T36)`, () => {
    test('the note slot is an empty, hidden note in #result, between the prompt and the figures, as on the ABV page', () => {
      const html = PAGE_HTML[lang];
      const tag = html.match(/<[^>]*\bid="note-attenuation"[^>]*>/)?.[0];
      assert.equal(tag, '<p class="note" id="note-attenuation" hidden>');
      assert.ok(html.includes(`${tag}</p>`), 'starts empty');
      assert.equal((html.match(/id="note-attenuation"/g) ?? []).length, 1);
      assert.deepEqual(resultOrder(html), ['result-prompt', 'note-attenuation', 'result-values']);
      assert.deepEqual(resultOrder(read(lang === 'en' ? '../docs/abv.html' : '../docs/th/abv.html')), resultOrder(html), 'the same order as abv.html');
    });

    test('the page opens with the note hidden and empty', async () => {
      const page = await openPage(lang);
      assert.ok(!page.shown('note-attenuation'));
      assert.equal(page.text('note-attenuation'), '');
    });

    test('the note shows with odd figures, in the page\'s language, and hides for usual ones, before fermentation and with an error', async () => {
      const page = await openPage(lang);
      page.type('original-brix', '12.5');
      assert.ok(page.shown('result-values'));
      assert.ok(!page.shown('note-attenuation'), 'before fermentation: no note');

      page.type('final-brix', '0.7');
      assert.ok(page.shown('note-attenuation'));
      assert.equal(page.text('note-attenuation'), highNote(lang));
      assert.equal(page.text('attenuation-percent'), '140.3');

      page.type('final-brix', '6.5');
      assert.ok(!page.shown('note-attenuation'), '74.2 %: no note');

      page.type('final-brix', '10');
      assert.ok(page.shown('note-attenuation'));
      assert.equal(page.text('note-attenuation'), lowNote(lang));

      page.type('final-brix', '');
      assert.ok(!page.shown('note-attenuation'), 'final Brix cleared: no note');
      assert.ok(page.shown('result-values'), 'the starting gravity stays');
      for (const id of FINAL_ROWS) assert.ok(!page.shown(id), id);

      page.type('final-brix', '10');
      page.type('final-brix', '13');
      assert.ok(!page.shown('note-attenuation'), 'hidden with an error');
      assert.ok(!page.shown('result-values'));

      page.type('final-brix', '0.6');
      assert.ok(!page.shown('note-attenuation'), 'hidden with the "below 0.980" error');
    });

    test('the note is painted at once, without waiting for the screen-reader pause', async () => {
      const page = await openPage(lang);
      typeAll(page, { originalBrix: '12.5', finalBrix: '0.7' });
      assert.ok(page.shown('note-attenuation'));
      assert.deepEqual(page.said, []);
    });

    test('the screen-reader line mentions the note once, when it appears, not on every key', async () => {
      const page = await openPage(lang);
      page.type('original-brix', '12.5');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.deepEqual(page.said, [announceOg(lang, '1.0485')], 'before fermentation: no note');

      // Typed key by key: one line once typing stops, with the note after the figures.
      for (const value of ['0', '0.', '0.7']) page.type('final-brix', value);
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.length, 2);
      assert.equal(page.said[1], `${oddLine} ${highNote(lang)}`);

      // Still odd: the new figures, and the note is not read again.
      page.type('final-brix', '0.8');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.at(-1), announceAll(lang, '1.0485', '0.9815', '8.79', '138.3'));

      // Back to a usual beer, then odd again: the note comes back, so it is read again.
      page.type('final-brix', '6.5');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.at(-1), announceAll(lang, '1.0485', '1.0125', '4.72', '74.2'));
      page.type('final-brix', '0.7');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.at(-1), `${oddLine} ${highNote(lang)}`);

      assert.equal(page.said.filter((line) => line.includes(highNote(lang))).length, 2, 'once each time it appeared');
      assert.equal(page.said.length, 5, 'one line per pause');
      assert.equal(page.text('result-announce'), page.said.at(-1));
    });

    test('clearing the final Brix after an odd reading hides the note and reads only the starting gravity', async () => {
      const page = await openPage(lang);
      typeAll(page, { originalBrix: '12.5', finalBrix: '10' });
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.at(-1), `${announceAll(lang, '1.0485', '1.0250', '3.08', '48.4')} ${lowNote(lang)}`);
      page.type('final-brix', '');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.ok(!page.shown('note-attenuation'));
      assert.equal(page.said.at(-1), announceOg(lang, '1.0485'));
    });

    test('if working out the view fails, the note is hidden with the figures before the error goes on', async () => {
      const page = await openPage(lang);
      typeAll(page, { originalBrix: '12.5', finalBrix: '0.7' });
      assert.ok(page.shown('result-values') && page.shown('note-attenuation'), 'figures and note shown before');
      // A field the page can't read stands in for a bug anywhere in the wiring (as in calculator.test.js).
      Object.defineProperty(page.el('correction-factor'), 'value', { get() { throw new Error('test: field unreadable'); }, configurable: true });
      assert.throws(() => page.el('original-brix').fire('input'), /field unreadable/);
      assert.ok(!page.shown('result-values'), 'figures hidden');
      assert.ok(!page.shown('note-attenuation'), 'note hidden');
      assert.equal(page.text('result-prompt'), t.promptCheck);
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.at(-1), t.promptCheck);
    });
  });
}

// ==========================================================================
// Part 3: THAI.md pairs each piece of Thai on the page with its English
// ==========================================================================

/**
 * The text of a page in document order: text between tags (a visually hidden
 * span counts as part of the text around it, as a screen reader reads it),
 * then the content, aria-label and alt attributes. As in abv-t28-tester.test.js.
 */
function pieces(html) {
  const body = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<span class="visually-hidden">([^<]*)<\/span>/g, '$1');
  const text = body.split(/<[^>]*>/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const attrs = [...html.matchAll(/\s(?:content|aria-label|alt)="([^"]*)"/g)].map((m) => m[1]);
  return [...text, ...attrs];
}

/** Every table row in THAI.md, as [English, Thai]. */
const THAI_ROWS = THAI_MD.split('\n')
  .filter((l) => l.startsWith('| ') && l.endsWith(' |') && !l.startsWith('| English |') && !l.startsWith('|---'))
  .map((l) => l.slice(2, -2).split(' | '))
  .filter((cells) => cells.length === 2);

/** A THAI.md row with exactly this Thai, whose English is (or names) this English. */
const paired = (en, th) => THAI_ROWS.some(([e, t]) => t === th && (e === en || e.includes(en)));

describe('THAI.md pairs the Thai on the refractometer page and the new ABV line with their English (T33)', () => {
  for (const file of ['refractometer.html', 'abv.html']) {
    test(`th/${file}: every piece of Thai sits on a THAI.md row next to the English from ${file}, in the same place`, () => {
      const en = pieces(read(`../docs/${file}`));
      const th = pieces(read(`../docs/th/${file}`));
      assert.equal(th.length, en.length, 'the same pieces of text, in the same order');
      const unpaired = [];
      th.forEach((t, i) => {
        if (THAI.test(t) && !paired(en[i], t)) unpaired.push(`| ${en[i]} | ${t} |`);
      });
      assert.deepEqual(unpaired, []);
    });
  }

  test('THAI.md has the T33 section, with the refractometer page, the ABV line and the i18n.js words', () => {
    const from = THAI_MD.indexOf('## Added Sun 29 Nov (T33)');
    assert.ok(from >= 0, 'THAI.md has "## Added Sun 29 Nov (T33)"');
    const section = THAI_MD.slice(from);
    for (const heading of [
      '### Refractometer page (`docs/th/refractometer.html`)',
      '### ABV calculator page, the line to the refractometer calculator (`docs/th/abv.html`)',
      '### Text the refractometer calculator writes while you type (`docs/js/i18n.js`)',
    ]) {
      assert.ok(section.includes(heading), heading);
    }
  });

  test('every Thai string under `refractometer` in i18n.js is in the T33 section, next to its English', () => {
    const section = THAI_MD.slice(THAI_MD.indexOf('## Added Sun 29 Nov (T33)'));
    const r = TEXT.th.refractometer;
    const rows = [
      [TEXT.en.refractometer.fieldNames.originalBrix, r.fieldNames.originalBrix],
      [TEXT.en.refractometer.promptFill, r.promptFill],
      [TEXT.en.refractometer.announceOg, r.announceOg],
      [TEXT.en.refractometer.announceResult, r.announceResult],
      ...Object.entries(r.errors).map(([key, th]) => [`(${key})`, th]),
    ];
    for (const [en, th] of rows) assert.ok(section.includes(`| ${en} | ${th} |`), `| ${en} | ${th} |`);
  });
});
