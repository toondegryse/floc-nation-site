// Tests for the keg carbonation page wiring (docs/js/keg-page.js), T32.
//
// Part 1 checks computeKegView(), kegErrorMessage() and kegAnnouncement(),
// the pure functions that decide what the page shows and reads out. Part 2
// runs the real DOM wiring (initPage) against a small stand-in DOM built from
// docs/keg.html and docs/th/keg.html, so what lands on the page is checked
// too. Expected figures come from PROJECT.md ("Keg carbonation reference").
// Node's built-in runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ANNOUNCE_DELAY_MS,
  DEFAULT_STYLE_ID,
  DEFAULT_VALUES,
  FIELDS,
  HIGH_PRESSURE_BAR,
  computeKegView,
  kegAnnouncement,
  kegErrorMessage,
  styleName,
  targetForStyle,
} from '../docs/js/keg-page.js';
import { ERROR_CODES, KegInputError, STYLE_PRESETS, calculateKeg } from '../docs/js/keg.js';
import { TEXT } from '../docs/js/i18n.js';

const KEG_HTML = {
  en: readFileSync(new URL('../docs/keg.html', import.meta.url), 'utf8'),
  th: readFileSync(new URL('../docs/th/keg.html', import.meta.url), 'utf8'),
};
const THAI = /[฀-๿]/;
const LANGS = ['en', 'th'];

// ==========================================================================
// Expected values, from PROJECT.md ("Keg carbonation reference")
// ==========================================================================

// [keg °C, volumes, bar, psi]; null: "no extra pressure needed".
const REFERENCE_CASES = [
  ['2.2', '2.0', '0.35', '5.1'],
  ['4', '2.4', '0.74', '10.8'],
  ['4', '2.6', '0.89', '12.9'],
  ['10', '2.4', '1.12', '16.3'],
  ['0', '1.5', null, null],
];

// English messages, from keg.js.
const MSG = {
  volsEmpty: 'Enter a target CO2 level in volumes.',
  volsNotNumber: 'Target CO2 must be a number.',
  volsRange: 'Target CO2 must be between 1.0 and 4.5 volumes, the range the formula covers.',
  tempEmpty: 'Enter the keg temperature in °C.',
  tempNotNumber: 'Keg temperature must be a number.',
  tempRange: 'Keg temperature must be between 0 and 30 °C.',
};

// Thai messages, worked out from THAI.md's rows and the error's values.
const TH_MSG = {
  volsEmpty: 'ใส่ระดับ CO2 ที่ต้องการ เป็นวอลุ่ม',
  volsNotNumber: 'CO2 เป้าหมายต้องเป็นตัวเลข',
  volsRange: 'CO2 เป้าหมายต้องอยู่ระหว่าง 1.0 ถึง 4.5 วอลุ่ม ซึ่งเป็นช่วงที่สูตรนี้ใช้ได้',
  tempEmpty: 'ใส่อุณหภูมิถังเคก เป็น °C',
  tempNotNumber: 'อุณหภูมิถังเคกต้องเป็นตัวเลข',
  tempRange: 'อุณหภูมิถังเคกต้องอยู่ระหว่าง 0 ถึง 30 °C',
};

const PROMPT_FILL = {
  en: 'Fill in the keg temperature to see the regulator pressure.',
  th: 'กรอกอุณหภูมิถังเคก เพื่อดูแรงดันที่ต้องตั้ง',
};
// The no-pressure line, reworded after the T32 review: beer this cold takes
// up the target with the gauge at 0, but it still needs gas connected.
const NO_PRESSURE = {
  en: 'At this temperature the beer takes up this much CO2 even with no pressure on the gauge. Set the regulator as low as it goes. The beer ends up a little above the target.',
  th: 'ที่อุณหภูมินี้ เบียร์จะรับ CO2 จนถึงระดับนี้ แม้ไม่มีแรงดันที่เกจเลย ตั้งตัวปรับแรงดันให้ต่ำที่สุดเท่าที่ตั้งได้ เบียร์จะได้ CO2 สูงกว่าค่าเป้าหมายเล็กน้อย',
};
// The note under the figures above 2.00 bar (T32 review).
const HIGH_NOTE = {
  en: 'Check that your keg, regulator and fittings are rated for this pressure. Chilling the keg brings the setting down a lot.',
  th: 'ตรวจดูว่าถังเคก ตัวปรับแรงดัน และข้อต่อต่างๆ ทนแรงดันระดับนี้ได้ ถ้าแช่ถังเคกให้เย็นลง แรงดันที่ต้องตั้งจะลดลงมาก',
};
const announceLine = (lang, bar, psi) =>
  lang === 'en' ? `Set the regulator to ${bar} bar, or ${psi} psi.` : `ตั้งตัวปรับแรงดันไว้ที่ ${bar} บาร์ หรือ ${psi} psi`;

const GOOD = { style: DEFAULT_STYLE_ID, targetVols: '2.4', tempC: '4' };

