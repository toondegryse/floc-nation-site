// Tests for the Thai and English text (T15): docs/js/i18n.js, the Thai style
// guides in docs/js/styles.js, computeView() with lang 'th', and THAI.md.
// The Thai page itself is tested in pages.test.js (static HTML) and
// calculator.test.js (stand-in DOM). Node's built-in runner only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { LANGS, TEXT, fill, langOf, textFor } from '../docs/js/i18n.js';
import { STYLE_GUIDES, STYLE_GUIDES_TH, guideForStyle } from '../docs/js/styles.js';
import { computeView, errorMessage, styleGuideView, styleName } from '../docs/js/calculator.js';
import { ERROR_CODES, PrimingInputError, STYLE_PRESETS, calculatePriming } from '../docs/js/priming.js';

const THAI = /[฀-๿]/;
const THAI_MD = readFileSync(new URL('../THAI.md', import.meta.url), 'utf8');
const TH_DIR = new URL('../docs/th/', import.meta.url);

const slots = (template) => [...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

/**
 * Every string in a nested object, with its path. keys is the path as a
 * list, since some keys have a dot in them ('litres.over-limit').
 */
function strings(obj, path = []) {
  const out = [];
  for (const [key, value] of Object.entries(obj ?? {})) {
    if (typeof value === 'string') out.push({ path: [...path, key].join('.'), keys: [...path, key], value });
    else if (value && typeof value === 'object') out.push(...strings(value, [...path, key]));
  }
  return out;
}

// Reference cases from PROJECT.md, plus table sugar and the two safety notes.
const CASES = [
  { litres: '20', tempC: '20', targetVols: '2.4' },
  { litres: '10', tempC: '25', targetVols: '2.6' },
  { litres: '23', tempC: '30', targetVols: '3.5' },
  { litres: '20', tempC: '20', targetVols: '2.4', sugar: 'table' },
  { litres: '20', tempC: '20', targetVols: '0.5' },
  { litres: '20', tempC: '4', targetVols: '2.4', bottleSize: '640' },
];

// Input that reaches each error the page can meet.
const BAD_INPUT = [
  { litres: '' },
  { litres: 'abc' },
  { litres: '0' },
  { litres: '-2' },
  { tempC: '' },
  { tempC: 'warm' },
  { tempC: '45' },
  { tempC: '-1' },
  { targetVols: '' },
  { targetVols: 'x' },
  { targetVols: '0' },
  { bottleSize: 'custom', customBottleMl: '' },
  { bottleSize: 'custom', customBottleMl: 'big' },
  { bottleSize: 'custom', customBottleMl: '0' },
  { bottleSize: 'custom', customBottleMl: '30000' },
  { sugar: 'honey' },
  // Upper limits (T21)
  { litres: '10000.01' },
  { targetVols: '10.01' },
  { litres: '100', bottleSize: 'custom', customBottleMl: '20000.01' },
];

// Input just over each upper limit (T21), the field it marks, and the limit
// as the message gives it: the way the field takes it, with no comma (T22).
const OVER_LIMIT = [
  { input: { litres: '10000.01' }, field: 'litres', figure: '10000' },
  { input: { litres: '100', bottleSize: 'custom', customBottleMl: '20000.01' }, field: 'customBottleMl', figure: '20000' },
  { input: { targetVols: '10.01' }, field: 'targetVols', figure: '10' },
];
const GOOD = { litres: '20', tempC: '20', targetVols: '2.4' };

// ==========================================================================
// The dictionary
// ==========================================================================

describe('i18n.js dictionary (T15)', () => {
  test('there are two languages, English and Thai', () => {
    assert.deepEqual([...LANGS], ['en', 'th']);
  });

  test('Thai has every key English has', () => {
    assert.deepEqual(Object.keys(TEXT.th).sort(), Object.keys(TEXT.en).sort());
  });

  test('each Thai template has the same {slots} as its English one', () => {
    for (const { path, keys, value } of strings(TEXT.en)) {
      const th = keys.reduce((o, k) => o?.[k], TEXT.th);
      assert.equal(typeof th, 'string', `th.${path} is missing`);
      assert.deepEqual(slots(th), slots(value), path);
    }
  });

  test('every Thai string has Thai letters in it', () => {
    for (const { path, value } of strings(TEXT.th)) {
      // Skip separators and templates that are only slots, like '{range}'.
      if (!/\p{L}/u.test(value.replace(/\{\w+\}/g, ''))) continue;
      assert.match(value, THAI, path);
    }
  });

  test('Thai has a name for every beer style', () => {
    assert.deepEqual(Object.keys(TEXT.th.styleNames).sort(), STYLE_PRESETS.map((p) => p.id).sort());
    for (const p of STYLE_PRESETS) assert.match(styleName(p.id, 'th'), THAI, p.id);
  });

  test('English style names stay the STYLE_PRESETS names', () => {
    for (const p of STYLE_PRESETS) assert.equal(styleName(p.id, 'en'), p.name);
    assert.equal(styleName('no-such-style', 'th'), null);
  });

  test('textFor gives English for anything that is not "th"', () => {
    assert.equal(textFor('th'), TEXT.th);
    for (const lang of ['en', 'EN', 'fr', '', undefined, null, '__proto__']) assert.equal(textFor(lang), TEXT.en);
  });

  test('fill puts values in the slots and leaves unknown slots as they are', () => {
    assert.equal(fill('{a} and {b}', { a: 1, b: 'two' }), '1 and two');
    assert.equal(fill('{a} {missing}', { a: 'x' }), 'x {missing}');
    assert.equal(fill('{toString}', {}), '{toString}');
  });
});

describe('langOf reads the page language from <html lang> (T15)', () => {
  const docWith = (lang) => ({ documentElement: { getAttribute: (n) => (n === 'lang' ? lang : null) } });

  test('lang="th" and lang="th-TH" give Thai', () => {
    assert.equal(langOf(docWith('th')), 'th');
    assert.equal(langOf(docWith('th-TH')), 'th');
    assert.equal(langOf(docWith('TH')), 'th');
  });

  test('English, other languages, no lang and no document give English', () => {
    for (const lang of ['en', 'en-GB', 'thx', 'fr', '', null]) assert.equal(langOf(docWith(lang)), 'en', String(lang));
    assert.equal(langOf(undefined), 'en');
    assert.equal(langOf({}), 'en');
  });
});

// ==========================================================================
// computeView in Thai
// ==========================================================================

describe('computeView in Thai gives the English numbers with Thai words (T15)', () => {
  for (const c of CASES) {
    test(`same figures and notes for ${JSON.stringify(c)}`, () => {
      const en = computeView(c);
      const th = computeView(c, { lang: 'th' });
      assert.equal(th.hasResult, en.hasResult);
      assert.equal(th.batchText, en.batchText);
      assert.equal(th.perBottleText, en.perBottleText);
      assert.deepEqual(th.result, en.result);
      assert.equal(th.notes.length, en.notes.length);
      assert.deepEqual(
        th.notes.map((n) => (n === TEXT.th.notes.highPressure ? 'high' : n === TEXT.th.notes.noSugarNeeded ? 'none' : n)),
        en.notes.map((n) => (n === TEXT.en.notes.highPressure ? 'high' : n === TEXT.en.notes.noSugarNeeded ? 'none' : n)),
      );
    });
  }

  test('the Thai labels, hint and residual line are Thai, with every slot filled', () => {
    const v = computeView({ ...GOOD, bottleSize: '500' }, { lang: 'th' });
    for (const [key, value] of Object.entries({
      batchLabel: v.batchLabel,
      perBottleLabel: v.perBottleLabel,
      residualText: v.residualText,
      targetHint: v.targetHint,
    })) {
      assert.match(value, THAI, key);
      assert.doesNotMatch(value, /[{}]/, key);
    }
    assert.equal(v.perBottleLabel, 'เดกซ์โทรสต่อขวด 500 มล.');
  });

  test('a target outside the style range says so in Thai', () => {
    const v = computeView({ ...GOOD, targetVols: '3.0' }, { lang: 'th' });
    assert.equal(v.targetHint, 'เอลอเมริกันและ IPA: ปกติ 2.2 ถึง 2.7 วอลุ่ม ค่าเป้าหมายของคุณอยู่นอกช่วงนี้');
  });

  test('the prompt names the missing fields in Thai', () => {
    const v = computeView({ litres: '', tempC: '' }, { lang: 'th', touched: new Set() });
    assert.equal(v.prompt, 'กรอกปริมาณเบียร์ และอุณหภูมิสูงสุด เพื่อดูว่าต้องใส่น้ำตาลเท่าไร');
  });

  test('a lang other than "th" gives the English view', () => {
    assert.deepEqual(computeView(GOOD, { lang: 'fr' }), computeView(GOOD));
    assert.deepEqual(computeView(GOOD, { lang: 'en' }), computeView(GOOD));
  });
});

describe('every input error has its own Thai message (T15)', () => {
  for (const bad of BAD_INPUT) {
    test(`Thai message for ${JSON.stringify(bad)}`, () => {
      const en = computeView({ ...GOOD, ...bad });
      const th = computeView({ ...GOOD, ...bad }, { lang: 'th' });
      assert.ok(Object.keys(en.errors).length > 0, 'English shows an error');
      assert.deepEqual(Object.keys(th.errors).sort(), Object.keys(en.errors).sort(), 'same fields marked');
      for (const message of Object.values(th.errors)) {
        assert.match(message, THAI);
        assert.notEqual(message, TEXT.th.errorFallback, 'not the catch-all message');
        assert.doesNotMatch(message, /[{}]/);
      }
    });
  }

  test('each Thai error key names a real field and error code', () => {
    const fields = new Set(['litres', 'tempC', 'targetVols', 'bottleMl', 'sugar']);
    for (const key of Object.keys(TEXT.th.errors)) {
      const [field, code] = key.split('.');
      assert.ok(fields.has(field), key);
      assert.ok(ERROR_CODES.includes(code), key);
    }
  });

  for (const { input, field, figure } of OVER_LIMIT) {
    test(`over the limit (${field}): the Thai message gives the same limit, ${figure}, as the English one (T21)`, () => {
      const en = computeView({ ...GOOD, ...input }).errors[field];
      const th = computeView({ ...GOOD, ...input }, { lang: 'th' }).errors[field];
      assert.ok(en.includes(` ${figure} `), en);
      assert.ok(th.includes(` ${figure} `), th);
      assert.deepEqual(th.match(/[\d,.]+\d/g), en.match(/[\d,.]+\d/g), 'same figures');
    });
  }

  test('the Thai over-limit messages come from i18n.js with {max} filled in (T21)', () => {
    const cases = [
      ['litres', 'ปริมาณเบียร์ต้องไม่เกิน 10000 ลิตร'],
      ['bottleMl', 'ขนาดขวดต้องไม่เกิน 20000 มล.'],
      ['targetVols', 'CO2 เป้าหมายต้องไม่เกิน 10 วอลุ่ม'],
    ];
    for (const [field, message] of cases) {
      assert.match(TEXT.th.errors[`${field}.over-limit`], /\{max\}/, field);
      assert.equal(errorMessage(new PrimingInputError('', field, 'over-limit'), 'th'), message);
    }
  });

  // T22 put the English limit messages in i18n.js, since priming.js wrote
  // its limits with a comma. T23 moved the plain digits into priming.js,
  // so the English page takes the module's message again.
  test('the English over-limit messages are priming.js\'s own, with no comma (T22, T23)', () => {
    const cases = [
      ['litres', { ...GOOD, litres: '10001' }, 'Beer volume must be 10000 litres or less.'],
      ['bottleMl', { ...GOOD, litres: '100', bottleMl: '20001' }, 'Bottle size must be 20000 ml or less.'],
      ['targetVols', { ...GOOD, targetVols: '11' }, 'Target CO2 must be 10 volumes or less.'],
    ];
    for (const [field, inputs, message] of cases) {
      let err = null;
      try {
        calculatePriming(inputs);
      } catch (e) {
        err = e;
      }
      assert.ok(err instanceof PrimingInputError, field);
      assert.equal(err.code, 'over-limit', field);
      assert.equal(err.message, message, 'the module\'s message');
      assert.doesNotMatch(err.message, /\d,\d/, field);
      // The page shows the module's message as it is.
      assert.equal(errorMessage(err), message);
      assert.equal(errorMessage(err, 'en'), message);
      assert.equal(errorMessage(new PrimingInputError('from priming.js', field, 'over-limit'), 'en'), 'from priming.js');
    }
  });

  test('English has no error words of its own; every error keeps the module message (T22, T23)', () => {
    assert.equal(TEXT.en.errors, null);
    for (const [field, code] of [
      ['litres', 'empty'], ['tempC', 'out-of-range'], ['bottleMl', 'too-big'],
      ['litres', 'over-limit'], ['targetVols', 'over-limit'], ['bottleMl', 'over-limit'], ['batchGrams', 'over-limit'],
    ]) {
      assert.equal(errorMessage(new PrimingInputError('module words', field, code), 'en'), 'module words', `${field}.${code}`);
    }
  });

  for (const lang of ['en', 'th']) {
    test(`${lang === 'en' ? 'English' : 'Thai'}: the limit each over-limit message gives can be typed into its field as it is, and gives figures (T22)`, () => {
      for (const { input, field } of OVER_LIMIT) {
        const message = computeView({ ...GOOD, ...input }, { lang }).errors[field];
        const figures = message.replace(/CO2/g, '').match(/\d[\d.,]*/g);
        assert.equal(figures.length, 1, `one figure in "${message}"`);
        const v = computeView({ ...GOOD, ...input, [field]: figures[0] }, { lang });
        assert.deepEqual(v.errors, {}, `typing "${figures[0]}" into ${field}`);
        assert.equal(v.hasResult, true, `figures for ${field} = ${figures[0]}`);
      }
    });

    test(`${lang === 'en' ? 'English' : 'Thai'}: no error message the page can show writes a number with a thousands comma (T22)`, () => {
      const inputs = [...BAD_INPUT, ...OVER_LIMIT.map((o) => o.input), { litres: '1e308', targetVols: '1e307', bottleSize: 'custom', customBottleMl: '1e300' }];
      for (const bad of inputs) {
        for (const message of Object.values(computeView({ ...GOOD, ...bad }, { lang }).errors)) {
          assert.doesNotMatch(message, /\d,\d/, `${JSON.stringify(bad)}: ${message}`);
        }
      }
    });
  }

  test('the Thai temperature message still gets 0 and 40 °C (T21 changed how {min} and {max} are filled)', () => {
    const err = new PrimingInputError('', 'tempC', 'out-of-range');
    assert.equal(errorMessage(err, 'th'), 'อุณหภูมิต้องอยู่ระหว่าง 0 ถึง 40 °C');
  });

  test('the "check the numbers" prompt is Thai on the Thai page (T21)', () => {
    const v = computeView({ ...GOOD, bottleSize: 'custom', customBottleMl: '1e-322' }, { lang: 'th' });
    assert.equal(v.prompt, TEXT.th.promptCheck);
    assert.match(v.prompt, THAI);
  });

  test('an error with no Thai message gets the Thai catch-all, and English keeps the module message', () => {
    const err = new PrimingInputError('Batch sugar must be a number.', 'batchGrams', 'not-number');
    assert.equal(errorMessage(err, 'th'), TEXT.th.errorFallback);
    assert.equal(errorMessage(err, 'en'), 'Batch sugar must be a number.');
    assert.equal(errorMessage(err), 'Batch sugar must be a number.');
  });
});

// ==========================================================================
// Thai style guides
// ==========================================================================

describe('Thai style guides (T15)', () => {
  test('STYLE_GUIDES_TH has the same styles as STYLE_GUIDES', () => {
    assert.deepEqual(Object.keys(STYLE_GUIDES_TH).sort(), Object.keys(STYLE_GUIDES).sort());
  });

  test('each Thai guide has the same number of lines, and a feel exactly where English has one', () => {
    for (const id of Object.keys(STYLE_GUIDES)) {
      assert.equal(STYLE_GUIDES_TH[id].points.length, STYLE_GUIDES[id].points.length, id);
      assert.equal(STYLE_GUIDES_TH[id].feel === null, STYLE_GUIDES[id].feel === null, id);
    }
  });

  test('every Thai guide line is Thai', () => {
    for (const p of STYLE_PRESETS) {
      for (const point of styleGuideView(p.id, 'th').points) {
        assert.match(point.label, THAI, p.id);
        assert.match(point.text, THAI, `${p.id}: ${point.label}`);
      }
    }
  });

  test('the Thai guide has as many lines as the English one for every style', () => {
    for (const p of STYLE_PRESETS) {
      assert.equal(styleGuideView(p.id, 'th').points.length, styleGuideView(p.id).points.length, p.id);
    }
  });

  test('the Thai guide gives the same figures as the English one', () => {
    const figures = (pts) => pts.flatMap((x) => x.text.match(/\d+(\.\d+)?/g) ?? []).sort();
    for (const p of STYLE_PRESETS) {
      assert.deepEqual(figures(styleGuideView(p.id, 'th').points), figures(styleGuideView(p.id).points), p.id);
    }
  });

  test('guideForStyle picks the language, and English stays the default', () => {
    assert.equal(guideForStyle('wheat'), STYLE_GUIDES.wheat);
    assert.equal(guideForStyle('wheat', 'th'), STYLE_GUIDES_TH.wheat);
    assert.equal(guideForStyle('toString', 'th'), null);
  });
});

// ==========================================================================
// THAI.md, the list for the native-speaker check
// ==========================================================================

describe('THAI.md lists every Thai string (T15)', () => {
  test('every Thai string in i18n.js is in THAI.md', () => {
    for (const { path, value } of strings(TEXT.th)) {
      if (!THAI.test(value)) continue;
      assert.ok(THAI_MD.includes(value), `${path}: ${value}`);
    }
  });

  test('every Thai style guide line is in THAI.md', () => {
    for (const [id, g] of Object.entries(STYLE_GUIDES_TH)) {
      for (const s of [g.feel, ...g.points.flatMap((p) => [p.label, p.text])].filter(Boolean)) {
        assert.ok(THAI_MD.includes(s), `${id}: ${s}`);
      }
    }
  });

  test('every piece of Thai text on the Thai pages is in THAI.md', () => {
    for (const file of readdirSync(TH_DIR).filter((f) => f.endsWith('.html'))) {
      const html = readFileSync(new URL(file, TH_DIR), 'utf8');
      const pieces = [
        ...html.replace(/<script\b[\s\S]*?<\/script>/gi, '').split(/<[^>]*>/),
        ...[...html.matchAll(/\s(?:content|aria-label)="([^"]*)"/g)].map((m) => m[1]),
      ]
        .map((s) => s.replace(/\s+/g, ' ').trim())
        .filter((s) => THAI.test(s));
      for (const piece of pieces) assert.ok(THAI_MD.includes(piece), `${file}: ${piece}`);
    }
  });
});

// ==========================================================================
// T22 tester: each Thai string sits next to its own English one in THAI.md,
// not just somewhere in the file. Error rows give the field and problem,
// e.g. (litres.over-limit), and the catch-all reads (any other input
// problem), as THAI.md's notes say. English style names are STYLE_PRESETS'.
// ==========================================================================

describe('THAI.md pairs each Thai string in i18n.js with its English one (T22 tester)', () => {
  const I18N_HEADING = '## Text the calculator writes while you type (`docs/js/i18n.js`)';
  // Strings added later sit in a dated section, e.g. "## Added Sun 29 Nov
  // (T27)", in their own table headed "### ... (`docs/js/i18n.js`)" (T27).
  // Every table under such a heading counts as THAI.md's i18n.js table.
  const I18N_TABLE_HEADING = /^#{2,3} .*\(`docs\/js\/i18n\.js`\)$/;
  const i18nTable = () => {
    assert.ok(THAI_MD.split('\n').includes(I18N_HEADING), `THAI.md has "${I18N_HEADING}"`);
    const rows = [];
    let inTable = false;
    for (const line of THAI_MD.split('\n')) {
      if (line.startsWith('#')) inTable = I18N_TABLE_HEADING.test(line);
      else if (inTable && line.startsWith('| ') && !line.startsWith('| English |')) rows.push(line);
    }
    return rows;
  };
  /** The English THAI.md lists next to a Thai string at this path in TEXT.th. */
  const englishFor = (keys) => {
    if (keys[0] === 'errors') return `(${keys[1]})`;
    // The ABV calculator's errors (T28), e.g. (og.points): English comes from abv.js.
    // The keg calculator's errors (T32), e.g. (tempC.out-of-range): English comes from keg.js.
    // The refractometer calculator's errors (T33), e.g. (finalBrix.gravity): English comes from refractometer.js.
    // The unit converter's errors (T34), e.g. (usGallons.out-of-range): English comes from units.js.
    if (['abv', 'keg', 'refractometer', 'units'].includes(keys[0]) && keys[1] === 'errors') return `(${keys[2]})`;
    if (keys[0] === 'errorFallback') return '(any other input problem)';
    if (keys[0] === 'styleNames') return STYLE_PRESETS.find((p) => p.id === keys[1])?.name;
    return keys.reduce((o, k) => o?.[k], TEXT.en);
  };

  test('every Thai string in i18n.js has its English partner on the same row of THAI.md\'s i18n.js table', () => {
    const rows = new Set(i18nTable());
    const missing = [];
    for (const { path, keys, value } of strings(TEXT.th)) {
      const en = englishFor(keys);
      assert.equal(typeof en, 'string', `${path}: no English partner in i18n.js`);
      if (!rows.has(`| ${en} | ${value} |`)) missing.push(`${path}: | ${en} | ${value} |`);
    }
    assert.deepEqual(missing, []);
  });

  test('the screen-reader line (announceResult) is in THAI.md next to its English one', () => {
    assert.ok(i18nTable().includes(`| ${TEXT.en.announceResult} | ${TEXT.th.announceResult} |`));
  });

  test('every row of THAI.md\'s i18n.js table is still a Thai string in i18n.js', () => {
    const thai = new Set(strings(TEXT.th).map((s) => s.value));
    const stale = i18nTable().filter((row) => !thai.has(row.slice(2, -2).split(' | ').slice(1).join(' | ')));
    assert.deepEqual(stale, []);
  });
});
