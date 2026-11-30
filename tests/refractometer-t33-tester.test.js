// T33 tester checks: the refractometer calculator in English and Thai.
//
// These fill gaps the builder's tests leave, and check the maths a second
// way. The reference cases are read from PROJECT.md's "Refractometer
// reference" table itself and worked out here from its formulas (Brix ÷
// factor, the SG formula, Terrill's cubic, ABV = (OG − FG) × 131.25,
// attenuation = (OG − FG) ÷ (OG − 1) × 100), not copied from
// refractometer.js or another test. The page checks run the page's own pure
// part, computeRefractometerView(), against a small model of the ticket's
// rules written here: which fields get a message, when the cubic's errors
// show, and which figures appear.
//
// Checked in a real browser too (Chromium, 360 and 320 px, keyboard only,
// print on A4 and Letter); that run is in the T33 tester report, not here:
// npm test has no browser.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { RefractometerInputError, calculateRefractometer } from '../docs/js/refractometer.js';
import { DEFAULT_VALUES, computeRefractometerView, refractometerAnnouncement } from '../docs/js/refractometer-page.js';
import { computeAbvView } from '../docs/js/abv-page.js';
import { TEXT, fill } from '../docs/js/i18n.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const PROJECT = read('../PROJECT.md');
const THAI_MD = read('../THAI.md');
const LANGS = ['en', 'th'];
const PAGE_HTML = { en: read('../docs/refractometer.html'), th: read('../docs/th/refractometer.html') };
const ABV_HTML = { en: read('../docs/abv.html'), th: read('../docs/th/abv.html') };

// ==========================================================================
// PROJECT.md "Refractometer reference": the formulas and the table
// ==========================================================================

function refractometerSection() {
  const from = PROJECT.indexOf('### Refractometer reference');
  assert.ok(from >= 0, 'PROJECT.md has "### Refractometer reference"');
  return PROJECT.slice(from, PROJECT.indexOf('\n### ', from + 1));
}

/** The table rows, as { ob, fb, factor, og, fg, abv }, each cell as text ('' for "–"). */
function referenceTable() {
  const lines = refractometerSection().split('\n').filter((l) => l.startsWith('| '));
  assert.equal(lines[0], '| Original Brix | Final Brix | Factor | OG | FG | ABV % |');
  // lines[0] is the header; the |---| row does not start with "| ".
  return lines.slice(1).map((l) => {
    const [ob, fb, factor, og, fg, abv] = l.slice(2, -2).split(' | ').map((c) => (c === '–' ? '' : c));
    return { ob, fb, factor, og, fg, abv };
  });
}

// PROJECT.md's formulas, worked out here. b, bo and bf are Brix ÷ factor.
const sgFrom = (b) => 1 + b / (258.6 - (b / 258.2) * 227.1);
const terrill = (bo, bf) =>
  1.0 - 0.0044993 * bo + 0.011774 * bf + 0.00027581 * bo ** 2 - 0.0012717 * bf ** 2 - 0.00000728 * bo ** 3 + 0.000063293 * bf ** 3;
const abvOf = (og, fg) => (og - fg) * 131.25;
const attenuationOf = (og, fg) => ((og - fg) / (og - 1)) * 100;

/** The ticket's model: OG, and FG, ABV and attenuation when there is a final Brix. */
function model(ob, fb, factor = 1.04) {
  const og = sgFrom(ob / factor);
  if (fb === null || fb === undefined) return { og, fg: null, abv: null, attenuation: null };
  const fg = terrill(ob / factor, fb / factor);
  return { og, fg, abv: abvOf(og, fg), attenuation: attenuationOf(og, fg) };
}

const view = (raw, lang = 'en') => computeRefractometerView(raw, { lang });
const errorOf = (inputs) => {
  try {
    calculateRefractometer(inputs);
  } catch (err) {
    if (err instanceof RefractometerInputError) return err;
    throw err;
  }
  return null;
};

