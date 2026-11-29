// Tests for the ABV calculator page wiring (docs/js/abv-page.js), T28.
//
// Part 1 checks computeAbvView(), abvErrorMessage() and abvAnnouncement(),
// the pure functions that decide what the page shows and reads out. Part 2
// runs the real DOM wiring (initPage) against a small stand-in DOM built from
// docs/abv.html and docs/th/abv.html, so what lands on the page is checked
// too. Expected figures come from PROJECT.md ("ABV reference"). Node's
// built-in runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ANNOUNCE_DELAY_MS,
  DEFAULT_VALUES,
  FIELDS,
  HIGH_ATTENUATION_PERCENT,
  LOW_ATTENUATION_PERCENT,
  abvAnnouncement,
  abvErrorMessage,
  computeAbvView,
} from '../docs/js/abv-page.js';
import { AbvInputError, ERROR_CODES, calculateAbv } from '../docs/js/abv.js';
import { TEXT } from '../docs/js/i18n.js';

const ABV_HTML = { en: readFileSync(new URL('../docs/abv.html', import.meta.url), 'utf8'), th: readFileSync(new URL('../docs/th/abv.html', import.meta.url), 'utf8') };
const THAI = /[฀-๿]/;
const LANGS = ['en', 'th'];

// ==========================================================================
// Expected values, from PROJECT.md ("ABV reference")
// ==========================================================================

// "Read at" is one temperature for both readings in cases 1 to 5; case 6
// reads OG at 30 °C and FG at 20 °C. The page has a field for each.
const REFERENCE_CASES = [
  { og: '1.050', fg: '1.010', ogTempC: '20', fgTempC: '20', correctedOg: 1.05, correctedFg: 1.01, abv: 5.25, att: 80.0 },
  { og: '1.065', fg: '1.012', ogTempC: '20', fgTempC: '20', correctedOg: 1.065, correctedFg: 1.012, abv: 6.96, att: 81.5 },
  { og: '1.080', fg: '1.016', ogTempC: '20', fgTempC: '20', correctedOg: 1.08, correctedFg: 1.016, abv: 8.4, att: 80.0 },
  { og: '1.050', fg: '1.010', ogTempC: '30', fgTempC: '30', correctedOg: 1.0526, correctedFg: 1.0125, abv: 5.26, att: 76.2 },
  { og: '1.060', fg: '1.012', ogTempC: '15.6', fgTempC: '15.6', correctedOg: 1.0592, correctedFg: 1.0112, abv: 6.3, att: 81.0 },
  { og: '1.050', fg: '1.010', ogTempC: '30', fgTempC: '20', correctedOg: 1.0526, correctedFg: 1.01, abv: 5.59, att: 81.0 },
];
const TOL = { gravity: 0.0005, abv: 0.05, att: 0.1 };
const label = (c) => `OG ${c.og} at ${c.ogTempC} °C, FG ${c.fg} at ${c.fgTempC} °C`;

// English messages, from abv.js.
const MSG = {
  ogEmpty: 'Enter the starting gravity, like 1.050.',
  fgEmpty: 'Enter the final gravity, like 1.010.',
  ogNotNumber: 'Starting gravity must be a number, like 1.050.',
  fgNotNumber: 'Final gravity must be a number, like 1.010.',
  ogPoints: 'Write gravity as 1.050, not 1050.',
  fgPoints: 'Write gravity as 1.010, not 1010.',
  ogRange: 'Starting gravity must be more than 1.000 and at most 1.200.',
  fgRange: 'Final gravity must be between 0.980 and 1.200.',
  ogTooLow: 'Starting gravity must be more than 1.000 after the temperature correction.',
  aboveOg: "Final gravity can't be higher than the starting gravity.",
  aboveOgCorrected: 'After the temperature correction, the final gravity is higher than the starting gravity (1.0081). Check both readings and their temperatures.',
  ogTempNotNumber: 'OG sample temperature must be a number.',
  ogTempRange: 'OG sample temperature must be between 0 and 40 °C.',
  fgTempNotNumber: 'FG sample temperature must be a number.',
  fgTempRange: 'FG sample temperature must be between 0 and 40 °C.',
  calNotNumber: 'Calibration temperature must be a number.',
  calRange: 'Calibration temperature must be between 0 and 40 °C.',
};