// One input for every error a page field can get: [field, code, input, English, Thai].
const ERROR_CASES = [
  ['targetVols', 'empty', { targetVols: '' }, MSG.volsEmpty, TH_MSG.volsEmpty],
  ['targetVols', 'not-number', { targetVols: '2,4' }, MSG.volsNotNumber, TH_MSG.volsNotNumber],
  ['targetVols', 'out-of-range', { targetVols: '5' }, MSG.volsRange, TH_MSG.volsRange],
  ['targetVols', 'out-of-range', { targetVols: '0.5' }, MSG.volsRange, TH_MSG.volsRange],
  ['tempC', 'empty', { tempC: '' }, MSG.tempEmpty, TH_MSG.tempEmpty],
  ['tempC', 'not-number', { tempC: '4 °C' }, MSG.tempNotNumber, TH_MSG.tempNotNumber],
  ['tempC', 'not-number', { tempC: '4e0' }, MSG.tempNotNumber, TH_MSG.tempNotNumber],
  ['tempC', 'out-of-range', { tempC: '38' }, MSG.tempRange, TH_MSG.tempRange],
  ['tempC', 'out-of-range', { tempC: '-2' }, MSG.tempRange, TH_MSG.tempRange],
];

const view = (overrides = {}, options) => computeKegView({ ...GOOD, ...overrides }, options);

// ==========================================================================
// Part 1: what the page shows (pure)
// ==========================================================================

describe('keg page: the PROJECT.md reference cases (T32)', () => {
  for (const lang of LANGS) {
    for (const [tempC, targetVols, bar, psi] of REFERENCE_CASES) {
      const what = bar === null ? 'no extra pressure needed' : `${bar} bar, ${psi} psi`;
      test(`${lang}: ${tempC} °C, ${targetVols} volumes shows ${what}`, () => {
        const v = view({ tempC, targetVols }, { lang });
        assert.deepEqual(v.errors, {});
        assert.equal(v.prompt, '');
        if (bar === null) {
          assert.equal(v.hasResult, false);
          assert.equal(v.noPressureNeeded, true);
          assert.equal(v.barText, '');
          assert.equal(v.psiText, '');
        } else {
          assert.equal(v.hasResult, true);
          assert.equal(v.noPressureNeeded, false);
          assert.equal(v.barText, bar);
          assert.equal(v.psiText, psi);
        }
      });
    }
  }

  test('the figures are calculateKeg()\'s, rounded with toFixed: 2 decimals for bar, 1 for psi', () => {
    for (const [tempC, targetVols, bar] of REFERENCE_CASES.filter((c) => c[2] !== null)) {
      const r = calculateKeg({ tempC, targetVols });
      const v = view({ tempC, targetVols });
      assert.equal(v.barText, r.bar.toFixed(2));
      assert.equal(v.psiText, r.psi.toFixed(1));
      assert.deepEqual(v.result, r);
      assert.equal(v.barText, bar);
    }
  });

  test('every figure the page can show within the limits is plain digits, never negative, -0, NaN or an exponent', () => {
    for (let c = 0; c <= 30; c += 0.5) {
      for (let v = 1; v <= 4.5 + 1e-9; v += 0.05) {
        const w = computeKegView({ tempC: c.toFixed(1), targetVols: v.toFixed(2) });
        assert.deepEqual(w.errors, {}, `${c} °C, ${v}`);
        assert.ok(w.hasResult !== w.noPressureNeeded, `${c} °C, ${v}: figures or the line, not both`);
        if (w.hasResult) {
          assert.match(w.barText, /^\d+\.\d{2}$/, `${c} °C, ${v}: ${w.barText}`);
          assert.match(w.psiText, /^\d+\.\d$/, `${c} °C, ${v}: ${w.psiText}`);
          assert.notEqual(w.barText, '0.00');
        }
      }
    }
  });
});

describe('keg page: no extra pressure needed (T32)', () => {
  for (const lang of LANGS) {
    test(`${lang}: the line shows instead of a figure when the formula gives 0 psi or less`, () => {
      const v = view({ tempC: '0', targetVols: '1.5' }, { lang });
      assert.equal(v.noPressureNeeded, true);
      assert.equal(v.hasResult, false);
      assert.equal(v.result.noPressureNeeded, true);
      assert.equal(kegAnnouncement(v, null, lang), NO_PRESSURE[lang]);
      assert.equal(TEXT[lang].keg.noPressureNeeded, NO_PRESSURE[lang]);
    });
  }

  test('a pressure that rounds to 0.00 bar also shows the line, not "0.00 bar"', () => {
    // 1.636 volumes at 0 °C is just over the line: about 0.003 psi.
    const r = calculateKeg({ tempC: '0', targetVols: '1.636' });
    assert.equal(r.noPressureNeeded, false);
    assert.equal(r.bar.toFixed(2), '0.00');
    const v = view({ tempC: '0', targetVols: '1.636' });
    assert.equal(v.noPressureNeeded, true);
    assert.equal(v.hasResult, false);
    assert.equal(v.barText, '');
    // A little more, and the figure shows.
    const w = view({ tempC: '0', targetVols: '1.65' });
    assert.equal(w.hasResult, true);
    assert.equal(w.barText, '0.01');
    assert.equal(w.psiText, calculateKeg({ tempC: '0', targetVols: '1.65' }).psi.toFixed(1));
  });

  test('the line is plain: the beer takes up the target with no pressure on the gauge, so set the regulator as low as it goes', () => {
    const line = TEXT.en.keg.noPressureNeeded;
    assert.equal(line, NO_PRESSURE.en);
    assert.match(line, /^At this temperature the beer takes up this much CO2 even with no pressure on the gauge\. /);
    assert.match(line, /Set the regulator as low as it goes\./);
    assert.match(line, /a little above the target\.$/);
    assert.doesNotMatch(line, /!|danger|warning/i);
  });

  test('the line no longer says the beer already holds the CO2, or that no pressure is needed (T32 review)', () => {
    // The beer still needs gas connected, or it stays flat.
    for (const lang of LANGS) {
      const line = TEXT[lang].keg.noPressureNeeded;
      assert.doesNotMatch(line, /already|no extra pressure|no gas|disconnect|turn (it |the gas )?off/i, lang);
      assert.doesNotMatch(line, /อยู่แล้ว|ไม่ต้องเพิ่มแรงดัน|ไม่ต้องใช้แก๊ส|ปิดแก๊ส/, lang);
    }
    assert.match(TEXT.th.keg.noPressureNeeded, /ตั้งตัวปรับแรงดันให้ต่ำที่สุดเท่าที่ตั้งได้/, 'Thai says to set the regulator as low as it goes');
  });

  test('the note under the results agrees with the line: both say to set the regulator', () => {
    for (const lang of LANGS) {
      const note = KEG_HTML[lang].match(/<p class="small muted">([^<]*)<\/p>/)[1];
      const setIt = lang === 'en' ? 'Set the regulator' : 'ตั้งตัวปรับแรงดัน';
      assert.ok(note.startsWith(setIt), `${lang}: ${note}`);
      assert.ok(TEXT[lang].keg.noPressureNeeded.includes(setIt), lang);
    }
  });
});

