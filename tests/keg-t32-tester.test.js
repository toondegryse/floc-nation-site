// T32 tester checks: the keg carbonation calculator in English and Thai.
//
// These fill gaps the builder's tests leave. The reference cases are read
// from PROJECT.md's "Keg carbonation reference" table itself and worked out
// here from its formula (T in °F from °C), not copied from keg.js or another
// test. The rest covers the zero line and the 0.00 bar rule, the exact edges
// of the limits, Thai digits and other text that is not a plain number, a
// seeded fuzz run, the two pages having the same elements and ids, that the
// keg page stores and sends nothing, and THAI.md pairing the keg page's Thai
// with the English in the same place.
//
// Checked in a real browser too (Chromium, 360 and 320 px, keyboard only);
// that run is in the T32 tester report, not here: npm test has no browser.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import { KegInputError, calculateKeg, regulatorPsi } from '../docs/js/keg.js';
import { computeKegView } from '../docs/js/keg-page.js';
import { TEXT } from '../docs/js/i18n.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const PROJECT = read('../PROJECT.md');
const THAI_MD = read('../THAI.md');
const PAGE_JS = read('../docs/js/keg-page.js');
const KEG_JS = read('../docs/js/keg.js');
const KEG_HTML = { en: read('../docs/keg.html'), th: read('../docs/th/keg.html') };
const CALC_HTML = { en: read('../docs/calculator.html'), th: read('../docs/th/calculator.html') };
const THAI = /[฀-๿]/;
const LANGS = ['en', 'th'];

// ==========================================================================
// PROJECT.md "Keg carbonation reference": the formula and the table
// ==========================================================================

function kegSection() {
  const from = PROJECT.indexOf('### Keg carbonation reference');
  assert.ok(from >= 0, 'PROJECT.md has "### Keg carbonation reference"');
  return PROJECT.slice(from, PROJECT.indexOf('\n### ', from + 1));
}

/** The table rows, as { tempC, vols, psi, bar } with psi and bar as the cells' text. */
function kegTable() {
  const lines = kegSection().split('\n').filter((l) => l.startsWith('| '));
  assert.equal(lines[0], '| Keg °C | Volumes | psi | bar |');
  return lines.slice(1).map((l) => {
    const [c, vols, psi, bar] = l.slice(2, -2).split(' | ');
    return { tempC: c.match(/^[\d.]+/)[0], vols, psi, bar };
  });
}

/** bar per psi, read from PROJECT.md's "bar = psi × ..." */
const BAR_PER_PSI = Number(kegSection().match(/bar = psi × (\d+\.\d+)/)[1]);

// PROJECT.md's formula, worked out here: T in °F, V in volumes, psi gauge.
const toF = (c) => c * 1.8 + 32;
const psiAt = (c, v) => {
  const t = toF(c);
  return -16.6999 - 0.0101059 * t + 0.00116512 * t ** 2 + 0.173354 * t * v + 4.24267 * v - 0.0684226 * v ** 2;
};

const CASES = kegTable();
const NO_PRESSURE = { en: TEXT.en.keg.noPressureNeeded, th: TEXT.th.keg.noPressureNeeded };