// Thai messages, worked out from THAI.md's rows and the error's values.
const TH_MSG = {
  ogEmpty: 'ใส่ค่า OG เช่น 1.050',
  ogPoints: 'เขียนค่าเป็น 1.050 ไม่ใช่ 1050',
  ogRange: 'ค่า OG ต้องมากกว่า 1.000 และไม่เกิน 1.200',
  ogTooLow: 'หลังปรับตามอุณหภูมิแล้ว ค่า OG ต้องมากกว่า 1.000',
  fgRange: 'ค่า FG ต้องอยู่ระหว่าง 0.980 ถึง 1.200',
  aboveOg: 'ค่า FG ต้องไม่สูงกว่าค่า OG',
  aboveOgCorrected: 'หลังปรับตามอุณหภูมิแล้ว ค่า FG สูงกว่าค่า OG (1.0081) ลองตรวจค่าที่วัดและอุณหภูมิอีกครั้ง',
  ogTempRange: 'อุณหภูมิตอนวัด OG ต้องอยู่ระหว่าง 0 ถึง 40 °C',
  calNotNumber: 'อุณหภูมิสอบเทียบต้องเป็นตัวเลข',
};

const GOOD = { og: '1.050', fg: '1.010', ogTempC: '', fgTempC: '', calibrationTempC: '20' };

// One input for every error a page field can get: [field, code, input, English, Thai or null].
const ERROR_CASES = [
  ['og', 'empty', { og: '' }, MSG.ogEmpty, TH_MSG.ogEmpty],
  ['og', 'not-number', { og: 'abc' }, MSG.ogNotNumber, 'ค่า OG ต้องเป็นตัวเลข เช่น 1.050'],
  ['og', 'points', { og: '1050' }, MSG.ogPoints, TH_MSG.ogPoints],
  ['og', 'out-of-range', { og: '1.000' }, MSG.ogRange, TH_MSG.ogRange],
  ['og', 'corrected-too-low', { og: '1.005', fg: '1.000', ogTempC: '0', calibrationTempC: '40' }, MSG.ogTooLow, TH_MSG.ogTooLow],
  ['fg', 'empty', { fg: '' }, MSG.fgEmpty, 'ใส่ค่า FG เช่น 1.010'],
  ['fg', 'not-number', { fg: 'x' }, MSG.fgNotNumber, 'ค่า FG ต้องเป็นตัวเลข เช่น 1.010'],
  ['fg', 'points', { fg: '1010' }, MSG.fgPoints, 'เขียนค่าเป็น 1.010 ไม่ใช่ 1010'],
  ['fg', 'out-of-range', { fg: '0.970' }, MSG.fgRange, TH_MSG.fgRange],
  ['fg', 'above-og', { fg: '1.060' }, MSG.aboveOg, TH_MSG.aboveOg],
  ['fg', 'above-og', { og: '1.010', fg: '1.010', ogTempC: '0', fgTempC: '40' }, MSG.aboveOgCorrected, TH_MSG.aboveOgCorrected],
  ['ogTempC', 'not-number', { ogTempC: 'warm' }, MSG.ogTempNotNumber, 'อุณหภูมิตอนวัด OG ต้องเป็นตัวเลข'],
  ['ogTempC', 'out-of-range', { ogTempC: '45' }, MSG.ogTempRange, TH_MSG.ogTempRange],
  ['fgTempC', 'not-number', { fgTempC: '2e1' }, MSG.fgTempNotNumber, 'อุณหภูมิตอนวัด FG ต้องเป็นตัวเลข'],
  ['fgTempC', 'out-of-range', { fgTempC: '-1' }, MSG.fgTempRange, 'อุณหภูมิตอนวัด FG ต้องอยู่ระหว่าง 0 ถึง 40 °C'],
  ['calibrationTempC', 'not-number', { calibrationTempC: '20,5' }, MSG.calNotNumber, TH_MSG.calNotNumber],
  ['calibrationTempC', 'out-of-range', { calibrationTempC: '41' }, MSG.calRange, 'อุณหภูมิสอบเทียบต้องอยู่ระหว่าง 0 ถึง 40 °C'],
];

const view = (overrides = {}, options) => computeAbvView({ ...GOOD, ...overrides }, options);

function near(text, expected, tolerance, what) {
  assert.match(text, /^\d+\.\d+$/, `${what} "${text}" is plain digits`);
  assert.ok(Math.abs(Number(text) - expected) <= tolerance, `${what}: expected ${expected} ± ${tolerance}, got ${text}`);
}

/** The corrected readings in the corrected line, as numbers: [og, fg]. */
const correctedFigures = (line) => (line.match(/\d\.\d{4}/g) ?? []).map(Number);