describe('keg page: the high-pressure note for warm kegs (T32 review)', () => {
  // [keg °C, volumes, bar shown, psi shown, note shown?]. 2.6 volumes crosses
  // 2.0 bar near 20 °C: 19.87 °C is 2.0048 bar, still shown as 2.00.
  const EDGES = [
    ['19.73', '2.6', '1.99', '28.9', false],
    ['19.8', '2.6', '2.00', '29.0', false],
    ['19.87', '2.6', '2.00', '29.1', false],
    ['19.88', '2.6', '2.01', '29.1', true],
    ['20', '2.6', '2.01', '29.2', true],
    ['30', '3.5', '3.95', '57.2', true],
    ['30', '4.5', '5.23', '75.8', true],
  ];

  test('HIGH_PRESSURE_BAR is 2.0, as PROJECT.md asks', () => {
    assert.equal(HIGH_PRESSURE_BAR, 2.0);
  });

  for (const lang of LANGS) {
    for (const [tempC, targetVols, bar, psi, shown] of EDGES) {
      test(`${lang}: ${tempC} °C, ${targetVols} volumes shows ${bar} bar ${shown ? 'with' : 'without'} the note`, () => {
        const v = view({ style: 'custom', tempC, targetVols }, { lang });
        assert.deepEqual([v.hasResult, v.barText, v.psiText, v.highPressure], [true, bar, psi, shown]);
      });
    }
  }

  test('19.87 °C is above 2.0 bar before rounding, yet shows 2.00 and no note: the note follows the figure shown', () => {
    const r = calculateKeg({ tempC: '19.87', targetVols: '2.6' });
    assert.ok(r.bar > 2.0 && r.bar < 2.005, String(r.bar));
    assert.equal(view({ style: 'custom', tempC: '19.87', targetVols: '2.6' }).highPressure, false);
  });

  test('the five PROJECT.md reference cases keep their figures and get no note', () => {
    for (const [tempC, targetVols, bar, psi] of REFERENCE_CASES) {
      const v = view({ tempC, targetVols });
      assert.deepEqual([v.barText || null, v.psiText || null, v.highPressure], [bar, psi, false], `${tempC} °C, ${targetVols}`);
    }
  });

  test('across the limits the note shows exactly when the bar figure shown is above 2.00', () => {
    for (let c = 0; c <= 30; c += 0.5) {
      for (let v = 1; v <= 4.5 + 1e-9; v += 0.05) {
        const w = computeKegView({ tempC: c.toFixed(1), targetVols: v.toFixed(2) });
        assert.equal(w.highPressure, w.hasResult && Number(w.barText) > 2, `${c} °C, ${v}: ${w.barText}`);
      }
    }
  });

  test('no note with the no-pressure line, an error or the prompt', () => {
    assert.equal(view({ tempC: '0', targetVols: '1.5' }).highPressure, false);
    assert.equal(view({ tempC: '45', targetVols: '3.5' }).highPressure, false);
    assert.equal(view({ tempC: '30', targetVols: '9' }).highPressure, false);
    assert.equal(computeKegView({ targetVols: '4.5' }, { touched: [] }).highPressure, false);
  });

  test('the words: plain and calm in both languages, the same as THAI.md lists', () => {
    for (const lang of LANGS) assert.equal(TEXT[lang].keg.highPressure, HIGH_NOTE[lang]);
    assert.match(HIGH_NOTE.en, /keg, regulator and fittings are rated for this pressure/);
    assert.match(HIGH_NOTE.en, /Chilling the keg brings the setting down/);
    for (const lang of LANGS) {
      assert.doesNotMatch(HIGH_NOTE[lang], /!|danger|warning|explo|burst|careful|caution|อันตราย|ระวัง|ระเบิด/i, lang);
      assert.doesNotMatch(HIGH_NOTE[lang].replace(/CO2/g, ''), /[\d๐-๙]/, `${lang}: no figure in the note`);
    }
  });

  for (const lang of LANGS) {
    test(`${lang}: the screen-reader line adds the note once, when it first shows`, () => {
      const cool = view({ style: 'custom', tempC: '19.8', targetVols: '2.6' }, { lang });
      const warm = view({ style: 'custom', tempC: '20', targetVols: '2.6' }, { lang });
      const warmer = view({ style: 'custom', tempC: '30', targetVols: '3.5' }, { lang });
      // Crossing 2.0 bar: the figures, then the note.
      assert.equal(kegAnnouncement(warm, cool, lang), `${announceLine(lang, '2.01', '29.2')} ${HIGH_NOTE[lang]}`);
      // Opening straight onto a high setting reads the note too.
      assert.equal(kegAnnouncement(warm, null, lang), `${announceLine(lang, '2.01', '29.2')} ${HIGH_NOTE[lang]}`);
      // Still above 2.0 bar: the figures only, the note was read already.
      assert.equal(kegAnnouncement(warmer, warm, lang), announceLine(lang, '3.95', '57.2'));
      // Back to 2.00: the figures only, no note.
      assert.equal(kegAnnouncement(cool, warm, lang), announceLine(lang, '2.00', '29.0'));
      // Above again after an error: the note again, as it showed again.
      const bad = view({ style: 'custom', tempC: '45', targetVols: '3.5' }, { lang });
      assert.equal(kegAnnouncement(warmer, bad, lang), `${announceLine(lang, '3.95', '57.2')} ${HIGH_NOTE[lang]}`);
    });
  }
});

