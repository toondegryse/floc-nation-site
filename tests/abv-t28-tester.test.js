// T28 tester checks: the ABV calculator page in English and Thai.
//
// These fill gaps the builder's tests leave. The reference cases are read
// from PROJECT.md's "ABV reference" table itself and worked out here from its
// formulas, not copied from abv.js or another test. The rest covers text that
// is not a plain number on the page, that abv-page.js stores and sends
// nothing, the notes on when to take readings, THAI.md pairing the ABV page's
// Thai with the English in the same place, COPY.md marking the new home page
// line as not signed off, and the ABV page in print.
//
// Checked in a real browser too (Chromium, 360 and 320 px, keyboard only);
// that run is in the T28 tester report, not here: npm test has no browser.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { computeAbvView } from '../docs/js/abv-page.js';
import { TEXT, fill } from '../docs/js/i18n.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const PROJECT = read('../PROJECT.md');
const THAI_MD = read('../THAI.md');
const COPY_MD = read('../COPY.md');
const CSS = read('../docs/css/site.css');
const PAGE_JS = read('../docs/js/abv-page.js');
const ABV_HTML = { en: read('../docs/abv.html'), th: read('../docs/th/abv.html') };
const THAI = /[฀-๿]/;
const LANGS = ['en', 'th'];

// ==========================================================================
// PROJECT.md "ABV reference": the table and the formulas
// ==========================================================================

/** The rows of the table under "### ABV reference", as cells. */
function abvTable() {
  const from = PROJECT.indexOf('### ABV reference');
  assert.ok(from >= 0, 'PROJECT.md has "### ABV reference"');
  const section = PROJECT.slice(from, PROJECT.indexOf('\n## ', from + 1));
  const lines = section.split('\n').filter((l) => l.startsWith('| '));
  assert.match(lines[0], /^\| OG \| FG \| Read at \| Hydrometer \| Corrected OG \/ FG \| ABV % \| Attenuation % \|$/);
  // lines[0] is the header; the |---| row doesn't start with "| ", so it is already out.
  return lines.slice(1).map((l) => l.slice(2, -2).split(' | '));
}

/** "20 °C" (both readings) or "OG at 30 °C, FG at 20 °C" (each its own). */
function readAt(cell) {
  const both = cell.match(/^([\d.]+) °C$/);
  if (both) return { ogTempC: both[1], fgTempC: both[1] };
  const each = cell.match(/^OG at ([\d.]+) °C, FG at ([\d.]+) °C$/);
  assert.ok(each, `"Read at" cell: ${cell}`);
  return { ogTempC: each[1], fgTempC: each[2] };
}

const CASES = abvTable().map(([og, fg, at, hydrometer, corrected, abv, att]) => {
  const [correctedOg, correctedFg] = corrected.split(' / ').map(Number);
  return { og, fg, ...readAt(at), calibrationTempC: hydrometer.match(/^([\d.]+) °C$/)[1], table: { correctedOg, correctedFg, abv: Number(abv), att: Number(att) } };
});

// PROJECT.md's formulas, worked out here.
const toF = (c) => (c * 9) / 5 + 32;
const k = (f) => 1.00130346 - 0.000134722124 * f + 0.00000204052596 * f ** 2 - 0.00000000232820948 * f ** 3;
const corrected = (reading, sampleC, calibrationC) => (reading * k(toF(sampleC))) / k(toF(calibrationC));
function workedOut(c) {
  const og = corrected(Number(c.og), Number(c.ogTempC), Number(c.calibrationTempC));
  const fg = corrected(Number(c.fg), Number(c.fgTempC), Number(c.calibrationTempC));
  return { og, fg, abv: (og - fg) * 131.25, att: ((og - fg) / (og - 1)) * 100 };
}
const TOL = { gravity: 0.0005, abv: 0.05, att: 0.1 };
const caseLabel = (c) =>
  c.ogTempC === c.fgTempC ? `OG ${c.og}, FG ${c.fg}, both read at ${c.ogTempC} °C` : `OG ${c.og} read at ${c.ogTempC} °C, FG ${c.fg} at ${c.fgTempC} °C`;