describe('T33 tester: the PROJECT.md refractometer reference cases, read from the table and worked out here', () => {
  test('PROJECT.md lists four cases, and its own formulas give its OG, FG and ABV to the figures it shows', () => {
    const rows = referenceTable();
    assert.equal(rows.length, 4);
    for (const r of rows) {
      const m = model(Number(r.ob), r.fb === '' ? null : Number(r.fb), Number(r.factor));
      assert.equal(m.og.toFixed(4), r.og, `OG for ${r.ob} / ${r.fb || '–'} at ${r.factor}`);
      if (r.fb !== '') {
        assert.equal(m.fg.toFixed(4), r.fg, `FG for ${r.ob} / ${r.fb}`);
        assert.equal(m.abv.toFixed(2), r.abv, `ABV for ${r.ob} / ${r.fb}`);
      }
    }
  });

  for (const r of referenceTable()) {
    const label = `${r.ob} Brix${r.fb ? ` / ${r.fb} Brix` : ''} at ${r.factor}`;
    test(`refractometer.js: ${label} gives the formulas' figures, unrounded (within 1e-12)`, () => {
      const got = calculateRefractometer({ originalBrix: r.ob, finalBrix: r.fb, correctionFactor: r.factor });
      const m = model(Number(r.ob), r.fb === '' ? null : Number(r.fb), Number(r.factor));
      assert.ok(Math.abs(got.og - m.og) < 1e-12, `og ${got.og} vs ${m.og}`);
      if (r.fb === '') {
        assert.deepEqual([got.fg, got.abvPercent, got.attenuationPercent], [null, null, null]);
      } else {
        assert.ok(Math.abs(got.fg - m.fg) < 1e-12, `fg ${got.fg} vs ${m.fg}`);
        assert.ok(Math.abs(got.abvPercent - m.abv) < 1e-9, `abv ${got.abvPercent} vs ${m.abv}`);
        assert.ok(Math.abs(got.attenuationPercent - m.attenuation) < 1e-9, `attenuation ${got.attenuationPercent} vs ${m.attenuation}`);
      }
    });

    for (const lang of LANGS) {
      test(`${lang}: the page shows ${label} as PROJECT.md does (OG and FG 4 decimals, ABV 2, attenuation 1)`, () => {
        const v = view({ originalBrix: r.ob, finalBrix: r.fb, correctionFactor: r.factor }, lang);
        const m = model(Number(r.ob), r.fb === '' ? null : Number(r.fb), Number(r.factor));
        assert.deepEqual(v.errors, {});
        assert.equal(v.prompt, '');
        assert.equal(v.ogText, r.og);
        assert.equal(v.hasFinal, r.fb !== '');
        assert.equal(v.fgText, r.fg);
        assert.equal(v.abvText, r.abv);
        assert.equal(v.attenuationText, r.fb === '' ? '' : m.attenuation.toFixed(1));
      });
    }
  }

  test('the two cases with a final reading show 74.2 % and 77.6 % apparent attenuation', () => {
    assert.equal(view({ originalBrix: '12.5', finalBrix: '6.5' }).attenuationText, '74.2');
    assert.equal(view({ originalBrix: '15', finalBrix: '7.5' }).attenuationText, '77.6');
  });

  test('the 12 Brix row is a factor of 1.00, and the default 1.04 gives a lower OG (1.0464)', () => {
    assert.equal(view({ originalBrix: '12', correctionFactor: '1.00' }).ogText, '1.0484');
    assert.equal(sgFrom(12 / 1.04).toFixed(4), '1.0464');
    assert.equal(view({ originalBrix: '12', correctionFactor: '1.04' }).ogText, '1.0464');
    assert.equal(view({ originalBrix: '12' }).ogText, '1.0464');
  });
});

// ==========================================================================
// The correction factor: default 1.04, editable, 1.00 to 1.10
// ==========================================================================

describe('T33 tester: the correction factor is 1.04 unless changed, and takes 1.00 to 1.10', () => {
  test('the page opens with 1.04 in the factor field, and a missing factor is 1.04', () => {
    // initPage writes DEFAULT_VALUES.correctionFactor into the field (seen in Chromium too).
    assert.equal(DEFAULT_VALUES.correctionFactor, '1.04');
    assert.equal(view({ originalBrix: '12.5' }).ogText, '1.0485');
    assert.equal(view({ originalBrix: '12.5' }).ogText, view({ originalBrix: '12.5', correctionFactor: '1.04' }).ogText);
  });

  for (const k of ['1', '1.0', '1.00', '1.000', '1.05', '1.1', '1.10', '1.100', ' 1.04 ']) {
    test(`a factor of "${k}" is taken and divides each reading`, () => {
      const got = calculateRefractometer({ originalBrix: '12.5', finalBrix: '6.5', correctionFactor: k });
      const m = model(12.5, 6.5, Number(k));
      assert.ok(Math.abs(got.og - m.og) < 1e-12);
      assert.ok(Math.abs(got.fg - m.fg) < 1e-12);
    });
  }

  for (const k of ['0.9999', '0.99', '0', '-1.04', '1.1001', '1.11', '1.2', '2', '104']) {
    test(`a factor of "${k}" gets the 1.00 to 1.10 message on the factor only, and no figures`, () => {
      const v = view({ originalBrix: '12.5', finalBrix: '6.5', correctionFactor: k });
      assert.deepEqual(Object.keys(v.errors), ['correctionFactor']);
      assert.equal(v.errors.correctionFactor, 'Correction factor must be between 1.00 and 1.10.');
      assert.equal(v.hasResult, false);
      assert.equal(v.ogText, '');
    });
  }

  test('Thai: an out-of-range factor gets the Thai message with 1.00 and 1.10', () => {
    const v = view({ originalBrix: '12.5', correctionFactor: '1.2' }, 'th');
    assert.equal(v.errors.correctionFactor, 'ค่าปรับแก้เวิร์ตต้องอยู่ระหว่าง 1.00 ถึง 1.10');
  });

  test('a blank factor (even only spaces) is 1.04, with no message', () => {
    for (const k of ['', '   ']) {
      const v = view({ originalBrix: '15', finalBrix: '7.5', correctionFactor: k });
      assert.deepEqual(v.errors, {});
      assert.deepEqual([v.ogText, v.fgText, v.abvText], ['1.0587', '1.0131', '5.97']);
    }
  });
});