describe('keg page: colder beer needs a lower setting, as the note under the results says (T32 review)', () => {
  test('for every target, a colder keg never needs a higher setting, and 4 °C needs less than 20 °C', () => {
    for (let v = 1; v <= 4.5 + 1e-9; v += 0.1) {
      let last = -Infinity;
      for (let c = 0; c <= 30; c += 1) {
        const r = calculateKeg({ tempC: String(c), targetVols: v.toFixed(1) });
        const psi = r.psi ?? 0;
        assert.ok(psi >= last, `${v.toFixed(1)} volumes: ${c} °C needs ${psi}, less than ${c - 1} °C`);
        last = psi;
      }
      const at4 = calculateKeg({ tempC: '4', targetVols: v.toFixed(1) }).psi ?? 0;
      const at20 = calculateKeg({ tempC: '20', targetVols: v.toFixed(1) }).psi ?? 0;
      assert.ok(at4 < at20, `${v.toFixed(1)} volumes`);
    }
  });

  test('the note says so, and no longer makes the speed claim', () => {
    const note = (lang) => KEG_HTML[lang].match(/<p class="small muted">([^<]*)<\/p>/)[1];
    assert.match(note('en'), /Colder beer needs a lower setting\.$/);
    assert.match(note('th'), /เบียร์ที่เย็นกว่าใช้แรงดันต่ำกว่า$/);
    assert.doesNotMatch(note('en'), /faster|quicker|sooner/i);
    assert.doesNotMatch(note('th'), /เร็วกว่า/);
  });
});

describe('keg page: style menu and target (T32)', () => {
  test('the page opens with the priming calculator\'s default style and its target, and no temperature', () => {
    assert.equal(DEFAULT_STYLE_ID, 'american-ale-ipa');
    assert.deepEqual({ ...DEFAULT_VALUES }, { style: 'american-ale-ipa', targetVols: '2.4', tempC: '' });
  });

  test('each style fills in its STYLE_PRESETS default, with one decimal; Custom fills in nothing', () => {
    for (const p of STYLE_PRESETS) {
      assert.equal(targetForStyle(p.id), p.default === null ? null : p.default.toFixed(1), p.id);
    }
    assert.equal(targetForStyle('lager-pilsner'), '2.5');
    assert.equal(targetForStyle('custom'), null);
    assert.equal(targetForStyle('no-such-style'), null);
  });

  test('style names are the priming calculator\'s, in both languages', () => {
    for (const p of STYLE_PRESETS) {
      assert.equal(styleName(p.id), p.name);
      assert.equal(styleName(p.id, 'th'), TEXT.th.styleNames[p.id]);
    }
    assert.equal(styleName('toString', 'th'), null);
  });

  test('the target hint gives the style\'s usual range, and says when the target is outside it', () => {
    assert.equal(view().targetHint, 'American ales and IPA: usually 2.2 to 2.7 volumes.');
    assert.equal(view({ targetVols: '3.0' }).targetHint, 'American ales and IPA: usually 2.2 to 2.7 volumes. Your target is outside this range.');
    assert.equal(view({ style: 'wheat', targetVols: '3.5' }, { lang: 'th' }).targetHint, 'เบียร์ข้าวสาลี: ปกติ 3.3 ถึง 4.5 วอลุ่ม');
    assert.equal(view({ targetVols: '3.0' }, { lang: 'th' }).targetHint, 'เอลอเมริกันและ IPA: ปกติ 2.2 ถึง 2.7 วอลุ่ม ค่าเป้าหมายของคุณอยู่นอกช่วงนี้');
    assert.equal(view({ style: 'custom', targetVols: '2.0' }).targetHint, 'Type the CO2 level you want, in volumes.');
    assert.equal(view({ style: 'custom' }, { lang: 'th' }).targetHint, 'พิมพ์ระดับ CO2 ที่ต้องการ เป็นวอลุ่ม');
  });

  test('a bad target is not called "outside this range": its error says what is wrong', () => {
    assert.equal(view({ targetVols: '9' }).targetHint, 'American ales and IPA: usually 2.2 to 2.7 volumes.');
  });

  test('every style default gives a pressure at 4 °C', () => {
    for (const p of STYLE_PRESETS.filter((x) => x.default !== null)) {
      const v = view({ style: p.id, targetVols: targetForStyle(p.id), tempC: '4' });
      assert.equal(v.hasResult, true, p.id);
    }
  });
});