// ==========================================================================
// Part 1: what the page shows (pure)
// ==========================================================================

describe('ABV page: the six PROJECT.md reference cases (T28)', () => {
  for (const lang of LANGS) {
    for (const c of REFERENCE_CASES) {
      test(`${lang}: ${label(c)} shows ${c.abv.toFixed(2)} % ABV, ${c.att.toFixed(1)} % attenuation and ${c.correctedOg.toFixed(4)} / ${c.correctedFg.toFixed(4)}`, () => {
        const v = view({ og: c.og, fg: c.fg, ogTempC: c.ogTempC, fgTempC: c.fgTempC }, { lang });
        assert.equal(v.hasResult, true);
        assert.deepEqual(v.errors, {});
        assert.equal(v.prompt, '');
        near(v.abvText, c.abv, TOL.abv, 'ABV');
        assert.match(v.abvText, /^\d+\.\d{2}$/, 'ABV has 2 decimals');
        near(v.attenuationText, c.att, TOL.att, 'attenuation');
        assert.match(v.attenuationText, /^\d+\.\d$/, 'attenuation has 1 decimal');
        const [og, fg] = correctedFigures(v.correctedText);
        assert.ok(Math.abs(og - c.correctedOg) <= TOL.gravity, `corrected OG in "${v.correctedText}"`);
        assert.ok(Math.abs(fg - c.correctedFg) <= TOL.gravity, `corrected FG in "${v.correctedText}"`);
        assert.deepEqual(v.notes, []);
      });
    }
  }

  test('the figures are calculateAbv()\'s, rounded with toFixed: 2 decimals for ABV, 1 for attenuation, 4 for the readings', () => {
    for (const c of REFERENCE_CASES) {
      const r = calculateAbv({ og: c.og, fg: c.fg, ogTempC: c.ogTempC, fgTempC: c.fgTempC, calibrationTempC: '20' });
      const v = view({ og: c.og, fg: c.fg, ogTempC: c.ogTempC, fgTempC: c.fgTempC });
      assert.equal(v.abvText, r.abvPercent.toFixed(2));
      assert.equal(v.attenuationText, r.attenuationPercent.toFixed(1));
      assert.equal(v.correctedText, `Corrected for temperature: OG ${r.correctedOg.toFixed(4)}, FG ${r.correctedFg.toFixed(4)}.`);
      assert.deepEqual(v.result, r);
    }
  });

  test('the first three cases with no temperatures give the same figures, and no corrected line', () => {
    for (const c of REFERENCE_CASES.slice(0, 3)) {
      const v = view({ og: c.og, fg: c.fg });
      near(v.abvText, c.abv, TOL.abv, 'ABV');
      near(v.attenuationText, c.att, TOL.att, 'attenuation');
      assert.equal(v.correctedText, '');
    }
  });
});

describe('ABV page: figures (T28)', () => {
  test('a temperature for only one reading still shows the corrected line, with the other reading as typed', () => {
    assert.equal(view({ ogTempC: '30' }).correctedText, `Corrected for temperature: OG ${calculateAbv({ og: '1.050', fg: '1.010', ogTempC: '30' }).correctedOg.toFixed(4)}, FG 1.0100.`);
    assert.equal(view({ fgTempC: '20' }, { lang: 'th' }).correctedText, 'ค่าที่ปรับตามอุณหภูมิแล้ว: OG 1.0500 FG 1.0100');
  });

  test('tiny figures show as plain digits, never in exponent form', () => {
    const v = view({ og: '1.000000001', fg: '1.000000000' });
    assert.equal(v.abvText, '0.00');
    assert.equal(v.attenuationText, '100.0');
    const w = view({ og: '1.0000001', fg: '1.0000001', ogTempC: '20' });
    assert.equal(w.abvText, '0.00');
    assert.equal(w.correctedText, 'Corrected for temperature: OG 1.0000, FG 1.0000.');
    for (const x of [v, w]) assert.doesNotMatch(`${x.abvText} ${x.attenuationText} ${x.correctedText}`, /\de|e[+-]?\d/i);
  });

  test('a huge attenuation (OG just over 1.000) shows as plain digits too', () => {
    const v = view({ og: '1.0000000001', fg: '0.980' });
    assert.equal(v.hasResult, true);
    assert.match(v.attenuationText, /^\d+\.\d$/);
  });

  test('equal readings show 0.00 % and 0.0 %, with no minus sign', () => {
    const v = view({ og: '1.050', fg: '1.050', ogTempC: '25', fgTempC: '25' });
    assert.equal(v.abvText, '0.00');
    assert.equal(v.attenuationText, '0.0');
  });

  test('the calibration field opens at 20, and left blank it means 20 °C', () => {
    assert.equal(DEFAULT_VALUES.calibrationTempC, '20');
    assert.deepEqual(view({ ogTempC: '30', calibrationTempC: '' }), view({ ogTempC: '30', calibrationTempC: '20' }));
  });

  test('computeAbvView does not change its input and gives the same output twice', () => {
    const raw = { og: '1.050', fg: '1.010', ogTempC: '30' };
    const copy = { ...raw };
    assert.deepEqual(computeAbvView(raw), computeAbvView(raw));
    assert.deepEqual(raw, copy);
  });

  test('a lang other than "th" gives the English view', () => {
    assert.deepEqual(view({}, { lang: 'fr' }), view({}));
  });
});

