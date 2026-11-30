// T32 tester checks, round 2: the three wording fixes after the first review.
//
//   1. The zero line: beer this cold takes up the target with the gauge at 0,
//      so set the regulator as low as it goes. No pressure figure, and nothing
//      may say the beer "already holds" the CO2 (it still needs gas).
//   2. The warm-keg note above about 2 bar (HIGH_PRESSURE_BAR, compared with
//      the figure as the page shows it).
//   3. "Colder beer needs a lower setting".
//
// These fill gaps the builder's tests leave: the whole keg page and every keg
// string (not just the zero line) checked for the old meaning, the 2 bar
// edge checked every 0.001 °C around the crossing for every target, the
// screen-reader line over typed sequences (as the page chains it), and
// THAI.md's review notes quoting what the page really says.
//
// Checked in a real browser too (Chromium via Playwright: both languages, the
// 2 bar edge, the live region, 360 and 320 px, keyboard only); that run is in
// the T32 round 2 tester report, not here: npm test has no browser.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { calculateKeg, VOLS_RANGE } from '../docs/js/keg.js';
import { HIGH_PRESSURE_BAR, computeKegView, kegAnnouncement } from '../docs/js/keg-page.js';
import { STYLE_PRESETS } from '../docs/js/priming.js';
import { TEXT, fill } from '../docs/js/i18n.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const PROJECT = read('../PROJECT.md');
const THAI_MD = read('../THAI.md');
const KEG_HTML = { en: read('../docs/keg.html'), th: read('../docs/th/keg.html') };
const LANGS = ['en', 'th'];

const view = (targetVols, tempC, lang = 'en') => computeKegView({ style: 'custom', targetVols, tempC }, { lang });
const NOTE = { en: TEXT.en.keg.highPressure, th: TEXT.th.keg.highPressure };
const ZERO = { en: TEXT.en.keg.noPressureNeeded, th: TEXT.th.keg.noPressureNeeded };
const figuresLine = (lang, bar, psi) => fill(TEXT[lang].keg.announceResult, { bar, psi });

/** Every string under an object, however deep. */
function strings(obj) {
  if (typeof obj === 'string') return [obj];
  if (!obj || typeof obj !== 'object') return [];
  return Object.values(obj).flatMap(strings);
}

/** The text a reader sees on a page: tags, scripts and comments out. */
function pageText(html) {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ');
}

/**
 * The screen-reader lines for a run of field values, worked out the way the
 * page does it: the opening view reads nothing, then after each pause the
 * line compares the view now with the view the last line came from.
 */
function readOut(steps, lang) {
  let before = computeKegView({}, { lang, touched: [] });
  const lines = [];
  for (const [targetVols, tempC] of steps) {
    const now = view(targetVols, tempC, lang);
    lines.push(kegAnnouncement(now, before, lang));
    before = now;
  }
  return lines;
}

// The old meaning, in both languages: "already holds", "no extra pressure".
const OLD_MEANING = /already hold|no extra pressure|อยู่แล้ว|ไม่ต้องเพิ่มแรงดัน/i;

// ==========================================================================
// 1. The zero line
// ==========================================================================

describe('T32 round 2 tester: the zero line', () => {
  for (const lang of LANGS) {
    test(`${lang}: the zero line gives no pressure figure and no unit`, () => {
      const words = ZERO[lang].replace(/CO2/g, '');
      assert.doesNotMatch(words, /[\d๐-๙]/, 'no figure');
      assert.doesNotMatch(words, /\bbar\b|\bpsi\b|บาร์/i, 'no unit');
    });

    test(`${lang}: the zero line says the beer ends up a little above the target`, () => {
      const above = lang === 'en' ? 'The beer ends up a little above the target.' : 'เบียร์จะได้ CO2 สูงกว่าค่าเป้าหมายเล็กน้อย';
      assert.ok(ZERO[lang].endsWith(above), ZERO[lang]);
    });

    test(`${lang}: a pressure that rounds to 0.00 bar is read out as the zero line, not as "0.00 bar"`, () => {
      // 1.636 volumes at 0 °C is about 0.003 psi: above 0, but 0.00 bar shown.
      assert.ok(calculateKeg({ targetVols: '1.636', tempC: '0' }).psi > 0);
      const line = kegAnnouncement(view('1.636', '0', lang), null, lang);
      assert.equal(line, ZERO[lang]);
    });
  }

  test('nothing on either keg page says the beer already holds the CO2 or needs no extra pressure', () => {
    for (const lang of LANGS) {
      const hit = pageText(KEG_HTML[lang]).match(new RegExp(`.{0,40}(${OLD_MEANING.source}).{0,40}`, 'i'));
      assert.equal(hit, null, `${lang}: ${hit?.[0]}`);
    }
  });

  test('no keg string in i18n.js, in either language, says the beer already holds the CO2 or needs no extra pressure', () => {
    for (const lang of LANGS) {
      const hits = strings(TEXT[lang].keg).filter((s) => OLD_MEANING.test(s));
      assert.deepEqual(hits, [], lang);
    }
  });

  test('the zero line shows for every target and temperature where the formula gives 0 psi or less', () => {
    for (let c = 0; c <= 30; c += 0.5) {
      for (let v = VOLS_RANGE.min; v <= VOLS_RANGE.max + 1e-9; v += 0.05) {
        const r = calculateKeg({ targetVols: v.toFixed(2), tempC: c.toFixed(1) });
        if (!r.noPressureNeeded) continue;
        const w = view(v.toFixed(2), c.toFixed(1));
        assert.deepEqual([w.noPressureNeeded, w.hasResult, w.highPressure, w.barText, w.psiText], [true, false, false, '', ''], `${c} °C, ${v.toFixed(2)}`);
      }
    }
  });
});