describe('T32 tester: the PROJECT.md keg reference cases, read from the table and worked out here', () => {
  test('PROJECT.md lists five keg cases, bar is psi × 0.0689476, and its own formula gives its figures', () => {
    assert.equal(CASES.length, 5);
    assert.equal(BAR_PER_PSI, 0.0689476);
    for (const c of CASES) {
      const p = psiAt(Number(c.tempC), Number(c.vols));
      if (c.psi === 'below 0') {
        assert.ok(p < 0, `${c.tempC} °C, ${c.vols}: ${p}`);
        assert.equal(c.bar, '"no extra pressure needed"');
      } else {
        assert.equal(p.toFixed(1), c.psi, `${c.tempC} °C, ${c.vols}: psi ${p}`);
        assert.equal((p * BAR_PER_PSI).toFixed(2), c.bar, `${c.tempC} °C, ${c.vols}: bar`);
      }
    }
  });

  test('the 2.2 °C row is the chart\'s 36 °F: 2.2 °C is 35.96 °F, and both round to 5.1 psi and 0.35 bar', () => {
    assert.ok(Math.abs(toF(2.2) - 35.96) < 1e-12);
    assert.match(kegSection(), /\| 2\.2 \(36 °F\) \|/);
    const at36F = -16.6999 - 0.0101059 * 36 + 0.00116512 * 36 ** 2 + 0.173354 * 36 * 2 + 4.24267 * 2 - 0.0684226 * 4;
    assert.equal(at36F.toFixed(1), '5.1');
    assert.equal((at36F * BAR_PER_PSI).toFixed(2), '0.35');
  });

  for (const c of CASES) {
    const p = psiAt(Number(c.tempC), Number(c.vols));
    const label = `${c.tempC} °C, ${c.vols} volumes`;
    test(`keg.js: ${label} gives ${p > 0 ? `${p.toFixed(4)} psi and psi × 0.0689476 bar` : 'no extra pressure needed, with no figure'}`, () => {
      const r = calculateKeg({ targetVols: c.vols, tempC: c.tempC });
      assert.ok(Math.abs(r.tempF - toF(Number(c.tempC))) < 1e-12, 'tempF');
      if (p > 0) {
        assert.equal(r.noPressureNeeded, false);
        assert.ok(Math.abs(r.psi - p) < 1e-9, `psi ${r.psi}, worked out ${p}`);
        assert.ok(Math.abs(r.bar - p * BAR_PER_PSI) < 1e-12, `bar ${r.bar}`);
      } else {
        assert.deepEqual([r.noPressureNeeded, r.psi, r.bar], [true, null, null]);
      }
    });

    for (const lang of LANGS) {
      const what = c.psi === 'below 0' ? 'the no-pressure line and no figure' : `${c.bar} bar and ${c.psi} psi`;
      test(`${lang}: the page shows ${what} for ${label}`, () => {
        const v = computeKegView({ style: 'custom', targetVols: c.vols, tempC: c.tempC }, { lang });
        assert.deepEqual(v.errors, {});
        assert.equal(v.prompt, '');
        if (c.psi === 'below 0') {
          assert.deepEqual([v.hasResult, v.noPressureNeeded, v.barText, v.psiText], [false, true, '', '']);
        } else {
          assert.deepEqual([v.hasResult, v.noPressureNeeded, v.barText, v.psiText], [true, false, c.bar, c.psi]);
        }
      });
    }
  }
});

// ==========================================================================
// The zero line and the 0.00 bar rule
// ==========================================================================