describe('ABV page: the attenuation note (T28)', () => {
  test(`the bounds are below ${LOW_ATTENUATION_PERCENT} % and above ${HIGH_ATTENUATION_PERCENT} %`, () => {
    assert.equal(LOW_ATTENUATION_PERCENT, 50);
    assert.equal(HIGH_ATTENUATION_PERCENT, 100);
  });

  const CASES = [
    // [og, fg, attenuation shown, note]
    ['1.050', '1.030', '40.0', 'low'],
    ['1.050', '1.050', '0.0', 'low'],
    ['1.050', '1.025', '50.0', null],
    ['1.050', '1.02502', '50.0', null], // 49.96 % shows as 50.0: the note follows the figure shown
    ['1.050', '1.010', '80.0', null],
    ['1.050', '1.000', '100.0', null],
    ['1.050', '0.996', '108.0', 'high'],
    ['1.050', '0.9999', '100.2', 'high'],
  ];

  for (const lang of LANGS) {
    for (const [og, fg, shown, kind] of CASES) {
      test(`${lang}: OG ${og}, FG ${fg} shows ${shown} % and ${kind ? `the ${kind} note` : 'no note'}`, () => {
        const v = view({ og, fg }, { lang });
        assert.equal(v.attenuationText, shown);
        const t = TEXT[lang].abv.notes;
        const expected = kind === 'low'
          ? [t.lowAttenuation.replace('{percent}', '50')]
          : kind === 'high' ? [t.highAttenuation.replace('{percent}', '100')] : [];
        assert.deepEqual(v.notes, expected);
      });
    }
  }

  test('the notes say "check your readings", plainly, in English', () => {
    const low = view({ fg: '1.030' }).notes[0];
    const high = view({ fg: '0.996' }).notes[0];
    assert.equal(low, 'Attenuation is below 50 %, low for most beers. Check your readings. If they are right, fermentation may not have finished.');
    assert.equal(high, 'Attenuation is above 100 %: the final gravity is below 1.000. Very dry beers can get there, but check your readings.');
    for (const note of [low, high]) assert.doesNotMatch(note, /!|danger|warning|unsafe/i);
  });

  test('the notes are Thai on the Thai page, with the bounds filled in', () => {
    assert.equal(view({ fg: '1.030' }, { lang: 'th' }).notes[0], 'ค่าการย่อยน้ำตาลต่ำกว่า 50 % ซึ่งต่ำสำหรับเบียร์ส่วนใหญ่ ลองตรวจค่าที่วัดอีกครั้ง ถ้าค่าถูกต้อง การหมักอาจยังไม่จบ');
    assert.equal(view({ fg: '0.996' }, { lang: 'th' }).notes[0], 'ค่าการย่อยน้ำตาลเกิน 100 % แปลว่าค่า FG ต่ำกว่า 1.000 เบียร์ที่แห้งมากเป็นแบบนี้ได้ แต่ลองตรวจค่าที่วัดอีกครั้ง');
  });

  test('no result, no note', () => {
    assert.deepEqual(view({ fg: '1.060' }).notes, []);
  });
});