// ==========================================================================
// 2. The warm-keg note, above 2.00 bar as the page shows it
// ==========================================================================

describe('T32 round 2 tester: the warm-keg note above 2 bar', () => {
  test('PROJECT.md\'s example, 30 °C at 3.5 volumes "about 3.9 bar", shows 3.95 bar and 57.2 psi with the note', () => {
    const said = PROJECT.match(/30 °C at 3\.5 volumes is about (\d+\.\d) bar/);
    assert.ok(said, 'PROJECT.md gives the 30 °C, 3.5 volumes example');
    const r = calculateKeg({ targetVols: '3.5', tempC: '30' });
    assert.equal(r.bar.toFixed(1), said[1], `${r.bar} bar`);
    for (const lang of LANGS) {
      const w = view('3.5', '30', lang);
      assert.deepEqual([w.barText, w.psiText, w.highPressure], ['3.95', '57.2', true], lang);
    }
  });

  test('for every target from 1.0 to 4.5 volumes, checked every 0.001 °C around its 2 bar crossing, the note shows exactly when the bar figure shown is above 2.00', () => {
    let crossings = 0;
    for (let v10 = 10; v10 <= 45; v10 += 1) {
      const v = (v10 / 10).toFixed(1);
      // Where the setting first passes 2.005 bar (the first "2.01"), by halving.
      const bar = (c) => calculateKeg({ targetVols: v, tempC: String(c) }).bar ?? 0;
      if (bar(30) < 2.005 || bar(0) >= 2.005) continue;
      let lo = 0;
      let hi = 30;
      while (hi - lo > 1e-6) {
        const mid = (lo + hi) / 2;
        if (bar(mid) < 2.005) lo = mid; else hi = mid;
      }
      crossings += 1;
      for (let c = Math.max(0, hi - 0.05); c <= Math.min(30, hi + 0.05); c += 0.001) {
        const w = view(v, c.toFixed(3));
        assert.equal(w.hasResult, true, `${v} at ${c.toFixed(3)} °C`);
        assert.equal(w.highPressure, Number(w.barText) > 2.0, `${v} volumes at ${c.toFixed(3)} °C: ${w.barText} bar`);
      }
    }
    assert.ok(crossings >= 20, `targets that cross 2 bar inside 0 to 30 °C: ${crossings}`);
  });

  test('the note never sits next to "2.00" and always sits next to "2.01"', () => {
    const seen = new Map();
    for (let c = 0; c <= 30; c += 0.01) {
      for (const v of ['2.4', '2.6', '3.0', '3.5', '4.0', '4.5']) {
        const w = view(v, c.toFixed(2));
        if (w.barText === '2.00' || w.barText === '2.01') seen.set(`${w.barText}:${w.highPressure}`, true);
      }
    }
    assert.deepEqual([...seen.keys()].sort(), ['2.00:false', '2.01:true']);
    assert.equal(HIGH_PRESSURE_BAR, 2.0);
  });

  test('every style\'s usual target in a 4 °C keg shows figures and no note', () => {
    for (const preset of STYLE_PRESETS) {
      if (preset.default === null) continue;
      const w = view(preset.default.toFixed(1), '4');
      assert.deepEqual([w.hasResult, w.highPressure], [true, false], `${preset.id}: ${w.barText} bar`);
    }
  });

  test('the PROJECT.md reference cases at 4 °C (2.4 and 2.6 volumes) show no note in either language', () => {
    for (const lang of LANGS) {
      assert.deepEqual([view('2.4', '4', lang).barText, view('2.4', '4', lang).highPressure], ['0.74', false]);
      assert.deepEqual([view('2.6', '4', lang).barText, view('2.6', '4', lang).highPressure], ['0.89', false]);
    }
  });

  test('both keg pages ship the two notes empty, so their words come only from i18n.js', () => {
    for (const lang of LANGS) {
      for (const id of ['note-high-pressure', 'note-no-pressure']) {
        assert.match(KEG_HTML[lang], new RegExp(`<p class="[^"]*" id="${id}" hidden></p>`), `${lang}: #${id}`);
      }
    }
  });
});

// ==========================================================================
// The screen-reader line over a run of typing, as the page chains it
// ==========================================================================