describe('T32 tester: the zero line, where no extra pressure is needed', () => {
  // At 0 °C the formula crosses 0 psi at about 1.63568 volumes (worked out here).
  test('the formula crosses 0 psi at 0 °C between 1.6356 and 1.6358 volumes', () => {
    assert.ok(psiAt(0, 1.6356) < 0 && psiAt(0, 1.6358) > 0);
  });

  test('keg.js: 1.6356 volumes at 0 °C (just under 0 psi) needs no extra pressure', () => {
    assert.deepEqual(calculateKeg({ targetVols: '1.6356', tempC: '0' }), { tempF: 32, psi: null, bar: null, noPressureNeeded: true });
    assert.equal(regulatorPsi('1.6356', '0'), null);
  });

  test('keg.js: 1.6358 volumes at 0 °C (just over 0 psi) gives a small positive pressure', () => {
    const r = calculateKeg({ targetVols: '1.6358', tempC: '0' });
    assert.equal(r.noPressureNeeded, false);
    assert.ok(r.psi > 0 && r.psi < 0.01, `psi ${r.psi}`);
    assert.ok(Math.abs(r.psi - psiAt(0, 1.6358)) < 1e-9);
  });

  test('keg.js: the zero line moves to lower targets as the keg gets warmer (1.40 volumes at 4 °C, 1.11 at 10 °C)', () => {
    assert.equal(calculateKeg({ targetVols: '1.39', tempC: '4' }).noPressureNeeded, true);
    assert.equal(calculateKeg({ targetVols: '1.41', tempC: '4' }).noPressureNeeded, false);
    assert.equal(calculateKeg({ targetVols: '1.1', tempC: '10' }).noPressureNeeded, true);
    assert.equal(calculateKeg({ targetVols: '1.12', tempC: '10' }).noPressureNeeded, false);
  });

  for (const lang of LANGS) {
    test(`${lang}: a pressure under 0.005 bar (1.643 volumes at 0 °C, 0.07 psi) shows the no-pressure line, not "0.00 bar"`, () => {
      assert.ok(psiAt(0, 1.643) * BAR_PER_PSI < 0.005);
      const v = computeKegView({ style: 'custom', targetVols: '1.643', tempC: '0' }, { lang });
      assert.deepEqual([v.hasResult, v.noPressureNeeded, v.barText, v.psiText], [false, true, '', '']);
    });

    test(`${lang}: from 0.005 bar up (1.644 volumes at 0 °C) the figures show: 0.01 bar, 0.1 psi`, () => {
      assert.ok(psiAt(0, 1.644) * BAR_PER_PSI >= 0.005);
      const v = computeKegView({ style: 'custom', targetVols: '1.644', tempC: '0' }, { lang });
      assert.deepEqual([v.hasResult, v.noPressureNeeded, v.barText, v.psiText], [true, false, '0.01', '0.1']);
    });
  }

  // Within the limits the zero line runs from 1.6357 volumes at 0 °C down to
  // the 1.0 limit at about 13 °C (the pressure rises with the temperature), so
  // 1.0 to 1.7 volumes holds every crossing.
  test('whenever figures show, neither reads as zero: never "0.00" bar or "0.0" psi', () => {
    assert.ok(psiAt(0, 1.7) > 0.5 && psiAt(14, 1.0) > 0 && psiAt(12, 1.0) < 0, 'the band holds every crossing');
    for (let c = 0; c <= 30; c += 0.25) {
      for (let v = 1; v <= 1.7 + 1e-9; v += 0.0005) {
        const w = computeKegView({ targetVols: v.toFixed(4), tempC: c.toFixed(2) });
        if (!w.hasResult) continue;
        assert.notEqual(w.barText, '0.00', `${c.toFixed(2)} °C, ${v.toFixed(4)}`);
        assert.notEqual(w.psiText, '0.0', `${c.toFixed(2)} °C, ${v.toFixed(4)}`);
      }
    }
  });

  for (const lang of LANGS) {
    test(`${lang}: the no-pressure line gives no figure, as PROJECT.md asks`, () => {
      // The only digit allowed is the 2 in CO2.
      assert.doesNotMatch(NO_PRESSURE[lang].replace(/CO2/g, ''), /[\d๐-๙]/, NO_PRESSURE[lang]);
    });
  }
});

// ==========================================================================
// The limits, at their exact edges
// ==========================================================================