describe('keg page: one error message on each bad field (T32)', () => {
  for (const [field, code, input, en, th] of ERROR_CASES) {
    test(`${field} ${code} ${JSON.stringify(input)}: "${en}" on ${field}, no figures`, () => {
      const v = view(input);
      assert.deepEqual(v.errors, { [field]: en });
      assert.equal(v.hasResult, false);
      assert.equal(v.noPressureNeeded, false);
      assert.equal(v.barText, '');
      assert.equal(v.psiText, '');
      assert.equal(v.prompt, 'Fix the marked fields to see the result.');
      const vt = view(input, { lang: 'th' });
      assert.deepEqual(vt.errors, { [field]: th });
      assert.match(vt.errors[field], THAI);
      assert.notEqual(vt.errors[field], TEXT.th.errorFallback, 'not the catch-all');
      assert.doesNotMatch(vt.errors[field], /[{}]/);
      assert.equal(vt.prompt, TEXT.th.promptFix);
    });
  }

  test('every code a page field can get is in the list above, for both fields', () => {
    for (const field of FIELDS) {
      assert.deepEqual([...new Set(ERROR_CASES.filter((c) => c[0] === field).map((c) => c[1]))].sort(), [...ERROR_CODES].sort(), field);
    }
  });

  test('both bad fields at once get their own message, in page order', () => {
    const v = view({ targetVols: '5', tempC: 'cold' });
    assert.deepEqual(Object.keys(v.errors), FIELDS);
    assert.deepEqual(Object.values(v.errors), [MSG.volsRange, MSG.tempNotNumber]);
    assert.deepEqual(Object.values(view({ targetVols: '5', tempC: 'cold' }, { lang: 'th' }).errors), [TH_MSG.volsRange, TH_MSG.tempNotNumber]);
  });

  test('the Thai messages are built from the error\'s code and values, not the English words', () => {
    assert.equal(kegErrorMessage(new KegInputError('', 'targetVols', 'out-of-range', { min: '1.5', max: '4.0' }), 'th'), 'CO2 เป้าหมายต้องอยู่ระหว่าง 1.5 ถึง 4.0 วอลุ่ม ซึ่งเป็นช่วงที่สูตรนี้ใช้ได้');
    assert.equal(kegErrorMessage(new KegInputError('', 'tempC', 'out-of-range', { min: '2', max: '25' }), 'th'), 'อุณหภูมิถังเคกต้องอยู่ระหว่าง 2 ถึง 25 °C');
  });

  test('English keeps keg.js\'s own message; an error with no Thai words gets the Thai catch-all', () => {
    const err = new KegInputError('Pressure must be a number.', 'psi', 'not-number');
    assert.equal(kegErrorMessage(err), 'Pressure must be a number.');
    assert.equal(kegErrorMessage(err, 'en'), 'Pressure must be a number.');
    assert.equal(kegErrorMessage(err, 'th'), TEXT.th.errorFallback);
    assert.equal(TEXT.en.keg.errors, null, 'English has no keg error words of its own');
  });

  test('each Thai keg error key names a page field and a keg.js code, and every pair has one', () => {
    const keys = Object.keys(TEXT.th.keg.errors).sort();
    assert.deepEqual(keys, FIELDS.flatMap((f) => ERROR_CODES.map((c) => `${f}.${c}`)).sort());
  });

  test('the Thai limits are the same figures as the English ones', () => {
    for (const [, , input] of ERROR_CASES) {
      const en = Object.values(view(input).errors)[0];
      const th = Object.values(view(input, { lang: 'th' }).errors)[0];
      assert.deepEqual(th.replace(/CO2/g, '').match(/\d+(\.\d+)?/g), en.replace(/CO2/g, '').match(/\d+(\.\d+)?/g), en);
    }
  });
});

describe('keg page: empty fields and the prompt (T32)', () => {
  for (const lang of LANGS) {
    test(`${lang}: the page opens with a prompt for the temperature and no errors`, () => {
      const v = computeKegView({}, { touched: new Set(), lang });
      assert.deepEqual(v.errors, {});
      assert.equal(v.hasResult, false);
      assert.equal(v.noPressureNeeded, false);
      assert.equal(v.prompt, PROMPT_FILL[lang]);
    });
  }

  test('both fields empty and untouched: the prompt names both', () => {
    assert.equal(computeKegView({ targetVols: '', tempC: '' }, { touched: [] }).prompt, 'Fill in the target CO2 and keg temperature to see the regulator pressure.');
    assert.equal(computeKegView({ targetVols: '', tempC: '' }, { touched: [], lang: 'th' }).prompt, 'กรอกค่า CO2 เป้าหมาย และอุณหภูมิถังเคก เพื่อดูแรงดันที่ต้องตั้ง');
  });

  test('a touched empty field gets its "Enter" message', () => {
    assert.deepEqual(computeKegView({ tempC: '' }, { touched: ['tempC'] }).errors, { tempC: MSG.tempEmpty });
    assert.deepEqual(computeKegView({ targetVols: '', tempC: '4' }, { touched: new Set(['targetVols', 'tempC']) }).errors, { targetVols: MSG.volsEmpty });
  });

  test('an untouched empty temperature next to a real error gives the "fix the marked fields" prompt', () => {
    const v = computeKegView({ targetVols: '9', tempC: '' }, { touched: ['targetVols'] });
    assert.deepEqual(v.errors, { targetVols: MSG.volsRange });
    assert.equal(v.prompt, 'Fix the marked fields to see the result.');
  });

  test('computeKegView does not change its input and gives the same output twice', () => {
    const raw = { targetVols: '2.4', tempC: '4' };
    const copy = { ...raw };
    assert.deepEqual(computeKegView(raw), computeKegView(raw));
    assert.deepEqual(raw, copy);
  });

  test('a lang other than "th" gives the English view', () => {
    assert.deepEqual(view({}, { lang: 'fr' }), view({}));
  });
});