describe('T32 round 2 tester: the screen-reader line', () => {
  for (const lang of LANGS) {
    test(`${lang}: going from the warm-keg note straight to the zero line reads the zero line alone, word for word`, () => {
      const [, line] = readOut([['3.5', '30'], ['1.5', '0']], lang);
      assert.equal(line, ZERO[lang]);
    });

    test(`${lang}: going from the zero line straight to a warm setting reads the figures, then the note`, () => {
      const [, line] = readOut([['1.5', '0'], ['3.5', '30']], lang);
      assert.equal(line, `${figuresLine(lang, '3.95', '57.2')} ${NOTE[lang]}`);
    });

    test(`${lang}: the note is read once each time it appears, never while it stays on screen`, () => {
      // A brewer warming the keg past 2 bar, on up, back down, and up again.
      const temps = ['4', '10', '19', '19.87', '19.88', '20', '25', '30', '25', '19.8', '10', '22', '28', '30'];
      const steps = temps.map((c) => ['2.6', c]);
      const lines = readOut(steps, lang);
      const shown = steps.map(([v, c]) => view(v, c, lang).highPressure);
      const appearances = shown.filter((s, i) => s && !(shown[i - 1] ?? false)).length;
      const withNote = lines.filter((l) => l.includes(NOTE[lang]));
      assert.equal(appearances, 2);
      assert.equal(withNote.length, appearances, lines.join('\n'));
      lines.forEach((l, i) => {
        if (shown[i] && shown[i - 1]) assert.ok(!l.includes(NOTE[lang]), `step ${i}: ${l}`);
        if (l.includes(NOTE[lang])) assert.ok(l.endsWith(` ${NOTE[lang]}`), 'the note comes after the figures');
      });
    });

    test(`${lang}: with the note already showing, any other warm setting reads the figures only`, () => {
      const warm = [['3.5', '30'], ['4.5', '30'], ['2.4', '30'], ['3.0', '20'], ['4.5', '4']].map(([v, c]) => view(v, c, lang));
      for (const a of warm) {
        assert.equal(a.highPressure, true);
        for (const b of warm) {
          if (a === b) continue;
          assert.equal(kegAnnouncement(b, a, lang), figuresLine(lang, b.barText, b.psiText));
        }
      }
    });
  }
});

// ==========================================================================
// THAI.md: the new and changed strings, and the review notes
// ==========================================================================

describe('T32 round 2 tester: THAI.md', () => {
  const rows = THAI_MD.split('\n').filter((l) => l.startsWith('| ')).map((l) => l.slice(2, -2).split(' | '));
  const hasRow = (en, th) => rows.some(([e, t]) => e === en && t === th);

  test('THAI.md lists the new zero line and the warm-keg note next to their English, word for word', () => {
    for (const key of ['noPressureNeeded', 'highPressure']) {
      assert.ok(hasRow(TEXT.en.keg[key], TEXT.th.keg[key]), key);
    }
  });

  test('THAI.md lists the changed note under the results ("Colder beer needs a lower setting") next to its Thai, as both pages show it', () => {
    const note = (lang) => KEG_HTML[lang].match(/<p class="small muted">([^<]*)<\/p>/)[1];
    assert.ok(note('en').endsWith('Colder beer needs a lower setting.'));
    assert.ok(hasRow(note('en'), note('th')), `| ${note('en')} | ${note('th')} |`);
  });

  test('THAI.md no longer lists the old zero line or the old "faster" sentence', () => {
    assert.ok(!THAI_MD.includes('No extra pressure needed: at this temperature the beer already holds this much CO2.'));
    assert.ok(!THAI_MD.includes('ไม่ต้องเพิ่มแรงดัน ที่อุณหภูมินี้เบียร์มี CO2 ถึงระดับนี้อยู่แล้ว'));
    assert.ok(!THAI_MD.includes('Colder beer takes up CO2 faster'));
    assert.ok(!THAI_MD.includes('เบียร์ที่เย็นกว่าจะรับ CO2 ได้เร็วกว่า'));
  });

  test('THAI.md\'s review notes quote the start of the new Thai lines as i18n.js has them', () => {
    const quoted = [...THAI_MD.matchAll(/: ([^\s:][^:…]*?) …/g)].map((m) => m[1].trim());
    for (const key of ['noPressureNeeded', 'highPressure']) {
      assert.ok(quoted.some((q) => TEXT.th.keg[key].startsWith(q) && q.length > 20), `${key}: ${quoted.join(' / ')}`);
    }
  });

  test('THAI.md\'s screen-reader example (2.4 volumes at 30 °C) is what the Thai page really reads out', () => {
    const example = THAI_MD.match(/for 2\.4 volumes at 30 °C "([^"]+?) …"/);
    assert.ok(example, 'THAI.md has the 2.4 volumes at 30 °C example');
    const line = kegAnnouncement(view('2.4', '30', 'th'), null, 'th');
    assert.ok(line.startsWith(example[1]), `${line}\nvs\n${example[1]}`);
    assert.ok(line.endsWith(NOTE.th));
  });
});