describe('T32 tester: the limits are 0 to 30 °C and 1.0 to 4.5 volumes, at the edges', () => {
  const TEMP_IN = ['0', '0.0', '30', '30.0', '0.001', '29.999'];
  const TEMP_OUT = ['-0.001', '30.001', '-1', '31', '40', '100'];
  const VOLS_IN = ['1', '1.0', '4.5', '4.50', '1.001', '4.499'];
  const VOLS_OUT = ['0.999', '4.501', '0', '-2.4', '5', '45'];

  test(`keg temperatures ${TEMP_IN.join(', ')} are taken`, () => {
    for (const tempC of TEMP_IN) assert.doesNotThrow(() => calculateKeg({ targetVols: '2.4', tempC }), tempC);
  });

  test(`targets ${VOLS_IN.join(', ')} volumes are taken`, () => {
    for (const targetVols of VOLS_IN) assert.doesNotThrow(() => calculateKeg({ targetVols, tempC: '4' }), targetVols);
  });

  for (const lang of LANGS) {
    const tempMsg = lang === 'en' ? 'Keg temperature must be between 0 and 30 °C.' : 'อุณหภูมิถังเคกต้องอยู่ระหว่าง 0 ถึง 30 °C';
    const volsMsg = lang === 'en'
      ? 'Target CO2 must be between 1.0 and 4.5 volumes, the range the formula covers.'
      : 'CO2 เป้าหมายต้องอยู่ระหว่าง 1.0 ถึง 4.5 วอลุ่ม ซึ่งเป็นช่วงที่สูตรนี้ใช้ได้';

    test(`${lang}: keg temperatures ${TEMP_OUT.join(', ')} get the range message on the temperature only, and no figures`, () => {
      for (const tempC of TEMP_OUT) {
        const v = computeKegView({ targetVols: '2.4', tempC }, { lang });
        assert.deepEqual(v.errors, { tempC: tempMsg }, tempC);
        assert.deepEqual([v.hasResult, v.noPressureNeeded], [false, false], tempC);
      }
    });

    test(`${lang}: targets ${VOLS_OUT.join(', ')} volumes get the range message on the target only, and no figures`, () => {
      for (const targetVols of VOLS_OUT) {
        const v = computeKegView({ style: 'custom', targetVols, tempC: '4' }, { lang });
        assert.deepEqual(v.errors, { targetVols: volsMsg }, targetVols);
        assert.deepEqual([v.hasResult, v.noPressureNeeded], [false, false], targetVols);
      }
    });
  }

  test('the corners of the limits all give a plain result: 0 and 30 °C with 1.0 and 4.5 volumes', () => {
    const got = {};
    for (const tempC of ['0', '30']) {
      for (const targetVols of ['1.0', '4.5']) {
        const v = computeKegView({ style: 'custom', targetVols, tempC });
        got[`${tempC}/${targetVols}`] = v.hasResult ? `${v.barText} bar, ${v.psiText} psi` : v.noPressureNeeded ? 'none' : 'error';
      }
    }
    assert.deepEqual(got, { '0/1.0': 'none', '0/4.5': '1.85 bar, 26.8 psi', '30/1.0': '0.70 bar, 10.1 psi', '30/4.5': '5.23 bar, 75.8 psi' });
  });
});

// ==========================================================================
// Text that is not a plain number
// ==========================================================================