describe('keg page: the screen-reader line (T32)', () => {
  for (const lang of LANGS) {
    test(`${lang}: a result reads the bar and psi figures`, () => {
      assert.equal(kegAnnouncement(view({}, { lang }), null, lang), announceLine(lang, '0.74', '10.8'));
      assert.equal(TEXT[lang].keg.announceResult.replace('{bar}', '0.74').replace('{psi}', '10.8'), announceLine(lang, '0.74', '10.8'));
    });
  }

  test('new errors are read word for word, in page order; errors already read are not read again', () => {
    const before = view();
    const bad = view({ targetVols: '5', tempC: '38' });
    assert.equal(kegAnnouncement(bad, before), `${MSG.volsRange} ${MSG.tempRange}`);
    assert.equal(kegAnnouncement(bad, bad), '');
    const one = view({ targetVols: '5' });
    assert.equal(kegAnnouncement(view({ targetVols: '5', tempC: 'x' }), one), MSG.tempNotNumber);
  });

  test('fixing one marked field while the other stays marked reads the "fix the marked fields" prompt', () => {
    const bad = view({ targetVols: '5', tempC: '38' });
    assert.equal(kegAnnouncement(view({ targetVols: '5' }), bad), 'Fix the marked fields to see the result.');
    assert.equal(kegAnnouncement(view({ targetVols: '5' }, { lang: 'th' }), view({ targetVols: '5', tempC: '38' }, { lang: 'th' }), 'th'), TEXT.th.promptFix);
  });

  test('with no result and nothing marked, the prompt is read', () => {
    assert.equal(kegAnnouncement(computeKegView({}, { touched: [] })), PROMPT_FILL.en);
  });
});

// ==========================================================================
// Part 2: the DOM wiring, run against a stand-in DOM (as in abv-page.test.js)
// ==========================================================================

class FakeElement {
  constructor(doc, tagName, attrs = {}) {
    this.ownerDocument = doc;
    this.tagName = tagName.toUpperCase();
    this.attrs = new Map(Object.entries(attrs));
    this.id = attrs.id ?? '';
    this.hidden = 'hidden' in attrs;
    if (this.tagName !== 'SELECT') this.value = attrs.value ?? '';
    this.textContent = '';
    this.children = [];
    this.listeners = new Map();
  }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  hasAttribute(name) { return this.attrs.has(name); }
  removeAttribute(name) { this.attrs.delete(name); }
  append(child) { this.children.push(child); }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  fire(type) {
    for (const fn of this.listeners.get(type) ?? []) fn({ type, target: this });
  }
}

/** A <select> that only takes a value one of its options has. */
class FakeSelect extends FakeElement {
  selected = '';
  get value() { return this.selected; }
  set value(v) { this.selected = this.children.some((o) => o.value === String(v)) ? String(v) : ''; }
  append(child) {
    super.append(child);
    if (this.children.length === 1) this.selected = child.value;
  }
}

const makeElement = (doc, tag, attrs = {}) =>
  tag.toLowerCase() === 'select' ? new FakeSelect(doc, tag, attrs) : new FakeElement(doc, tag, attrs);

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
    createElement: (tag) => makeElement(doc, tag),
    addEventListener() {},
  };
  for (const [, tag, attrText = ''] of html.matchAll(/<([a-zA-Z][a-zA-Z0-9]*)(\s[^>]*)?>/g)) {
    const attrs = {};
    for (const [, name, value] of attrText.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*"([^"]*)")?/g)) {
      attrs[name] = value ?? '';
    }
    const el = makeElement(doc, tag, attrs);
    all.push(el);
    if (attrs.id) byId.set(attrs.id, el);
  }
  doc.documentElement = all.find((el) => el.tagName === 'HTML') ?? null;
  return doc;
}

let pageCount = 0;

/** Loads a fresh copy of keg-page.js with a stand-in document, so initPage() runs. */
async function openPage(lang = 'en') {
  const doc = buildDocument(KEG_HTML[lang]);
  globalThis.document = doc;
  try {
    pageCount += 1;
    await import(`../docs/js/keg-page.js?page=${pageCount}`);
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
    pick(id, value) { el(id).value = value; assert.equal(el(id).value, value, `#${id} has an option ${value}`); el(id).fire('change'); },
    shown: (id) => !el(id).hidden,
    text: (id) => el(id).textContent,
    wait(ms) { doc.defaultView.tick(ms); },
    pendingTimers: () => doc.defaultView.pending(),
  };
}

const IDS = { targetVols: 'target-vols', tempC: 'temp-c' };

function typeAll(page, values) {
  for (const [key, value] of Object.entries(values)) if (key in IDS) page.type(IDS[key], value);
}