// ==========================================================================
// Brix limits and the gravity look-alike band
// ==========================================================================

describe('T33 tester: the Brix limits, at the edges', () => {
  const ok = (raw) => assert.deepEqual(view(raw).errors, {}, JSON.stringify(raw));
  const marked = (raw, field, re) => {
    const v = view(raw);
    assert.deepEqual(Object.keys(v.errors), [field], JSON.stringify(raw));
    assert.match(v.errors[field], re, JSON.stringify(raw));
    assert.equal(v.hasResult, false);
  };

  test('original Brix of 0.001, 0.97, 1.21 and 40 are taken', () => {
    for (const ob of ['0.001', '0.97', '1.21', '40']) ok({ originalBrix: ob });
  });

  test('original Brix of 0, -0, -1 and 40.0001 are out of range on the original only', () => {
    for (const ob of ['0', '-0', '-1', '40.0001', '41']) marked({ originalBrix: ob }, 'originalBrix', /^Original Brix must be more than 0 and at most 40\.$/);
  });

  test('a final Brix of 0 is taken (original 5 Brix: FG 0.9926)', () => {
    const v = view({ originalBrix: '5', finalBrix: '0' });
    assert.deepEqual(v.errors, {});
    assert.equal(v.fgText, model(5, 0).fg.toFixed(4));
  });

  test('"-0" as the final Brix shows the same figures as 0, never a "-"', () => {
    const neg = view({ originalBrix: '5', finalBrix: '-0' });
    const zero = view({ originalBrix: '5', finalBrix: '0' });
    assert.deepEqual(neg.errors, {});
    assert.deepEqual([neg.ogText, neg.fgText, neg.abvText, neg.attenuationText], [zero.ogText, zero.fgText, zero.abvText, zero.attenuationText]);
    for (const t of [neg.ogText, neg.fgText, neg.abvText, neg.attenuationText]) assert.doesNotMatch(t, /^-/);
  });

  test('a final Brix of -0.0001 is out of range on the final only', () => {
    marked({ originalBrix: '12.5', finalBrix: '-0.0001' }, 'finalBrix', /^Final Brix must be between 0 and 40\.$/);
  });

  test('a final Brix of 40.0001 is out of range, not "higher than the original"', () => {
    marked({ originalBrix: '12.5', finalBrix: '40.0001' }, 'finalBrix', /^Final Brix must be between 0 and 40\.$/);
  });
});

describe('T33 tester: a gravity typed in a Brix field (0.98 to 1.2) gets the hint', () => {
  const HINT = { en: 'That looks like a gravity reading. Enter the Brix figure, for example 12.5.', th: TEXT.th.refractometer.errors['originalBrix.gravity'] };

  for (const lang of LANGS) {
    test(`${lang}: 0.98, 1.000, 1.050, 1.2 and 1.20 in the original Brix get the hint on that field only`, () => {
      for (const ob of ['0.98', '1.000', '1.050', '1.2', '1.20']) {
        const v = view({ originalBrix: ob }, lang);
        assert.deepEqual(v.errors, { originalBrix: HINT[lang] }, ob);
      }
    });

    test(`${lang}: 1.010 in the final Brix gets the hint on the final only, and no figures`, () => {
      const v = view({ originalBrix: '12.5', finalBrix: '1.010' }, lang);
      assert.deepEqual(Object.keys(v.errors), ['finalBrix']);
      assert.equal(v.errors.finalBrix, lang === 'en' ? HINT.en : TEXT.th.refractometer.errors['finalBrix.gravity']);
      assert.equal(v.hasResult, false);
    });
  }

  test('0.979 and 1.201 are Brix, not the hint (original 0.979 gives OG 1.0038 at 1.04)', () => {
    assert.deepEqual(view({ originalBrix: '0.979' }).errors, {});
    assert.equal(view({ originalBrix: '0.979' }).ogText, sgFrom(0.979 / 1.04).toFixed(4));
    assert.deepEqual(view({ originalBrix: '1.201' }).errors, {});
  });

  test('a gravity in both Brix fields gets the hint on both', () => {
    const v = view({ originalBrix: '1.050', finalBrix: '1.010' });
    assert.deepEqual(Object.keys(v.errors), ['originalBrix', 'finalBrix']);
    assert.match(v.errors.originalBrix, /gravity reading/);
    assert.match(v.errors.finalBrix, /gravity reading/);
  });

  test('gravity points (1050) in the original Brix are out of range, not taken as Brix', () => {
    assert.match(view({ originalBrix: '1050' }).errors.originalBrix, /at most 40/);
  });
});