describe('T32 tester: text that is not a plain decimal gets "must be a number" on its own field', () => {
  const TYPOS = {
    'Thai digit': '๔',
    'Thai digits with a point': '๒.๔',
    'Thai digits mixed with Latin': '2.๔',
    hex: '0x4',
    'upper-case hex': '0X2',
    exponent: '2.4e0',
    'upper-case exponent': '4E0',
    'decimal comma': '2,4',
    'thousands comma': '1,000',
    'zero-width space': '​4',
    'full-width digit': '４',
    'a unit typed in': '4 °C',
    'two points': '2.4.0',
  };
  const NOT_NUMBER = {
    en: { targetVols: 'Target CO2 must be a number.', tempC: 'Keg temperature must be a number.' },
    th: { targetVols: TEXT.th.keg.errors['targetVols.not-number'], tempC: TEXT.th.keg.errors['tempC.not-number'] },
  };

  for (const lang of LANGS) {
    for (const field of ['targetVols', 'tempC']) {
      test(`${lang}: ${Object.keys(TYPOS).join(', ')} in ${field} each get "${NOT_NUMBER[lang][field]}" on ${field} only`, () => {
        for (const [kind, text] of Object.entries(TYPOS)) {
          const v = computeKegView({ style: 'custom', targetVols: '2.4', tempC: '4', [field]: text }, { lang });
          assert.deepEqual(v.errors, { [field]: NOT_NUMBER[lang][field] }, kind);
          assert.deepEqual([v.hasResult, v.noPressureNeeded, v.barText, v.psiText], [false, false, '', ''], kind);
          assert.equal(v.prompt, TEXT[lang].promptFix, kind);
        }
      });
    }
  }

  test('spaces around a number, including a no-break space and a Thai-keyboard ideographic space, are trimmed', () => {
    const want = calculateKeg({ targetVols: '2.4', tempC: '4' });
    for (const text of ['  4  ', ' 4', '4　', '\t4\n']) {
      assert.deepEqual(calculateKeg({ targetVols: '2.4', tempC: text }), want, JSON.stringify(text));
    }
  });

  test('400 digits is out of range, not Infinity on the page; 400 leading zeros before a 4 is just 4', () => {
    const big = computeKegView({ targetVols: '2.4', tempC: `4${'0'.repeat(400)}` });
    assert.deepEqual(big.errors, { tempC: 'Keg temperature must be between 0 and 30 °C.' });
    assert.equal(computeKegView({ targetVols: '2.4', tempC: `${'0'.repeat(400)}4` }).barText, '0.74');
  });

  test('a pasted million characters is answered in under half a second, with "must be a number"', () => {
    for (const text of [`${'4'.repeat(1e6)}x`, `${'.4'.repeat(5e5)}`, `${' '.repeat(5e5)}4${' '.repeat(5e5 - 2)}e`]) {
      const start = process.hrtime.bigint();
      const v = computeKegView({ targetVols: '2.4', tempC: text });
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      assert.deepEqual(v.errors, { tempC: 'Keg temperature must be a number.' });
      assert.ok(ms < 500, `${text.length} characters took ${ms.toFixed(0)} ms`);
    }
  });
});

// ==========================================================================
// Fuzz: whatever is typed, the page shows plain figures or a message
// ==========================================================================

/** A small seeded random number generator (mulberry32), so a failure can be run again. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('T32 tester: fuzz, whatever is typed the page shows plain figures, the no-pressure line or a message', () => {
  const ALPHABET = ['0', '1', '2', '3', '4', '5', '9', '.', '.', '-', '+', 'e', 'E', 'x', ',', ' ', '๔', '٤', 'I', 'n', 'f', ' '];
  const check = (v, label) => {
    const shown = [v.barText, v.psiText, v.prompt, ...Object.values(v.errors)].join(' ');
    assert.doesNotMatch(shown, /Infinity|NaN|undefined|null|\de[+-]?\d|-0\b/, label);
    assert.equal(Number(v.hasResult) + Number(v.noPressureNeeded) + Number(Object.keys(v.errors).length > 0 || v.prompt !== ''), 1, `${label}: one outcome`);
    if (v.hasResult) {
      assert.match(v.barText, /^\d+\.\d\d$/, label);
      assert.match(v.psiText, /^\d+\.\d$/, label);
      const r = v.result;
      assert.ok(Number.isFinite(r.psi) && r.psi > 0 && !Object.is(r.psi, -0), label);
      assert.ok(Math.abs(r.bar - r.psi * BAR_PER_PSI) < 1e-12, label);
    }
  };

  test('20,000 random strings from digits, signs, points, e, x, commas, spaces and Thai and Arabic digits', () => {
    const rand = seeded(32);
    for (let i = 0; i < 20000; i += 1) {
      const pick = () => Array.from({ length: 1 + Math.floor(rand() * 8) }, () => ALPHABET[Math.floor(rand() * ALPHABET.length)]).join('');
      const raw = { style: 'custom', targetVols: pick(), tempC: pick() };
      for (const lang of LANGS) check(computeKegView(raw, { lang }), `${lang} ${JSON.stringify(raw)}`);
    }
  });

  test('20,000 random numbers from -10 to 50 °C and 0 to 6 volumes, typed with up to 6 decimals', () => {
    const rand = seeded(2026);
    for (let i = 0; i < 20000; i += 1) {
      const tempC = (rand() * 60 - 10).toFixed(Math.floor(rand() * 7));
      const targetVols = (rand() * 6).toFixed(Math.floor(rand() * 7));
      const v = computeKegView({ style: 'custom', targetVols, tempC });
      check(v, `${tempC} °C, ${targetVols}`);
      const inRange = Number(tempC) >= 0 && Number(tempC) <= 30 && Number(targetVols) >= 1 && Number(targetVols) <= 4.5;
      assert.equal(Object.keys(v.errors).length === 0, inRange, `${tempC} °C, ${targetVols}: errors only outside the limits`);
      if (inRange && v.hasResult) {
        assert.equal(v.psiText, psiAt(Number(tempC), Number(targetVols)).toFixed(1), `${tempC} °C, ${targetVols}`);
      }
    }
  });
});

// ==========================================================================
// The two pages: same elements and ids, noindex, links both ways
// ==========================================================================

/** Every opening tag in <body>, as "tag#id.class", in page order. */
function skeleton(html) {
  const body = html.slice(html.indexOf('<body'));
  return [...body.matchAll(/<([a-z][a-z0-9]*)\b([^>]*)>/g)].map(([, tag, attrs]) => {
    const id = attrs.match(/\sid="([^"]*)"/)?.[1];
    const cls = attrs.match(/\sclass="([^"]*)"/)?.[1];
    return `${tag}${id ? `#${id}` : ''}${cls ? `.${cls.split(/\s+/).join('.')}` : ''}`;
  });
}