describe('ABV page: one error message on each bad field (T28)', () => {
  for (const [field, code, input, en, th] of ERROR_CASES) {
    test(`${field} ${code} ${JSON.stringify(input)}: "${en}" on ${field}, no figures`, () => {
      const v = view(input);
      assert.deepEqual(v.errors, { [field]: en });
      assert.equal(v.hasResult, false);
      assert.equal(v.abvText, '');
      assert.equal(v.attenuationText, '');
      assert.equal(v.correctedText, '');
      assert.deepEqual(v.notes, []);
      assert.equal(v.prompt, 'Fix the marked fields to see the result.');
      const vt = view(input, { lang: 'th' });
      assert.deepEqual(Object.keys(vt.errors), [field]);
      assert.match(vt.errors[field], THAI);
      assert.notEqual(vt.errors[field], TEXT.th.errorFallback, 'not the catch-all');
      assert.doesNotMatch(vt.errors[field], /[{}]/);
      if (th) assert.equal(vt.errors[field], th);
      assert.equal(vt.prompt, TEXT.th.promptFix);
    });
  }

  test('every code a page field can get is in the list above', () => {
    assert.deepEqual([...new Set(ERROR_CASES.map(([, code]) => code))].sort(), [...ERROR_CODES].sort());
  });

  test('every bad field at once gets its own message, in page order', () => {
    const v = view({ og: '1050', ogTempC: '45', fg: 'abc', fgTempC: 'x', calibrationTempC: '-1' });
    assert.deepEqual(Object.keys(v.errors), FIELDS);
    assert.deepEqual(Object.values(v.errors), [MSG.ogPoints, MSG.ogTempRange, MSG.fgNotNumber, MSG.fgTempNotNumber, MSG.calRange]);
    assert.equal(v.hasResult, false);
  });

  test('a bad OG and an FG above it are not both marked: the FG is only compared with a good OG', () => {
    assert.deepEqual(Object.keys(view({ og: 'x', fg: '1.060' }).errors), ['og']);
  });

  test('a corrected FG above OG shows only when no other field is marked', () => {
    // OG 'x' is swapped for 1.200; FG 1.195 at 40 °C against 1.200 at 0 °C would look "above".
    assert.deepEqual(view({ og: 'x', ogTempC: '0', fg: '1.195', fgTempC: '40' }).errors, { og: MSG.ogNotNumber });
    assert.deepEqual(view({ og: '1.010', ogTempC: 'x', fg: '1.009', fgTempC: '30' }).errors, { ogTempC: MSG.ogTempNotNumber });
    assert.deepEqual(view({ og: '1.010', ogTempC: '0', fg: '1.010', fgTempC: '40', calibrationTempC: '41' }).errors, { calibrationTempC: MSG.calRange });
    // Fixed: the corrected FG above OG shows on its own.
    assert.deepEqual(view({ og: '1.010', ogTempC: '0', fg: '1.010', fgTempC: '40' }).errors, { fg: MSG.aboveOgCorrected });
  });

  test('the Thai messages are built from the error\'s code and values, not the English words', () => {
    const cases = [
      [new AbvInputError('', 'og', 'points', { gravity: '1.072', points: '1072' }), 'เขียนค่าเป็น 1.072 ไม่ใช่ 1072'],
      [new AbvInputError('', 'fg', 'out-of-range', { min: '0.990', max: '1.100' }), 'ค่า FG ต้องอยู่ระหว่าง 0.990 ถึง 1.100'],
      [new AbvInputError('', 'og', 'corrected-too-low', { min: '1.000' }), TH_MSG.ogTooLow],
      [new AbvInputError('', 'fg', 'above-og', {}), TH_MSG.aboveOg],
      [new AbvInputError('', 'fg', 'above-og', { correctedOg: '1.0081' }), TH_MSG.aboveOgCorrected],
      [new AbvInputError('', 'calibrationTempC', 'out-of-range', { min: '0', max: '40' }), 'อุณหภูมิสอบเทียบต้องอยู่ระหว่าง 0 ถึง 40 °C'],
    ];
    for (const [err, message] of cases) assert.equal(abvErrorMessage(err, 'th'), message);
  });

  test('English keeps abv.js\'s own message; an error with no Thai words gets the Thai catch-all', () => {
    const err = new AbvInputError('Sample temperature must be a number.', 'sampleTempC', 'not-number');
    assert.equal(abvErrorMessage(err), 'Sample temperature must be a number.');
    assert.equal(abvErrorMessage(err, 'en'), 'Sample temperature must be a number.');
    assert.equal(abvErrorMessage(err, 'th'), TEXT.th.errorFallback);
    assert.equal(TEXT.en.abv.errors, null, 'English has no ABV error words of its own');
  });

  test('each Thai ABV error key names a page field and an abv.js code (with ".corrected" only on fg.above-og)', () => {
    for (const key of Object.keys(TEXT.th.abv.errors)) {
      const [field, code, extra] = key.split('.');
      assert.ok(FIELDS.includes(field), key);
      assert.ok(ERROR_CODES.includes(code), key);
      if (extra !== undefined) assert.equal(key, 'fg.above-og.corrected');
    }
  });

  test('every value an error can carry fills a slot in its Thai message', () => {
    for (const [, , input] of ERROR_CASES) {
      const message = view(input, { lang: 'th' });
      for (const text of Object.values(message.errors)) assert.doesNotMatch(text, /[{}]/, text);
    }
  });
});