for (const lang of LANGS) {
  const file = lang === 'en' ? 'keg.html' : 'th/keg.html';
  const t = TEXT[lang];

  describe(`${file}: page wiring (stand-in DOM, T32)`, () => {
    test('the page opens with the style menu, the default style and target, the prompt, no errors and nothing read out', async () => {
      const page = await openPage(lang);
      const options = page.el('style').children;
      assert.deepEqual(options.map((o) => o.value), STYLE_PRESETS.map((p) => p.id), 'the menu is STYLE_PRESETS, Custom included');
      assert.deepEqual(options.map((o) => o.textContent), STYLE_PRESETS.map((p) => styleName(p.id, lang)));
      assert.equal(page.el('style').value, 'american-ale-ipa');
      assert.equal(page.el('target-vols').value, '2.4');
      assert.equal(page.el('temp-c').value, '');
      assert.equal(page.text('target-vols-hint'), lang === 'en' ? 'American ales and IPA: usually 2.2 to 2.7 volumes.' : 'เอลอเมริกันและ IPA: ปกติ 2.2 ถึง 2.7 วอลุ่ม');
      assert.ok(page.shown('result-prompt'));
      assert.equal(page.text('result-prompt'), PROMPT_FILL[lang]);
      assert.ok(!page.shown('result-values'));
      assert.ok(!page.shown('note-no-pressure'));
      assert.equal(page.text('note-no-pressure'), NO_PRESSURE[lang]);
      assert.ok(!page.shown('note-high-pressure'));
      assert.equal(page.text('note-high-pressure'), HIGH_NOTE[lang]);
      for (const id of Object.values(IDS)) {
        assert.ok(!page.shown(`${id}-error`), `#${id}-error hidden`);
        assert.equal(page.el(id).getAttribute('aria-invalid'), null);
        assert.equal(page.el(id).getAttribute('aria-describedby'), `${id}-hint`);
      }
      page.wait(ANNOUNCE_DELAY_MS * 3);
      assert.deepEqual(page.said, []);
      assert.equal(page.text('result-announce'), '');
    });

    for (const [tempC, targetVols, bar, psi] of REFERENCE_CASES) {
      const what = bar === null ? 'the no-pressure line' : `${bar} bar and ${psi} psi`;
      test(`${tempC} °C, ${targetVols} volumes: ${what} on the page`, async () => {
        const page = await openPage(lang);
        typeAll(page, { targetVols, tempC });
        assert.ok(!page.shown('result-prompt'));
        if (bar === null) {
          assert.ok(page.shown('note-no-pressure'));
          assert.ok(!page.shown('result-values'), 'no pressure figure');
        } else {
          assert.ok(page.shown('result-values'));
          assert.ok(!page.shown('note-no-pressure'));
          assert.equal(page.text('pressure-bar'), bar);
          assert.equal(page.text('pressure-psi'), psi);
        }
        assert.ok(!page.shown('note-high-pressure'), 'all five are at 2.0 bar or below');
      });
    }

    test('the high-pressure note sits in #result just above the figures, in the priming page\'s order, and starts hidden', () => {
      // Priming: prompt, high-pressure note, no-sugar line, figures. Keg:
      // prompt, high-pressure note, no-pressure line, figures. The note's own
      // bottom margin spaces it from the dark card below.
      const html = KEG_HTML[lang];
      const result = html.match(/<div id="result">([\s\S]*?)\n        <\/div>\n/)?.[1] ?? '';
      const ids = [...result.matchAll(/^ {10}<[a-z]+ [^>]*\bid="([^"]+)"/gm)].map((m) => m[1]);
      assert.deepEqual(ids, ['result-prompt', 'note-high-pressure', 'note-no-pressure', 'result-values']);
      assert.match(result, /<p class="note note--warning" id="note-high-pressure" hidden><\/p>/);
      const at = (id) => html.indexOf(`id="${id}"`);
      assert.ok(at('note-high-pressure') < at('result-announce'), 'before the screen-reader line');
      assert.doesNotMatch(html.match(/<p [^>]*id="note-high-pressure"[^>]*>/)[0], /aria-live|role=/, 'not a live region of its own');
    });

    test('the high-pressure note shows above 2.00 bar and hides again as the figure crosses back', async () => {
      const page = await openPage(lang);
      typeAll(page, { targetVols: '2.6', tempC: '19.8' });
      assert.equal(page.text('pressure-bar'), '2.00');
      assert.ok(!page.shown('note-high-pressure'), 'not at 2.00');
      page.type('temp-c', '19.87');
      assert.equal(page.text('pressure-bar'), '2.00');
      assert.ok(!page.shown('note-high-pressure'), 'not at 2.00, even when the pressure is just over 2.0 before rounding');
      page.type('temp-c', '20');
      assert.equal(page.text('pressure-bar'), '2.01');
      assert.ok(page.shown('note-high-pressure'), 'shown at 2.01');
      assert.ok(page.shown('result-values'), 'with the figures');
      page.type('temp-c', '30');
      assert.ok(page.shown('note-high-pressure'));
      page.type('temp-c', '4');
      assert.ok(!page.shown('note-high-pressure'), 'a cold keg: hidden again');
      page.type('temp-c', '30');
      page.type('temp-c', '45');
      assert.ok(!page.shown('note-high-pressure'), 'hidden with an error');
      page.type('temp-c', '0');
      page.type('target-vols', '1.5');
      assert.ok(page.shown('note-no-pressure'));
      assert.ok(!page.shown('note-high-pressure'), 'hidden with the no-pressure line');
    });

    test('the live region mentions the high-pressure note once, when it first shows', async () => {
      const page = await openPage(lang);
      typeAll(page, { targetVols: '2.6', tempC: '19.8' });
      page.wait(ANNOUNCE_DELAY_MS);
      assert.deepEqual(page.said, [announceLine(lang, '2.00', '29.0')], 'no note at 2.00');
      page.type('temp-c', '20');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.at(-1), `${announceLine(lang, '2.01', '29.2')} ${HIGH_NOTE[lang]}`);
      page.type('temp-c', '30');
      page.wait(ANNOUNCE_DELAY_MS);
      const r = calculateKeg({ targetVols: '2.6', tempC: '30' });
      assert.equal(page.said.at(-1), announceLine(lang, r.bar.toFixed(2), r.psi.toFixed(1)), 'still shown: not read again');
      assert.equal(page.said.filter((line) => line.includes(HIGH_NOTE[lang])).length, 1, 'read once');
      page.type('temp-c', '4');
      page.wait(ANNOUNCE_DELAY_MS);
      page.type('temp-c', '25');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.ok(page.said.at(-1).endsWith(` ${HIGH_NOTE[lang]}`), 'read again once it has hidden and come back');
      assert.equal(page.text('result-announce'), page.said.at(-1));
    });

    test('picking a style fills in its target and updates the figures; Custom keeps the target', async () => {
      const page = await openPage(lang);
      page.type('temp-c', '4');
      assert.equal(page.text('pressure-bar'), '0.74');
      page.pick('style', 'lager-pilsner');
      assert.equal(page.el('target-vols').value, '2.5');
      assert.equal(page.text('pressure-bar'), calculateKeg({ targetVols: '2.5', tempC: '4' }).bar.toFixed(2));
      page.pick('style', 'custom');
      assert.equal(page.el('target-vols').value, '2.5', 'Custom leaves the target as is');
      assert.equal(page.text('target-vols-hint'), t.customTargetHint);
      page.pick('style', 'british-ales');
      page.type('temp-c', '0');
      assert.equal(page.el('target-vols').value, '1.8');
      assert.ok(page.shown('result-values'), '1.8 volumes at 0 °C still needs a little pressure');
    });

    test('the no-pressure line shows and hides with the inputs', async () => {
      const page = await openPage(lang);
      typeAll(page, { targetVols: '1.5', tempC: '0' });
      assert.ok(page.shown('note-no-pressure'));
      assert.ok(!page.shown('result-values'));
      page.type('temp-c', '10');
      assert.ok(!page.shown('note-no-pressure'));
      assert.ok(page.shown('result-values'));
      page.type('temp-c', '45');
      assert.ok(!page.shown('note-no-pressure'), 'hidden with an error');
      assert.ok(!page.shown('result-values'));
    });

    for (const [field, code, input, en, th] of ERROR_CASES) {
      test(`${field} ${code} ${JSON.stringify(input)}: the message shows on #${IDS[field]}-error, the field is marked invalid and points to it`, async () => {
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
        assert.ok(!page.shown('note-no-pressure'), 'no line');
        assert.equal(page.text('result-prompt'), t.promptFix);
      });
    }

    test('both bad fields at once are marked; fixing them one by one clears each message and brings the figures back', async () => {
      const page = await openPage(lang);
      typeAll(page, { targetVols: '5', tempC: 'cold' });
      for (const id of Object.values(IDS)) assert.ok(page.shown(`${id}-error`), id);
      page.type('target-vols', '2.6');
      assert.ok(!page.shown('target-vols-error'));
      assert.equal(page.el('target-vols').getAttribute('aria-describedby'), 'target-vols-hint');
      assert.ok(page.shown('temp-c-error'));
      page.type('temp-c', '4');
      assert.ok(!page.shown('temp-c-error'));
      assert.equal(page.el('temp-c').getAttribute('aria-invalid'), null);
      assert.equal(page.text('pressure-bar'), '0.89');
      assert.equal(page.text('pressure-psi'), '12.9');
    });

    test('an empty temperature gets its message once it is left, not before', async () => {
      const page = await openPage(lang);
      page.type('target-vols', '2.6');
      assert.ok(!page.shown('temp-c-error'));
      page.leave('temp-c');
      assert.ok(page.shown('temp-c-error'));
      assert.equal(page.text('temp-c-error'), lang === 'en' ? MSG.tempEmpty : TH_MSG.tempEmpty);
    });

    test('the screen-reader line comes once, a moment after typing stops, and says only what changed', async () => {
      const page = await openPage(lang);
      page.type('temp-c', '1');
      page.type('temp-c', '10');
      page.wait(ANNOUNCE_DELAY_MS - 1);
      assert.deepEqual(page.said, [], 'nothing before the pause is over');
      page.wait(1);
      assert.deepEqual(page.said, [announceLine(lang, '1.12', '16.3')]);
      assert.equal(page.pendingTimers(), 0);

      // The same figures again: nothing new is read out.
      page.type('temp-c', '10.0');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.length, 1);

      // A new error is read word for word.
      page.type('temp-c', '38');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.at(-1), lang === 'en' ? MSG.tempRange : TH_MSG.tempRange);

      // No extra pressure needed: that line is read.
      page.type('temp-c', '0');
      page.type('target-vols', '1.5');
      page.wait(ANNOUNCE_DELAY_MS);
      assert.equal(page.said.at(-1), NO_PRESSURE[lang]);

      // A style pick is read out after the pause too.
      page.pick('style', 'stout-porter');
      page.wait(ANNOUNCE_DELAY_MS);
      const r = calculateKeg({ targetVols: '2.0', tempC: '0' });
      assert.equal(page.said.at(-1), announceLine(lang, r.bar.toFixed(2), r.psi.toFixed(1)));
      assert.equal(page.text('result-announce'), page.said.at(-1));
    });

    test('the figures are painted at once, without waiting for the screen-reader pause', async () => {
      const page = await openPage(lang);
      typeAll(page, { targetVols: '2.0', tempC: '2.2' });
      assert.equal(page.text('pressure-bar'), '0.35');
      assert.equal(page.text('pressure-psi'), '5.1');
      assert.deepEqual(page.said, []);
    });
  });
}