describe('T32 tester: keg.html and th/keg.html', () => {
  test('both pages have the same elements, ids and classes, in the same order', () => {
    assert.deepEqual(skeleton(KEG_HTML.th), skeleton(KEG_HTML.en));
  });

  test('each page sets its own lang: en on keg.html, th on th/keg.html', () => {
    assert.match(KEG_HTML.en, /^<!doctype html>\s*<html lang="en">/i);
    assert.match(KEG_HTML.th, /^<!doctype html>\s*<html lang="th">/i);
  });

  test('both pages keep <meta name="robots" content="noindex">', () => {
    for (const lang of LANGS) assert.match(KEG_HTML[lang], /<meta name="robots" content="noindex">/, lang);
  });

  test('the language switch goes from keg.html to th/keg.html and back, and both alternates point at the twins', () => {
    assert.match(KEG_HTML.en, /<li class="site-nav__lang"><a href="th\/keg\.html" hreflang="th" lang="th">ไทย<\/a><\/li>/);
    assert.match(KEG_HTML.th, /<li class="site-nav__lang"><a href="\.\.\/keg\.html" hreflang="en" lang="en">English<\/a><\/li>/);
    assert.match(KEG_HTML.en, /<link rel="alternate" hreflang="th" href="th\/keg\.html">/);
    assert.match(KEG_HTML.th, /<link rel="alternate" hreflang="en" href="\.\.\/keg\.html">/);
    assert.ok(existsSync(new URL('../docs/th/keg.html', import.meta.url)) && existsSync(new URL('../docs/keg.html', import.meta.url)));
  });

  test('the bar figure comes first and the psi figure second, on both pages', () => {
    for (const lang of LANGS) {
      assert.ok(KEG_HTML[lang].indexOf('id="pressure-bar"') < KEG_HTML[lang].indexOf('id="pressure-psi"'), lang);
    }
  });

  test('both pages have no form, so nothing can be submitted', () => {
    for (const lang of LANGS) assert.doesNotMatch(KEG_HTML[lang], /<form\b/i, lang);
  });
});

// ==========================================================================
// Nothing stored, nothing sent
// ==========================================================================