describe('ABV page: empty fields and the prompt (T28)', () => {
  test('the page opens with a prompt naming both gravities and no errors', () => {
    const v = computeAbvView({}, { touched: new Set() });
    assert.deepEqual(v.errors, {});
    assert.equal(v.hasResult, false);
    assert.equal(v.prompt, 'Fill in the starting gravity and final gravity to see the ABV.');
    assert.equal(computeAbvView({}, { touched: new Set(), lang: 'th' }).prompt, 'กรอกค่า OG และค่า FG เพื่อดูค่า ABV');
  });

  test('the prompt names only the gravities still missing', () => {
    assert.equal(computeAbvView({ og: '1.050' }, { touched: new Set(['og']) }).prompt, 'Fill in the final gravity to see the ABV.');
    assert.equal(computeAbvView({ fg: '1.010' }, { touched: ['fg'], lang: 'th' }).prompt, 'กรอกค่า OG เพื่อดูค่า ABV');
  });

  test('a touched empty gravity gets its "Enter" message', () => {
    assert.deepEqual(computeAbvView({ fg: '1.010' }, { touched: ['og', 'fg'] }).errors, { og: MSG.ogEmpty });
  });

  test('empty temperatures are fine: they are optional', () => {
    const v = computeAbvView({ og: '1.050', fg: '1.010', ogTempC: '', fgTempC: '   ' }, { touched: FIELDS });
    assert.deepEqual(v.errors, {});
    assert.equal(v.hasResult, true);
  });

  test('an untouched empty gravity next to a real error gives the "fix the marked fields" prompt', () => {
    const v = computeAbvView({ og: '', fg: '1.010', fgTempC: '50' }, { touched: ['fgTempC'] });
    assert.deepEqual(v.errors, { fgTempC: MSG.fgTempRange });
    assert.equal(v.prompt, 'Fix the marked fields to see the result.');
  });
});

describe('ABV page: the screen-reader line (T28)', () => {
  test('a result reads "{abv} % ABV, {attenuation} % apparent attenuation." in English and Thai', () => {
    assert.equal(abvAnnouncement(view({ ogTempC: '30', fgTempC: '20' })), '5.59 % ABV, 81.0 % apparent attenuation.');
    assert.equal(abvAnnouncement(view({ ogTempC: '30', fgTempC: '20' }, { lang: 'th' }), null, 'th'), 'แอลกอฮอล์ 5.59 % ค่าการย่อยน้ำตาล 81.0 %');
  });

  test('a note is read out once, when it appears, after the figures', () => {
    const low = view({ fg: '1.030' });
    assert.equal(abvAnnouncement(low, view()), `2.63 % ABV, 40.0 % apparent attenuation. ${low.notes[0]}`);
    const lower = view({ fg: '1.035' });
    assert.equal(abvAnnouncement(lower, low), '1.97 % ABV, 30.0 % apparent attenuation.');
    const th = view({ fg: '1.030' }, { lang: 'th' });
    assert.equal(abvAnnouncement(th, view({}, { lang: 'th' }), 'th'), `แอลกอฮอล์ 2.63 % ค่าการย่อยน้ำตาล 40.0 % ${th.notes[0]}`);
  });

  test('new errors are read word for word, in page order; errors already read are not read again', () => {
    const before = view();
    const bad = view({ og: '1050', calibrationTempC: '41' });
    assert.equal(abvAnnouncement(bad, before), `${MSG.ogPoints} ${MSG.calRange}`);
    assert.equal(abvAnnouncement(bad, bad), '');
    const more = view({ og: '1050', calibrationTempC: '41', fgTempC: 'x' });
    assert.equal(abvAnnouncement(more, bad), MSG.fgTempNotNumber);
  });

  test('fixing one marked field while others stay marked reads the "fix the marked fields" prompt', () => {
    const bad = view({ og: '1050', calibrationTempC: '41' });
    assert.equal(abvAnnouncement(view({ calibrationTempC: '41' }), bad), 'Fix the marked fields to see the result.');
    assert.equal(abvAnnouncement(view({ calibrationTempC: '41' }, { lang: 'th' }), view({ og: '1050', calibrationTempC: '41' }, { lang: 'th' }), 'th'), TEXT.th.promptFix);
  });

  test('with no result and nothing marked, the prompt is read', () => {
    const v = computeAbvView({ og: '1.050' }, { touched: ['og'] });
    assert.equal(abvAnnouncement(v), 'Fill in the final gravity to see the ABV.');
  });
});