describe('T28 tester: the PROJECT.md reference cases on the ABV page, read from the table', () => {
  test('PROJECT.md lists six ABV reference cases, and its own formulas give its figures', () => {
    assert.equal(CASES.length, 6);
    for (const c of CASES) {
      const w = workedOut(c);
      assert.ok(Math.abs(w.og - c.table.correctedOg) <= TOL.gravity, `${caseLabel(c)}: corrected OG ${w.og}`);
      assert.ok(Math.abs(w.fg - c.table.correctedFg) <= TOL.gravity, `${caseLabel(c)}: corrected FG ${w.fg}`);
      assert.ok(Math.abs(w.abv - c.table.abv) <= TOL.abv, `${caseLabel(c)}: ABV ${w.abv}`);
      assert.ok(Math.abs(w.att - c.table.att) <= TOL.att, `${caseLabel(c)}: attenuation ${w.att}`);
    }
  });

  for (const lang of LANGS) {
    for (const [i, c] of CASES.entries()) {
      const w = workedOut(c);
      const want = { abv: w.abv.toFixed(2), att: w.att.toFixed(1), og: w.og.toFixed(4), fg: w.fg.toFixed(4) };
      test(`${lang}: case ${i + 1} (${caseLabel(c)}) shows ${want.abv} % ABV, ${want.att} % attenuation and corrected ${want.og} / ${want.fg}, within PROJECT.md's tolerance`, () => {
        const view = computeAbvView({ og: c.og, fg: c.fg, ogTempC: c.ogTempC, fgTempC: c.fgTempC, calibrationTempC: c.calibrationTempC }, { lang });
        assert.equal(view.hasResult, true);
        assert.deepEqual(view.errors, {});
        assert.equal(view.abvText, want.abv);
        assert.equal(view.attenuationText, want.att);
        assert.equal(view.correctedText, fill(TEXT[lang].abv.corrected, { og: want.og, fg: want.fg }));
        assert.ok(Math.abs(Number(view.abvText) - c.table.abv) <= TOL.abv, `ABV ${view.abvText} against ${c.table.abv}`);
        assert.ok(Math.abs(Number(view.attenuationText) - c.table.att) <= TOL.att, `attenuation ${view.attenuationText} against ${c.table.att}`);
        assert.ok(Math.abs(Number(want.og) - c.table.correctedOg) <= TOL.gravity);
        assert.ok(Math.abs(Number(want.fg) - c.table.correctedFg) <= TOL.gravity);
        assert.deepEqual(view.notes, [], 'no attenuation note: every case is between 50 and 100 %');
      });
    }
  }
});

// ==========================================================================
// Text that is not a plain number, on the page
// ==========================================================================

// Good values for every field, so only the field under test is wrong.
const GOOD = { og: '1.050', ogTempC: '20', fg: '1.010', fgTempC: '20', calibrationTempC: '20' };
const NOT_NUMBER_EN = {
  og: 'Starting gravity must be a number, like 1.050.',
  fg: 'Final gravity must be a number, like 1.010.',
  ogTempC: 'OG sample temperature must be a number.',
  fgTempC: 'FG sample temperature must be a number.',
  calibrationTempC: 'Calibration temperature must be a number.',
};
const TYPOS = {
  og: { hex: '0x1', 'thousands comma': '1,050', 'decimal comma': '1,05' },
  fg: { hex: '0x3F2', 'thousands comma': '1,010', 'decimal comma': '1,01' },
  ogTempC: { hex: '0x14', 'decimal comma': '20,5' },
  fgTempC: { hex: '0x14', 'decimal comma': '20,5' },
  calibrationTempC: { hex: '0x14', 'decimal comma': '20,5' },
};