describe('T33 tester: a final Brix above the original', () => {
  for (const lang of LANGS) {
    test(`${lang}: 12.5 then 12.6 marks the final Brix as higher than the original, with no figures`, () => {
      const v = view({ originalBrix: '12.5', finalBrix: '12.6' }, lang);
      assert.deepEqual(Object.keys(v.errors), ['finalBrix']);
      assert.equal(v.errors.finalBrix, lang === 'en' ? "Final Brix can't be higher than the original Brix." : TEXT.th.refractometer.errors['finalBrix.above-original']);
      assert.equal(v.hasResult, false);
    });
  }

  test('equal readings (12.5 / 12.5) are not "higher": they show the small ABV the hint warns about', () => {
    const v = view({ originalBrix: '12.5', finalBrix: '12.5' });
    const m = model(12.5, 12.5);
    assert.deepEqual(v.errors, {});
    assert.equal(v.abvText, m.abv.toFixed(2));
    assert.ok(m.abv > 0.5, 'a visible ABV for an unfermented sample');
    assert.match(PAGE_HTML.en, /Leave it blank until the beer has fermented: with equal readings the formula shows a small ABV that isn't there\./);
  });

  test('with a bad original Brix, a final Brix above what was typed is not marked as "higher"', () => {
    const v = view({ originalBrix: '1.050', finalBrix: '6.5' });
    assert.deepEqual(Object.keys(v.errors), ['originalBrix']);
  });
});

// ==========================================================================
// Terrill's cubic: the guards, and that they wait for the other fields
// ==========================================================================

describe("T33 tester: the cubic's final gravity guards", () => {
  test('12.5 / 0.7 at 1.04 gives FG 0.9805 (the cubic just above 0.980)', () => {
    const v = view({ originalBrix: '12.5', finalBrix: '0.7' });
    assert.deepEqual(v.errors, {});
    assert.equal(v.fgText, model(12.5, 0.7).fg.toFixed(4));
    assert.equal(v.fgText, '0.9805');
  });

  for (const lang of LANGS) {
    test(`${lang}: 12.5 / 0.6 at 1.04 (FG 0.9795) gets "below 0.980" on the final Brix, with no figures`, () => {
      assert.ok(model(12.5, 0.6).fg < 0.98);
      const v = view({ originalBrix: '12.5', finalBrix: '0.6' }, lang);
      assert.deepEqual(Object.keys(v.errors), ['finalBrix']);
      const want = lang === 'en'
        ? 'These readings give a final gravity below 0.980. Check both Brix readings.'
        : fill(TEXT.th.refractometer.errors['finalBrix.fg-too-low'], { min: '0.980' });
      assert.equal(v.errors.finalBrix, want);
      assert.match(v.errors.finalBrix, /0\.980/);
      assert.equal(v.hasResult, false);
    });

    test(`${lang}: 15 / 15 at 1.04 (FG above OG) gets "above the starting gravity" on the final Brix`, () => {
      const m = model(15, 15);
      assert.ok(m.fg > m.og);
      const v = view({ originalBrix: '15', finalBrix: '15' }, lang);
      assert.deepEqual(Object.keys(v.errors), ['finalBrix']);
      assert.equal(
        v.errors.finalBrix,
        lang === 'en' ? 'These readings give a final gravity above the starting gravity. Check both Brix readings.' : TEXT.th.refractometer.errors['finalBrix.fg-above-og'],
      );
    });
  }

  test('the factor moves the guard: 12.5 / 0.65 is below 0.980 at 1.00 but gives a result at 1.10', () => {
    assert.ok(model(12.5, 0.65, 1.0).fg < 0.98);
    assert.ok(model(12.5, 0.65, 1.1).fg >= 0.98);
    assert.deepEqual(Object.keys(view({ originalBrix: '12.5', finalBrix: '0.65', correctionFactor: '1.00' }).errors), ['finalBrix']);
    const v = view({ originalBrix: '12.5', finalBrix: '0.65', correctionFactor: '1.10' });
    assert.deepEqual(v.errors, {});
    assert.equal(v.fgText, model(12.5, 0.65, 1.1).fg.toFixed(4));
  });

  test('"below 0.980" waits while the factor is marked, then shows once the factor is fixed', () => {
    const bad = view({ originalBrix: '12.5', finalBrix: '0.6', correctionFactor: 'abc' });
    assert.deepEqual(Object.keys(bad.errors), ['correctionFactor']);
    const fixed = view({ originalBrix: '12.5', finalBrix: '0.6', correctionFactor: '1.04' });
    assert.deepEqual(Object.keys(fixed.errors), ['finalBrix']);
  });

  test('"below 0.980" waits while the original Brix is marked (its stand-in, 40, would trip the cubic)', () => {
    assert.ok(model(40, 6.5).fg < 0.98, 'the stand-in pair is below 0.980');
    const v = view({ originalBrix: '12,5', finalBrix: '6.5' });
    assert.deepEqual(Object.keys(v.errors), ['originalBrix']);
    assert.match(v.errors.originalBrix, /must be a number/);
  });

  test('"above the starting gravity" waits while the factor is marked', () => {
    const v = view({ originalBrix: '15', finalBrix: '15', correctionFactor: '1.5' });
    assert.deepEqual(Object.keys(v.errors), ['correctionFactor']);
  });

  test('an untouched empty original with a final Brix shows no cubic error, only the prompt to fill in the original', () => {
    const v = computeRefractometerView({ originalBrix: '', finalBrix: '6.5' }, { touched: ['finalBrix'] });
    assert.deepEqual(v.errors, {});
    assert.equal(v.prompt, 'Fill in the original Brix to see the gravity.');
  });
});

// ==========================================================================
// Several errors at once, against a model of the ticket's rules
// ==========================================================================

const PLAIN = /^\s*[+-]?(\d+(\.\d*)?|\.\d+)\s*$/;

/**
 * The ticket's rules, written here: which field gets which kind of message,
 * and the figures when there is none. A field's own problem marks it; the
 * cubic's two errors mark the final Brix only when nothing else is marked.
 */
function expected(raw) {
  const marks = {};
  const blank = (s) => s.trim() === '';
  const num = (s) => (PLAIN.test(s) ? Number(s.trim()) : NaN);
  const lookalike = (n) => n >= 0.98 && n <= 1.2;

  let ob = null;
  if (blank(raw.originalBrix)) marks.originalBrix = 'empty';
  else {
    const n = num(raw.originalBrix);
    if (Number.isNaN(n)) marks.originalBrix = 'not-number';
    else if (lookalike(n)) marks.originalBrix = 'gravity';
    else if (!(n > 0 && n <= 40)) marks.originalBrix = 'out-of-range';
    else ob = n;
  }

  let fb = null;
  if (!blank(raw.finalBrix)) {
    const n = num(raw.finalBrix);
    if (Number.isNaN(n)) marks.finalBrix = 'not-number';
    else if (lookalike(n)) marks.finalBrix = 'gravity';
    else if (!(n >= 0 && n <= 40)) marks.finalBrix = 'out-of-range';
    else if (ob !== null && n > ob) marks.finalBrix = 'above-original';
    else fb = n;
  }

  let k = 1.04;
  if (!blank(raw.correctionFactor)) {
    const n = num(raw.correctionFactor);
    if (Number.isNaN(n)) marks.correctionFactor = 'not-number';
    else if (!(n >= 1 && n <= 1.1)) marks.correctionFactor = 'out-of-range';
    else k = n;
  }

  if (Object.keys(marks).length > 0) return { marks, m: null };
  const m = model(ob, fb, k);
  if (fb !== null && m.fg < 0.98) return { marks: { finalBrix: 'fg-too-low' }, m: null };
  if (fb !== null && m.fg > m.og) return { marks: { finalBrix: 'fg-above-og' }, m: null };
  return { marks, m };
}

const EN_WORDS = {
  empty: /^Enter the original Brix reading, like 12\.5\.$/,
  'not-number': /must be a number, like /,
  gravity: /^That looks like a gravity reading\./,
  'out-of-range': /must be (more than 0 and at most 40|between 0 and 40|between 1\.00 and 1\.10)\.$/,
  'above-original': /^Final Brix can't be higher than the original Brix\.$/,
  'fg-too-low': /below 0\.980/,
  'fg-above-og': /above the starting gravity/,
};
const FIELD_ORDER = ['originalBrix', 'finalBrix', 'correctionFactor'];

/** Checks the page's view against the model, in both languages. */
function checkAgainstModel(raw) {
  const { marks, m } = expected(raw);
  const label = JSON.stringify(raw);
  for (const lang of LANGS) {
    const v = view(raw, lang);
    assert.deepEqual(Object.keys(v.errors), FIELD_ORDER.filter((f) => f in marks), `${lang} marked fields for ${label}`);
    for (const [field, code] of Object.entries(marks)) {
      if (lang === 'en') assert.match(v.errors[field], EN_WORDS[code], `${label} ${field}`);
      else {
        const template = TEXT.th.refractometer.errors[`${field}.${code}`];
        assert.ok(template, `Thai words for ${field}.${code}`);
        assert.equal(v.errors[field], fill(template, { min: code === 'fg-too-low' ? '0.980' : field === 'correctionFactor' ? '1.00' : '0', max: field === 'correctionFactor' ? '1.10' : '40' }), `${label} ${field}`);
      }
    }
    assert.equal(v.hasResult, m !== null, `${lang} result for ${label}`);
    for (const t of [v.ogText, v.fgText, v.abvText, v.attenuationText]) assert.doesNotMatch(t, /e|NaN|Infinity|^-0(\.0*)?$/i, `${label}: "${t}"`);
    if (m) {
      assert.equal(v.ogText, m.og.toFixed(4), label);
      assert.equal(v.fgText, m.fg === null ? '' : m.fg.toFixed(4), label);
      assert.equal(v.abvText, m.abv === null ? '' : (m.abv + 0).toFixed(2), label);
      assert.equal(v.attenuationText, m.attenuation === null ? '' : (m.attenuation + 0).toFixed(1), label);
      assert.equal(v.prompt, '');
    } else {
      assert.equal(v.prompt, TEXT[lang].promptFix, `${lang} prompt for ${label}`);
    }
  }
}

describe('T33 tester: several bad fields at once each get their own message', () => {
  const CASES = [
    { originalBrix: 'abc', finalBrix: '1.010', correctionFactor: '2' },
    { originalBrix: '0', finalBrix: '-1', correctionFactor: 'x' },
    { originalBrix: '1.050', finalBrix: '50', correctionFactor: '0.9' },
    { originalBrix: '12.5', finalBrix: '13', correctionFactor: '1.2' },
    { originalBrix: '12.5', finalBrix: '1,5', correctionFactor: '1e0' },
    { originalBrix: '45', finalBrix: '6.5', correctionFactor: '' },
    { originalBrix: '', finalBrix: 'x', correctionFactor: '1.04' },
    { originalBrix: '12.5', finalBrix: '0.6', correctionFactor: '1.11' },
    { originalBrix: '15', finalBrix: '15', correctionFactor: 'abc' },
    { originalBrix: 'Infinity', finalBrix: 'NaN', correctionFactor: '-0' },
  ];
  for (const raw of CASES) {
    test(`${raw.originalBrix || '(blank)'} / ${raw.finalBrix || '(blank)'} / ${raw.correctionFactor || '(blank)'}: the fields the rules name are marked, in page order, with no figures`, () => {
      checkAgainstModel(raw);
    });
  }

  test('fixing the fields one at a time clears each message and brings the figures back', () => {
    const steps = [
      [{ originalBrix: '1.050', finalBrix: '13', correctionFactor: '1.2' }, ['originalBrix', 'correctionFactor']],
      [{ originalBrix: '12.5', finalBrix: '13', correctionFactor: '1.2' }, ['finalBrix', 'correctionFactor']],
      [{ originalBrix: '12.5', finalBrix: '6.5', correctionFactor: '1.2' }, ['correctionFactor']],
      [{ originalBrix: '12.5', finalBrix: '6.5', correctionFactor: '1.04' }, []],
    ];
    for (const [raw, fields] of steps) assert.deepEqual(Object.keys(view(raw).errors), fields, JSON.stringify(raw));
    assert.equal(view(steps[3][0]).abvText, '4.72');
  });
});

describe('T33 tester: strict parsing of numbers and text', () => {
  const codeOf = (inputs) => {
    const err = errorOf(inputs);
    return err ? `${err.field}.${err.code}` : 'ok';
  };

  test('Infinity, -Infinity and NaN as numbers are "not a number" in every field', () => {
    for (const bad of [Infinity, -Infinity, NaN, 1e400]) {
      assert.equal(codeOf({ originalBrix: bad }), 'originalBrix.not-number', String(bad));
      assert.equal(codeOf({ originalBrix: 12.5, finalBrix: bad }), 'finalBrix.not-number', String(bad));
      assert.equal(codeOf({ originalBrix: 12.5, correctionFactor: bad }), 'correctionFactor.not-number', String(bad));
    }
  });

  test('exponents, hex and padded exponents in text are "not a number": "1.25e1", "125E-1", "0xC", "12.5e0", "1e400"', () => {
    for (const bad of ['1.25e1', '125E-1', '0xC', '12.5e0', '1e400', '1_2']) {
      assert.equal(codeOf({ originalBrix: bad }), 'originalBrix.not-number', bad);
      assert.equal(codeOf({ originalBrix: '12.5', finalBrix: bad }), 'finalBrix.not-number', bad);
      assert.equal(codeOf({ originalBrix: '12.5', correctionFactor: bad }), 'correctionFactor.not-number', bad);
    }
  });

  test('-0 as a number is out of range for the original Brix and 0 for the final Brix', () => {
    assert.equal(codeOf({ originalBrix: -0 }), 'originalBrix.out-of-range');
    const got = calculateRefractometer({ originalBrix: 5, finalBrix: -0 });
    assert.ok(Object.is(got.fg, calculateRefractometer({ originalBrix: 5, finalBrix: 0 }).fg));
  });

  test('"+12.5", "12.", ".5" and " 12.5 " are plain decimals and read as their value', () => {
    assert.equal(view({ originalBrix: '+12.5' }).ogText, '1.0485');
    assert.equal(view({ originalBrix: ' 12.5 ' }).ogText, '1.0485');
    assert.equal(view({ originalBrix: '12.' }).ogText, sgFrom(12 / 1.04).toFixed(4));
    assert.equal(view({ originalBrix: '12.5', finalBrix: '.5' }).errors.finalBrix, 'These readings give a final gravity below 0.980. Check both Brix readings.');
  });
});

describe('T33 tester: fuzz, whatever is typed the page matches the rules and shows plain figures or messages', () => {
  // A small seeded generator, so a failure can be repeated.
  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  test('15,000 random strings from digits, signs, points, e, x, commas, spaces, Infinity, NaN and Thai digits', () => {
    const rand = rng(33);
    const pieces = ['0', '1', '2', '4', '5', '6', '7', '9', '.', '.', '-', '+', 'e', 'x', ',', ' ', '๑', '٣', 'Infinity', 'NaN', '1.0', '12', '0.98', '1.2', '40', '1.04', '1.1'];
    const word = () => {
      if (rand() < 0.15) return '';
      let s = '';
      const n = 1 + Math.floor(rand() * 4);
      for (let i = 0; i < n; i += 1) s += pieces[Math.floor(rand() * pieces.length)];
      return s;
    };
    for (let i = 0; i < 15000; i += 1) {
      checkAgainstModel({ originalBrix: word(), finalBrix: word(), correctionFactor: word() });
    }
  });

  test('10,000 random readings and factors, in and just outside the limits, typed with up to 4 decimals', () => {
    const rand = rng(1033);
    const pick = (lo, hi, dp) => (lo + rand() * (hi - lo)).toFixed(Math.floor(rand() * (dp + 1)));
    for (let i = 0; i < 10000; i += 1) {
      const ob = pick(-1, 42, 4);
      const fb = rand() < 0.2 ? '' : pick(-1, Math.max(0, Number(ob) + 1), 4);
      const k = rand() < 0.2 ? '' : pick(0.98, 1.12, 3);
      checkAgainstModel({ originalBrix: ob, finalBrix: fb, correctionFactor: k });
    }
  });

  test('every 0.5 Brix original and final at 1.00, 1.04 and 1.10 matches the rules', () => {
    for (const k of ['1.00', '1.04', '1.10']) {
      for (let ob = 0.5; ob <= 40; ob += 0.5) {
        for (let fb = 0; fb <= ob; fb += 0.5) {
          checkAgainstModel({ originalBrix: String(ob), finalBrix: String(fb), correctionFactor: k });
        }
      }
    }
  });
});

// ==========================================================================
// The screen-reader line for the reference cases
// ==========================================================================

describe('T33 tester: the quiet screen-reader line', () => {
  for (const lang of LANGS) {
    test(`${lang}: 12.5 / 6.5 reads the four figures the page shows, once`, () => {
      const v = view({ originalBrix: '12.5', finalBrix: '6.5' }, lang);
      const line = refractometerAnnouncement(v, view({}, lang), lang);
      for (const figure of ['1.0485', '1.0125', '4.72', '74.2']) assert.ok(line.includes(figure), `${figure} in "${line}"`);
      // initPage only writes the line when it differs from what is there (setText), so no repeat.
      assert.equal(refractometerAnnouncement(v, v, lang), line, 'worked out from the same view, the same words');
    });

    test(`${lang}: 12 at 1.00 reads only the starting gravity`, () => {
      const v = view({ originalBrix: '12', correctionFactor: '1.00' }, lang);
      const line = refractometerAnnouncement(v, null, lang);
      assert.equal(line, fill(TEXT[lang].refractometer.announceOg, { og: '1.0484' }));
    });
  }

  test('the results card is not a live region; only #result-announce is, on both pages', () => {
    for (const lang of LANGS) {
      const live = PAGE_HTML[lang].match(/<[^>]*aria-live="[^"]*"[^>]*>/g) ?? [];
      assert.deepEqual(live, ['<div class="visually-hidden" id="result-announce" aria-live="polite" aria-atomic="true">'], lang);
    }
  });
});

// ==========================================================================
// THAI.md: every Thai error the page can show is reachable and paired
// ==========================================================================

describe('T33 tester: the Thai words for each error the page can meet', () => {
  // One input for each field and code the page can show (the final Brix may be blank, so no 'empty' there).
  const REACHABLE = {
    'originalBrix.empty': { originalBrix: '' },
    'originalBrix.not-number': { originalBrix: 'x' },
    'originalBrix.gravity': { originalBrix: '1.050' },
    'originalBrix.out-of-range': { originalBrix: '50' },
    'finalBrix.not-number': { originalBrix: '12.5', finalBrix: 'x' },
    'finalBrix.gravity': { originalBrix: '12.5', finalBrix: '1.010' },
    'finalBrix.out-of-range': { originalBrix: '12.5', finalBrix: '-1' },
    'finalBrix.above-original': { originalBrix: '12.5', finalBrix: '13' },
    'finalBrix.fg-too-low': { originalBrix: '12.5', finalBrix: '0.6' },
    'finalBrix.fg-above-og': { originalBrix: '15', finalBrix: '15' },
    'correctionFactor.not-number': { originalBrix: '12.5', correctionFactor: 'x' },
    'correctionFactor.out-of-range': { originalBrix: '12.5', correctionFactor: '2' },
  };

  test('each input really gives that field and code from refractometer.js', () => {
    for (const [key, raw] of Object.entries(REACHABLE)) {
      const err = errorOf(raw);
      assert.ok(err, key);
      assert.equal(`${err.field}.${err.code}`, key);
    }
  });

  test('i18n.js has Thai words for exactly the codes the page can meet', () => {
    assert.deepEqual(Object.keys(TEXT.th.refractometer.errors).sort(), Object.keys(REACHABLE).sort());
  });

  test('the Thai page shows those words, never the catch-all or English, for each one', () => {
    for (const [key, raw] of Object.entries(REACHABLE)) {
      const v = computeRefractometerView(raw, { lang: 'th', touched: ['originalBrix', 'finalBrix', 'correctionFactor'] });
      const field = key.split('.')[0];
      assert.ok(v.errors[field], key);
      assert.match(v.errors[field], /[฀-๿]/, `${key} is Thai`);
      assert.doesNotMatch(v.errors[field], /\{|\}/, `${key} has no unfilled {placeholder}`);
    }
  });

  test('THAI.md\'s T33 section has a row for each of those codes, with the Thai from i18n.js', () => {
    const from = THAI_MD.indexOf('## Added Sun 29 Nov (T33)');
    assert.ok(from >= 0);
    const end = THAI_MD.indexOf('\n## ', from + 1);
    const section = THAI_MD.slice(from, end === -1 ? undefined : end);
    for (const [key, thai] of Object.entries(TEXT.th.refractometer.errors)) {
      assert.ok(section.includes(`| (${key}) | ${thai} |`), `THAI.md T33 row for (${key})`);
    }
  });
});

// ==========================================================================
// The pages: links both ways, the menu, noindex
// ==========================================================================

describe('T33 tester: the refractometer and ABV pages link to each other in each language', () => {
  test('refractometer.html links back to abv.html, th/refractometer.html to th/abv.html', () => {
    for (const lang of LANGS) assert.match(PAGE_HTML[lang], /<p class="no-print">[^<]*<a href="abv\.html">/, lang);
  });

  test('abv.html says "Using a refractometer?" and links to refractometer.html; the Thai page links to its twin', () => {
    assert.match(ABV_HTML.en, /<p class="no-print">Using a refractometer\? The <a href="refractometer\.html">refractometer calculator<\/a>/);
    assert.match(ABV_HTML.th, /<p class="no-print">[^<]*<a href="refractometer\.html">[^<]+<\/a>/);
  });

  // T31: the menu's Priming and ABV links became one Tools link, and a tool
  // page marks Tools as the section it belongs to.
  test('the header menu on the refractometer pages is Home · Tools and the language switch, with Tools as the current section', () => {
    const items = (html) => [...html.match(/<nav class="site-nav"[\s\S]*?<\/nav>/)[0].matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => `${m[1]} ${m[2]}`);
    assert.deepEqual(items(PAGE_HTML.en), ['./ Home', 'tools.html Tools', 'th/refractometer.html ไทย']);
    assert.deepEqual(items(PAGE_HTML.th), ['./ หน้าแรก', 'tools.html เครื่องมือ', '../refractometer.html English']);
    for (const lang of LANGS) {
      assert.deepEqual(PAGE_HTML[lang].match(/<a [^>]*aria-current="[^"]*"[^>]*>/g), ['<a href="tools.html" aria-current="true">'], lang);
    }
  });

  test('both pages keep noindex and set their own lang', () => {
    for (const lang of LANGS) {
      assert.match(PAGE_HTML[lang], /<meta name="robots" content="noindex">/);
      assert.match(PAGE_HTML[lang], new RegExp(`<html lang="${lang}">`));
    }
  });
});

// ==========================================================================
// Odd readings: the ABV page's "check your readings" notes (brewer view)
// ==========================================================================

describe('T33 tester: odd readings, as a brewer sees them', () => {
  // Was a todo in the T33 run; T36 added the notes. 12.5 / 0.7 shows FG
  // 0.9805, 8.92 % ABV and 140.3 % attenuation; 12.5 / 10 shows 48.4 %.
  for (const lang of LANGS) {
    test(`${lang}: readings that give attenuation over 100 % or under 50 % get a "check your readings" note, as on the ABV page`, () => {
      const words = TEXT[lang].abv.notes;
      const high = view({ originalBrix: '12.5', finalBrix: '0.7' }, lang);
      assert.deepEqual([high.fgText, high.abvText, high.attenuationText], ['0.9805', '8.92', '140.3']);
      assert.deepEqual(high.notes, [fill(words.highAttenuation, { percent: 100 })], 'a note for 140 % attenuation');

      const low = view({ originalBrix: '12.5', finalBrix: '10' }, lang);
      assert.equal(low.attenuationText, '48.4');
      assert.deepEqual(low.notes, [fill(words.lowAttenuation, { percent: 50 })], 'a note for 48 % attenuation');

      // The ABV page, given the gravities this page shows, gives the same note.
      for (const v of [high, low]) {
        assert.deepEqual(computeAbvView({ og: v.ogText, fg: v.fgText }, { lang }).notes, v.notes, `${v.ogText} / ${v.fgText}`);
      }

      // A usual beer, and the same original before fermentation: no note.
      assert.deepEqual(view({ originalBrix: '12.5', finalBrix: '6.5' }, lang).notes, []);
      assert.deepEqual(view({ originalBrix: '12.5' }, lang).notes, []);
    });
  }
});