describe('T32 tester: keg-page.js and keg.js store nothing and send nothing', () => {
  const strip = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
  const CODE = { 'keg-page.js': strip(PAGE_JS), 'keg.js': strip(KEG_JS) };

  test('keg-page.js imports only keg.js and i18n.js, and keg.js only priming.js, from the site itself', () => {
    const imports = (code) => [...code.matchAll(/\b(?:import|export)\b[^'";]*\bfrom\s*['"]([^'"]+)['"]/g)].map((m) => m[1]).sort();
    assert.deepEqual(imports(CODE['keg-page.js']), ['./i18n.js', './keg.js']);
    assert.deepEqual(imports(CODE['keg.js']), ['./priming.js']);
    for (const code of Object.values(CODE)) assert.doesNotMatch(code, /\bimport\s*\(/, 'no dynamic import');
  });

  for (const [file, code] of Object.entries(CODE)) {
    test(`${file} uses no storage, cookies or network`, () => {
      for (const api of [/localStorage/, /sessionStorage/, /indexedDB/, /document\.cookie/, /cookieStore/, /\bcaches\b/, /\bfetch\s*\(/, /XMLHttpRequest/, /sendBeacon/, /WebSocket/, /EventSource/, /serviceWorker/, /navigator\.share/]) {
        assert.doesNotMatch(code, api);
      }
    });

    test(`${file} leaves the address alone (no history or location changes)`, () => {
      assert.doesNotMatch(code, /\b(pushState|replaceState)\b/);
      assert.doesNotMatch(code, /location\s*(\.\s*(href|hash|search|pathname)\s*)?=(?!=)/);
      assert.doesNotMatch(code, /location\s*\.\s*(assign|replace|reload)\s*\(/);
    });
  }
});

// ==========================================================================
// THAI.md: each piece of Thai on the keg page next to its English
// ==========================================================================

/**
 * The text of a page in document order: text between tags (a visually hidden
 * span, and a link inside a sentence, count as part of the text around them,
 * as THAI.md lists the whole sentence), then each such link's own text (THAI.md
 * lists it as "... (the link)"), then the content, aria-label and alt
 * attributes.
 */
const INLINE_LINK = /(?<=[^>\s]\s*)<a\b[^>]*>([^<]*)<\/a>|<a\b[^>]*>([^<]*)<\/a>(?=\s*[^<\s])/g;
function pieces(html) {
  const body = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<span class="visually-hidden">([^<]*)<\/span>/g, '$1');
  const linkTexts = [...body.matchAll(INLINE_LINK)].map((m) => (m[1] ?? m[2]).trim());
  const text = body
    .replace(INLINE_LINK, (_, a, b) => a ?? b)
    .split(/<[^>]*>/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const attrs = [...html.matchAll(/\s(?:content|aria-label|alt)="([^"]*)"/g)].map((m) => m[1]);
  return [...text, ...linkTexts, ...attrs];
}

/** Every table row in THAI.md, as [English, Thai]. */
const THAI_ROWS = THAI_MD.split('\n')
  .filter((l) => l.startsWith('| ') && l.endsWith(' |') && !l.startsWith('| English |') && !l.startsWith('|---'))
  .map((l) => l.slice(2, -2).split(' | '))
  .filter((cells) => cells.length === 2);

/** A THAI.md row with exactly this Thai, whose English is (or names) this English. */
const paired = (en, th) => THAI_ROWS.some(([e, t]) => t === th && (e === en || e.includes(en)));

function t32Section() {
  const from = THAI_MD.indexOf('## Added Sun 29 Nov (T32)');
  assert.ok(from >= 0, 'THAI.md has "## Added Sun 29 Nov (T32)"');
  const next = THAI_MD.indexOf('\n## ', from + 1);
  return THAI_MD.slice(from, next < 0 ? undefined : next);
}

/** Rows of the table under a ### heading in the T32 section, as [English, Thai]. */
function t32Rows(heading) {
  const section = t32Section();
  const from = section.indexOf(`\n${heading}\n`);
  assert.ok(from >= 0, `the T32 section has "${heading}"`);
  const next = section.indexOf('\n### ', from + 1);
  return section.slice(from, next < 0 ? undefined : next).split('\n')
    .filter((l) => l.startsWith('| ') && !l.startsWith('| English |'))
    .map((l) => l.slice(2, -2).split(' | '));
}

describe('T32 tester: THAI.md pairs the Thai on the keg pages with the English in the same place', () => {
  const en = pieces(KEG_HTML.en);
  const th = pieces(KEG_HTML.th);

  test('the two keg pages have the same pieces of text, in the same order', () => {
    assert.equal(th.length, en.length);
  });

  test('every piece of Thai on th/keg.html sits on a THAI.md row next to the English from keg.html', () => {
    const unpaired = [];
    th.forEach((t, i) => {
      if (THAI.test(t) && !paired(en[i], t)) unpaired.push(`| ${en[i]} | ${t} |`);
    });
    assert.deepEqual(unpaired, []);
  });

  test('THAI.md has the T32 section, with the keg page, the priming page line and the i18n.js words', () => {
    const section = t32Section();
    for (const heading of ['### Keg carbonation page (`docs/th/keg.html`)', '### Calculator page, the line to the keg calculator (`docs/th/calculator.html`)', '### Text the keg calculator writes while you type (`docs/js/i18n.js`)']) {
      assert.ok(section.includes(`\n${heading}\n`), heading);
    }
  });

  test('every Thai row on the T32 keg page table is still on th/keg.html', () => {
    const onPage = new Set(th);
    const rows = t32Rows('### Keg carbonation page (`docs/th/keg.html`)');
    assert.ok(rows.length > 0);
    const stale = rows.filter(([, t]) => !onPage.has(t));
    assert.deepEqual(stale, []);
  });

  test('the new line on th/calculator.html sits next to the English line on calculator.html, and its link text too', () => {
    const line = (html) => html.match(/<p class="no-print">([^<]*<a href="keg\.html">([^<]*)<\/a>[^<]*)<\/p>/);
    const [, enLine, enLink] = line(CALC_HTML.en);
    const [, thLine, thLink] = line(CALC_HTML.th);
    const plain = (s) => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    const rows = t32Rows('### Calculator page, the line to the keg calculator (`docs/th/calculator.html`)');
    assert.deepEqual(rows, [[plain(enLine), plain(thLine)], [`${enLink} (the link)`, thLink]]);
  });

  test('every Thai keg string in i18n.js sits next to its English in the T32 i18n.js table', () => {
    const rows = t32Rows('### Text the keg calculator writes while you type (`docs/js/i18n.js`)');
    const want = [
      [TEXT.en.keg.fieldNames.targetVols, TEXT.th.keg.fieldNames.targetVols],
      [TEXT.en.keg.fieldNames.tempC, TEXT.th.keg.fieldNames.tempC],
      [TEXT.en.keg.promptFill, TEXT.th.keg.promptFill],
      [TEXT.en.keg.noPressureNeeded, TEXT.th.keg.noPressureNeeded],
      // The warm-keg note, added after the T32 review.
      [TEXT.en.keg.highPressure, TEXT.th.keg.highPressure],
      [TEXT.en.keg.announceResult, TEXT.th.keg.announceResult],
      ...Object.entries(TEXT.th.keg.errors).map(([key, thai]) => [`(${key})`, thai]),
    ];
    assert.deepEqual(rows, want);
  });

  test('every keg error row in THAI.md names a message keg.js can really give', () => {
    for (const key of Object.keys(TEXT.th.keg.errors)) {
      const [field, code] = key.split('.');
      const input = { targetVols: '2.4', tempC: '4', [field]: { empty: '', 'not-number': 'x', 'out-of-range': '99' }[code] };
      assert.throws(() => calculateKeg(input), (err) => err instanceof KegInputError && err.field === field && err.code === code, key);
    }
  });
});