// ==========================================================================
// Part 2: the DOM wiring, run against a stand-in DOM (as in calculator.test.js)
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
    this.writes = 0; // how many times textContent was set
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

/** Loads a fresh copy of abv-page.js with a stand-in document, so initPage() runs. */
async function openPage(lang = 'en') {
  const doc = buildDocument(ABV_HTML[lang]);
  globalThis.document = doc;
  try {
    pageCount += 1;
    await import(`../docs/js/abv-page.js?page=${pageCount}`);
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

const IDS = { og: 'og', ogTempC: 'og-temp-c', fg: 'fg', fgTempC: 'fg-temp-c', calibrationTempC: 'calibration-temp-c' };

function typeAll(page, values) {
  for (const [key, value] of Object.entries(values)) if (key in IDS) page.type(IDS[key], value);
}

for (const lang of LANGS) {
  const file = lang === 'en' ? 'abv.html' : 'th/abv.html';
  const t = TEXT[lang];

  describe(`${file}: page wiring (stand-in DOM, T28)`, () => {
    test('the page opens with 20 °C for the hydrometer, the prompt, no errors, no figures and nothing read out', async () => {
      const page = await openPage(lang);
      assert.equal(page.el('calibration-temp-c').value, '20');
      for (const id of ['og', 'og-temp-c', 'fg', 'fg-temp-c']) assert.equal(page.el(id).value, '', id);
      assert.ok(page.shown('result-prompt'));
      assert.equal(page.text('result-prompt'), lang === 'en' ? 'Fill in the starting gravity and final gravity to see the ABV.' : 'กรอกค่า OG และค่า FG เพื่อดูค่า ABV');
      assert.ok(!page.shown('result-values'));
      assert.ok(!page.shown('note-attenuation'));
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
      test(`${label(c)}: ${c.abv.toFixed(2)} % ABV, ${c.att.toFixed(1)} % attenuation and the corrected readings on the page`, async () => {
        const page = await openPage(lang);
        typeAll(page, c);
        assert.ok(page.shown('result-values'));
        assert.ok(!page.shown('result-prompt'));
        near(page.text('abv-percent'), c.abv, TOL.abv, 'ABV');
        near(page.text('attenuation-percent'), c.att, TOL.att, 'attenuation');
        assert.ok(page.shown('result-corrected'));
        const [og, fg] = correctedFigures(page.text('result-corrected'));
        assert.ok(Math.abs(og - c.correctedOg) <= TOL.gravity, page.text('result-corrected'));
        assert.ok(Math.abs(fg - c.correctedFg) <= TOL.gravity, page.text('result-corrected'));
        assert.ok(!page.shown('note-attenuation'));
      });
    }

    test('without temperatures the corrected line hides', async () => {
      const page = await openPage(lang);
      typeAll(page, { og: '1.050', fg: '1.010', ogTempC: '30' });
      assert.ok(page.shown('result-corrected'));
      page.type('og-temp-c', '');
      assert.ok(!page.shown('result-corrected'));
      assert.equal(page.text('result-corrected'), '');
      assert.equal(page.text('abv-percent'), '5.25');
    });

    for (const [field, code, input, en, th] of ERROR_CASES) {
      test(`${field} ${code}: the message shows on #${IDS[field]}-error, the field is marked invalid and points to it`, async () => {
        const page = await openPage(lang);
        typeAll(page, { ...GOOD, ...input });
        for (const id of Object.values(IDS)) page.leave(id);
        const id = IDS[field];
        assert.ok(page.shown(`${id}-error`), `#${id}-error shown`);
        assert.equal(page.text(`${id}-error`), lang === 'en' ? en : th);
        assert.equal(page.el(id).getAttribute('aria-invalid'), 'true');
        assert.equal(page.el(id).getAttribute('aria-describedby'), `${id}-hint ${id}-error`);
        for (const other of Object.values(IDS).filter((x) => x !== id)) {
          assert.ok(!page.shown(`${other}-error`), `#${other}-error stays hidden`);
          assert.equal(page.el(other).getAttribute('aria-invalid'), null, other);
        }
        assert.ok(!page.shown('result-values'), 'no figures');
        assert.ok(!page.shown('note-attenuation'), 'no note');
        assert.equal(page.text('result-prompt'), t.promptFix);
      });
    }

    test('every bad field at once is marked; fixing them one by one clears each message and brings the figures back', async () => {
      const page = await openPage(lang);
      typeAll(page, { og: '1050', ogTempC: '45', fg: 'abc', fgTempC: 'x', calibrationTempC: '-1' });
      for (const id of Object.values(IDS)) assert.ok(page.shown(`${id}-error`), id);
      const fixes = { og: '1.050', ogTempC: '30', fg: '1.010', fgTempC: '20', calibrationTempC: '20' };
      for (const [key, value] of Object.entries(fixes)) {
        page.type(IDS[key], value);
        assert.ok(!page.shown(`${IDS[key]}-error`), `${key} fixed`);
        assert.equal(page.el(IDS[key]).getAttribute('aria-invalid'), null);
        assert.equal(page.el(IDS[key]).getAttribute('aria-describedby'), `${IDS[key]}-hint`);
      }
      assert.equal(page.text('abv-percent'), '5.59');
      assert.equal(page.text('attenuation-percent'), '81.0');
    });

    test('an empty gravity gets its message once it is left, not before', async () => {
      const page = await openPage(lang);
      page.type('fg', '1.010');
      assert.ok(!page.shown('og-error'));
      page.leave('og');
      assert.ok(page.shown('og-error'));
      assert.equal(page.text('og-error'), lang === 'en' ? MSG.ogEmpty : TH_MSG.ogEmpty);
    });

    test('the low and high attenuation notes show and hide with the figures', async () => {
      const page = await openPage(lang);
      typeAll(page, { og: '1.050', fg: '1.030' });
      assert.ok(page.shown('note-attenuation'));
      assert.equal(page.text('note-attenuation'), t.abv.notes.lowAttenuation.replace('{percent}', '50'));
      page.type('fg', '1.010');
      assert.ok(!page.shown('note-attenuation'));
      page.type('fg', '0.996');
      assert.ok(page.shown('note-attenuation'));
      assert.equal(page.text('note-attenuation'), t.abv.notes.highAttenuation.replace('{percent}', '100'));
      page.type('fg', '1.060');
      assert.ok(!page.shown('note-attenuation'), 'hidden with an error');
      assert.ok(!page.shown('result-values'));
    });

    test('the screen-reader line comes once, a moment after typing stops, and says only what changed', async () => {
      const page = await openPage(lang);
      page.type('og', '1.050');
      page.type('fg', '1');
      page.type('fg', '1.0');
      page.type('fg', '1.01');
      page.type('fg', '1.010');
      page.wait(ANNOUNCE_DELAY_MS - 1);
      assert.deepEqual(page.said, [], 'nothing before the pause is over');
      page.wait(1);
      assert.deepEqual(page.said, [lang === 'en' ? '5.25 % ABV, 80.0 % apparent attenuation.' : 'แอลกอฮอล์ 5.25 % ค่าการย่อยน้ำตาล 80.0 %']);
      assert.equal(page.pendingTimers(), 0);

      // The same figures again (a temperature at the calibration temperature): nothing new is read out.
      page.type('og-temp-c', '20');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.length, 1);

      // A new error is read word for word.
      page.type('calibration-temp-c', '41');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.at(-1), lang === 'en' ? MSG.calRange : 'อุณหภูมิสอบเทียบต้องอยู่ระหว่าง 0 ถึง 40 °C');

      // Fixed: the figures are read again, with the low note when it appears.
      page.type('calibration-temp-c', '20');
      page.type('fg', '1.030');
      page.wait(ANNOUNCE_DELAY_MS);
      const note = t.abv.notes.lowAttenuation.replace('{percent}', '50');
      assert.equal(page.said.at(-1), lang === 'en' ? `2.63 % ABV, 40.0 % apparent attenuation. ${note}` : `แอลกอฮอล์ 2.63 % ค่าการย่อยน้ำตาล 40.0 % ${note}`);
      assert.equal(page.text('result-announce'), page.said.at(-1));
    });

    test('the figures and notes are painted at once, without waiting for the screen-reader pause', async () => {
      const page = await openPage(lang);
      typeAll(page, { og: '1.065', fg: '1.012' });
      assert.equal(page.text('abv-percent'), '6.96');
      assert.equal(page.text('attenuation-percent'), '81.5');
      assert.deepEqual(page.said, []);
    });
  });
}