describe('T28 tester: hex and comma text gets "must be a number" on the field it was typed in', () => {
  for (const lang of LANGS) {
    for (const [field, typos] of Object.entries(TYPOS)) {
      for (const [kind, text] of Object.entries(typos)) {
        const want = lang === 'en' ? NOT_NUMBER_EN[field] : TEXT.th.abv.errors[`${field}.not-number`];
        test(`${lang}: ${kind} "${text}" in ${field} gets "${want}" on ${field} only, and no figures`, () => {
          const view = computeAbvView({ ...GOOD, [field]: text }, { lang });
          assert.deepEqual(view.errors, { [field]: want });
          assert.equal(view.hasResult, false);
          assert.equal(view.abvText, '');
          assert.equal(view.prompt, TEXT[lang].promptFix);
        });
      }
    }
  }
});

// ==========================================================================
// Nothing stored, nothing sent
// ==========================================================================

describe('T28 tester: abv-page.js stores nothing and sends nothing', () => {
  // Comments say "Nothing is stored and nothing is sent", so leave them out.
  const code = PAGE_JS.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');

  test('abv-page.js imports only abv.js and i18n.js, from the site itself', () => {
    const imports = [...code.matchAll(/\bimport\b[^'"]*['"]([^'"]+)['"]/g)].map((m) => m[1]).sort();
    assert.deepEqual(imports, ['./abv.js', './i18n.js']);
    assert.doesNotMatch(code, /\bimport\s*\(/, 'no dynamic import');
  });

  test('abv-page.js uses no storage, cookies or network', () => {
    for (const api of [/localStorage/, /sessionStorage/, /indexedDB/, /document\.cookie/, /\bcaches\b/, /\bfetch\s*\(/, /XMLHttpRequest/, /sendBeacon/, /WebSocket/, /EventSource/, /serviceWorker/]) {
      assert.doesNotMatch(code, api);
    }
  });

  test('abv-page.js leaves the address alone (no history or location changes)', () => {
    assert.doesNotMatch(code, /\b(pushState|replaceState)\b/);
    assert.doesNotMatch(code, /location\s*(\.\s*(href|hash|search|pathname)\s*)?=(?!=)/);
    assert.doesNotMatch(code, /location\s*\.\s*(assign|replace|reload)\s*\(/);
  });

  test('both ABV pages have no form, so nothing can be submitted', () => {
    for (const lang of LANGS) assert.doesNotMatch(ABV_HTML[lang], /<form\b/i, lang);
  });
});

// ==========================================================================
// When to take readings
// ==========================================================================

describe('T28 tester: the page says when to take each reading', () => {
  const hint = (html, id) => html.match(new RegExp(`<p class="hint" id="${id}">([^<]+)</p>`))?.[1];

  test('en: the OG hint says to read it before the yeast goes in, the FG hint once two readings days apart match', () => {
    assert.match(hint(ABV_HTML.en, 'og-hint'), /before the yeast goes in/);
    assert.match(hint(ABV_HTML.en, 'fg-hint'), /two readings a few days apart match/);
  });

  test('th: the OG and FG hints are Thai, and THAI.md pairs each with its English', () => {
    for (const id of ['og-hint', 'fg-hint']) {
      const th = hint(ABV_HTML.th, id);
      assert.match(th, THAI, id);
      assert.ok(THAI_MD.includes(`| ${hint(ABV_HTML.en, id)} | ${th} |`), `THAI.md row for ${id}`);
    }
  });

  test('both temperature hints say the field is optional', () => {
    for (const id of ['og-temp-c-hint', 'fg-temp-c-hint']) {
      assert.match(hint(ABV_HTML.en, id), /^Optional\./, id);
      assert.match(hint(ABV_HTML.th, id), /^ไม่ต้องใส่ก็ได้/, id);
    }
  });
});

// ==========================================================================
// THAI.md: each piece of Thai on the ABV page next to its English
// ==========================================================================

/**
 * The text of a page in document order: text between tags (a visually hidden
 * span counts as part of the text around it, as a screen reader reads it),
 * then the content, aria-label and alt attributes.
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

describe('T28 tester: THAI.md pairs the Thai on the ABV page with the English in the same place', () => {
  const en = pieces(ABV_HTML.en);
  const th = pieces(ABV_HTML.th);

  test('the two ABV pages have the same pieces of text, in the same order', () => {
    assert.equal(th.length, en.length);
  });

  test('every piece of Thai on th/abv.html sits on a THAI.md row next to the English from abv.html', () => {
    const unpaired = [];
    th.forEach((t, i) => {
      if (THAI.test(t) && !paired(en[i], t)) unpaired.push(`| ${en[i]} | ${t} |`);
    });
    assert.deepEqual(unpaired, []);
  });

  test('THAI.md has the T28 section, with the ABV page, the header links and the home page line', () => {
    const from = THAI_MD.indexOf('## Added Sun 29 Nov (T28)');
    assert.ok(from >= 0, 'THAI.md has "## Added Sun 29 Nov (T28)"');
    const section = THAI_MD.slice(from);
    for (const heading of ['### ABV calculator page (`docs/th/abv.html`)', '### Header links on every page', '### Home page copy (`docs/th/index.html`)', '### Text the ABV calculator writes while you type (`docs/js/i18n.js`)']) {
      assert.ok(section.includes(heading), heading);
    }
  });

  // T31 replaced the menu's Priming and ABV links with one Tools link, so the
  // menu has two page links now, on every page, the Tools page included.
  for (const file of ['index.html', 'tools.html', 'calculator.html', 'abv.html', 'keg.html', 'refractometer.html', 'units.html', 'brew-day.html']) {
    test(`th/${file}: each Thai menu label sits on a THAI.md row next to the English label of ${file}`, () => {
      const nav = (html) => [...html.match(/<nav class="site-nav"[\s\S]*?<\/nav>/)[0].matchAll(/<a\b(?![^>]*hreflang)[^>]*>([^<]+)<\/a>/g)].map((m) => m[1]);
      const enNav = nav(read(`../docs/${file}`));
      const thNav = nav(read(`../docs/th/${file}`));
      assert.equal(thNav.length, 2);
      thNav.forEach((t, i) => {
        if (THAI.test(t)) assert.ok(paired(enNav[i], t), `| ${enNav[i]} | ${t} |`);
        else assert.equal(t, enNav[i], 'a label left in Latin letters is the same as the English one');
      });
    });
  }
});

// ==========================================================================
// COPY.md: the new home page line waits for Toon
// ==========================================================================

describe('T28 tester: COPY.md marks the new ABV line on the home page as not signed off', () => {
  const LINE = 'Fermentation finished? The ABV calculator works out how strong your beer is from the starting and final gravity.';

  test('the English line is in COPY.md, followed by a note that says it is not signed off yet', () => {
    const lines = COPY_MD.split('\n');
    const at = lines.indexOf(LINE);
    assert.ok(at >= 0, 'COPY.md has the line');
    const note = lines.slice(at + 1).find((l) => l.trim() !== '');
    assert.match(note, /^\*.*\*$/, 'the next paragraph is an italic note');
    assert.match(note, /not signed off yet/);
  });

  test('the note at the top of COPY.md says the English is final apart from this one new line', () => {
    const intro = COPY_MD.split('\n').find((l) => l.startsWith('*Home page text'));
    assert.match(intro, /apart from one new line in section 4 about the ABV calculator/);
    assert.match(intro, /haven't seen yet/);
  });

  test('the home page shows the same words as COPY.md, with "ABV calculator" as the link', () => {
    const home = read('../docs/index.html');
    const p = home.match(/<p>Fermentation finished\?[\s\S]*?<\/p>/)?.[0] ?? '';
    assert.equal(p.replace(/<[^>]*>/g, ''), LINE);
    assert.match(p, /<a href="abv\.html">ABV calculator<\/a>/);
  });
});

// ==========================================================================
// The ABV page in print
// ==========================================================================

/** The rules inside @media print, as { selectors, decls }. */
function printRules() {
  const start = CSS.indexOf('@media print {');
  assert.ok(start >= 0, 'site.css has @media print');
  let depth = 0;
  let end = start;
  for (let i = CSS.indexOf('{', start); i < CSS.length; i += 1) {
    if (CSS[i] === '{') depth += 1;
    if (CSS[i] === '}') depth -= 1;
    if (depth === 0) {
      end = i;
      break;
    }
  }
  const body = CSS.slice(CSS.indexOf('{', start) + 1, end).replace(/\/\*[\s\S]*?\*\//g, '');
  return [...body.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selectors: m[1].split(',').map((s) => s.trim()),
    decls: Object.fromEntries(m[2].split(';').map((d) => d.split(':').map((x) => x.trim())).filter((d) => d.length === 2 && d[0])),
  }));
}

describe('T28 tester: the ABV page in print', () => {
  const rules = printRules();
  const hasRule = (selector, prop, value) => rules.some((r) => r.selectors.includes(selector) && r.decls[prop] === value);

  test('the menu and the hints are left off paper, and the ABV page uses those classes', () => {
    assert.ok(hasRule('.site-nav', 'display', 'none'));
    assert.ok(hasRule('.hint', 'display', 'none'));
    for (const lang of LANGS) {
      assert.match(ABV_HTML[lang], /<nav class="site-nav"/, lang);
      for (const id of ['og-hint', 'og-temp-c-hint', 'fg-hint', 'fg-temp-c-hint', 'calibration-temp-c-hint']) {
        assert.match(ABV_HTML[lang], new RegExp(`<p class="hint" id="${id}">`), `${lang} #${id}`);
      }
    }
  });

  test('the figures print navy with no navy panel, because they sit in .card--dark', () => {
    assert.ok(hasRule('.card--dark', 'color', 'var(--navy)'));
    assert.ok(hasRule('.card--dark', 'background', 'none'));
    for (const lang of LANGS) assert.match(ABV_HTML[lang], /<div class="card card--dark" id="result-values" hidden>/, lang);
  });

  // Was a todo: seen in Chromium on A4 paper (en and th, T28 tester), the
  // readings filled page 1, "Your beer" was the last line on it and the
  // figures started page 2. T33 added a print rule that keeps headings with
  // what follows; in Chromium on A4 "Your beer" now starts page 2 with the
  // figures (T33 builder). npm test has no browser, so this checks the rule.
  test('the results heading ("Your beer") stays on the same page as the figures', () => {
    const keepsHeading = rules.some(
      (r) => r.selectors.some((s) => /(^|[\s>])(h2|\.card__title|#result-heading)$/.test(s)) && ['avoid', 'avoid-page'].includes(r.decls['break-after'] ?? r.decls['page-break-after']),
    );
    const keepsSection = rules.some((r) => r.selectors.some((s) => /\.stack$/.test(s)) && ['avoid', 'avoid-page'].includes(r.decls['break-inside'] ?? r.decls['page-break-inside']));
    assert.ok(keepsHeading || keepsSection, 'a print rule keeps the results heading with the figures');
  });

  test('the rule reaches the results heading on the ABV, keg and refractometer pages: an h2 straight before #result (T33)', () => {
    const h2Rule = rules.find((r) => r.selectors.includes('h2') && r.decls['break-after'] === 'avoid');
    assert.ok(h2Rule, 'a print rule sets break-after: avoid on h2');
    assert.equal(h2Rule.decls['page-break-after'], 'avoid', 'and the older page-break-after, for older browsers');
    for (const file of ['abv.html', 'th/abv.html', 'keg.html', 'th/keg.html', 'refractometer.html', 'th/refractometer.html']) {
      const html = read(`../docs/${file}`);
      assert.match(html, /<h2 class="card__title" id="result-heading">[^<]+<\/h2>\s*<div id="result">/, file);
    }
  });
});
