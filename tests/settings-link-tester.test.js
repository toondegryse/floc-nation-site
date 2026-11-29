// T27 tester checks: the priming calculator's settings link and bottling card.
//
// Part 1: the calculator checklist (.claude/agents/tester.md) opened from a
// settings link: table sugar, a target below the residual CO2, a target above
// 3.0 volumes, and bad input. Expected figures come from the PROJECT.md
// formula, worked out here, not from priming.js.
//
// Part 2: the printed home page. T27's print stylesheet must leave the home
// page footer readable on white paper: every footer text prints navy.
//
// The real-browser checks for T27 (Chromium: links, history, Copy link,
// print to PDF) ran outside `npm test`, which uses no packages. See the T27
// tester report.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { DEFAULT_VALUES, computeView, readSettingsFragment, targetForStyle } from '../docs/js/calculator.js';
import { TEXT } from '../docs/js/i18n.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

// ==========================================================================
// Part 1: the calculator checklist from a settings link
// ==========================================================================

/** PROJECT.md's formula, worked out here. */
function reference({ litres, tempC, target, factor, bottleMl = 330 }) {
  const f = (tempC * 9) / 5 + 32;
  const residual = 3.0378 - 0.050062 * f + 0.00026555 * f * f;
  const batch = (target - residual) * litres * factor;
  return { residual, batch, perBottle: (batch * (bottleMl / 1000)) / litres };
}

/**
 * What the page shows when it opens on this address: the fields the link
 * fills in, the rest at their opening values (a style's own target when the
 * link names a style but no target), and only the filled-in text fields
 * counted as typed in (docs/js/calculator.js, applySettings).
 */
function viewForLink(hash, lang = 'en') {
  const { values } = readSettingsFragment(hash);
  const style = values.style ?? DEFAULT_VALUES.style;
  const fields = { ...DEFAULT_VALUES, targetVols: targetForStyle(style) ?? DEFAULT_VALUES.targetVols, ...values };
  const touched = new Set(['litres', 'customBottleMl', 'targetVols', 'tempC'].filter((key) => key in values));
  return { fields, view: computeView(fields, { touched, lang }) };
}

describe('T27 tester: the calculator checklist opened from a settings link', () => {
  test('a link with table sugar gives the table-sugar figures for the first reference case', () => {
    const want = reference({ litres: 20, tempC: 20, target: 2.4, factor: 3.82 });
    const { view } = viewForLink('#l=20&t=20&s=american&v=2.4&b=330&sugar=table');
    assert.equal(view.hasResult, true);
    assert.ok(Math.abs(Number(view.batchText) - want.batch) <= 0.5, `batch ${view.batchText} vs ${want.batch.toFixed(2)}`);
    assert.ok(Math.abs(Number(view.perBottleText) - want.perBottle) <= 0.5, `per bottle ${view.perBottleText} vs ${want.perBottle.toFixed(3)}`);
    assert.equal(view.batchText, '117.5');
    assert.equal(view.perBottleText, '1.94');
    assert.equal(view.batchLabel, 'Table sugar for the whole batch');
    assert.equal(view.card.sugar, 'Table sugar');
  });

  test('a link with the PROJECT.md reference cases gives their figures to within 0.5 g', () => {
    for (const [hash, args] of [
      ['#l=20&t=20&s=american&v=2.4&b=330&sugar=dextrose', { litres: 20, tempC: 20, target: 2.4 }],
      ['#l=10&t=25&s=custom&v=2.6&b=330&sugar=dextrose', { litres: 10, tempC: 25, target: 2.6 }],
      ['#l=23&t=30&s=custom&v=3.5&b=330&sugar=dextrose', { litres: 23, tempC: 30, target: 3.5 }],
    ]) {
      const want = reference({ ...args, factor: 4.0 });
      const { view } = viewForLink(hash);
      assert.ok(Math.abs(Number(view.batchText) - want.batch) <= 0.5, `${hash}: batch ${view.batchText} vs ${want.batch.toFixed(2)}`);
      assert.ok(Math.abs(Number(view.perBottleText) - want.perBottle) <= 0.5, `${hash}: per bottle ${view.perBottleText}`);
    }
  });

  test('a link with a target below the residual CO2 shows only the no-sugar note', () => {
    // Residual at 20 °C is about 0.861 volumes.
    const { view } = viewForLink('#l=20&t=20&s=custom&v=0.8&b=330&sugar=dextrose');
    assert.equal(view.hasResult, true);
    assert.deepEqual(view.notes, [TEXT.en.notes.noSugarNeeded]);
    assert.equal(TEXT.en.notes.noSugarNeeded, 'No sugar needed: the beer already holds this much CO2.');
  });

  test('a link to wheat beer without a target fills in 3.5 volumes and shows the high-pressure note', () => {
    const { fields, view } = viewForLink('#l=20&t=20&s=wheat&b=330&sugar=dextrose');
    assert.equal(fields.targetVols, '3.5');
    assert.equal(view.card.targetVols, '3.5');
    assert.deepEqual(view.notes, [TEXT.en.notes.highPressure]);
    assert.equal(TEXT.en.notes.highPressure, 'Use bottles rated for high pressure.');
  });

  test('a link with a target just above 3.0 volumes shows the high-pressure note; exactly 3.0 does not', () => {
    assert.deepEqual(viewForLink('#l=20&t=20&s=custom&v=3.1').view.notes, [TEXT.en.notes.highPressure]);
    assert.deepEqual(viewForLink('#l=20&t=20&s=custom&v=3.0').view.notes, []);
  });

  test('a link with a temperature just outside 0 to 40 °C shows the temperature error and no result', () => {
    for (const t of ['-1', '41', '-0.1', '40.1']) {
      const { view } = viewForLink(`#l=20&t=${t}&s=american&v=2.4&b=330`);
      assert.equal(view.hasResult, false, `t=${t}`);
      assert.equal(view.errors.tempC, 'Temperature must be between 0 and 40 °C.', `t=${t}`);
      assert.equal(view.card, null, `t=${t}: no bottling card`);
    }
  });

  test('a link with a temperature of exactly 0 or 40 °C gives a result', () => {
    for (const t of ['0', '40']) {
      const { view } = viewForLink(`#l=20&t=${t}&s=american&v=2.4&b=330`);
      assert.equal(view.hasResult, true, `t=${t}`);
      assert.deepEqual(view.errors, {}, `t=${t}`);
    }
  });

  test('a link with 0 or negative litres, a negative target or a negative bottle size marks that field', () => {
    const cases = [
      ['#l=0&t=20', 'litres', 'Beer volume must be more than 0 litres.'],
      ['#l=-5&t=20', 'litres', 'Beer volume must be more than 0 litres.'],
      ['#l=20&t=20&s=custom&v=-1', 'targetVols', 'Target CO2 must be more than 0 volumes.'],
      ['#l=20&t=20&b=custom&ml=-330', 'customBottleMl', 'Bottle size must be more than 0 ml.'],
    ];
    for (const [hash, field, message] of cases) {
      const { view } = viewForLink(hash);
      assert.equal(view.hasResult, false, hash);
      assert.equal(view.errors[field], message, hash);
    }
  });

  test('a link with an empty beer volume asks for it instead of marking it', () => {
    const { view } = viewForLink('#l=&t=20&s=american&v=2.4&b=330');
    assert.equal(view.hasResult, false);
    assert.deepEqual(view.errors, {});
    assert.equal(view.prompt, 'Fill in the beer volume to see how much sugar to add.');
  });

  test('the Thai page shows the same figures for the same link', () => {
    const hash = '#l=23&t=30&s=custom&v=3.5&b=custom&ml=750&sugar=table';
    const en = viewForLink(hash, 'en').view;
    const th = viewForLink(hash, 'th').view;
    assert.equal(th.batchText, en.batchText);
    assert.equal(th.perBottleText, en.perBottleText);
    assert.deepEqual(th.notes, [TEXT.th.notes.highPressure]);
    assert.equal(th.card.bottle, '750 มล.');
  });
});

// ==========================================================================
// Part 2: the printed home page
// ==========================================================================

/** The rules inside every @media print block of a stylesheet: { selectors, decls }. */
function printRules(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  let from = 0;
  for (;;) {
    const at = text.indexOf('@media print', from);
    if (at < 0) break;
    const open = text.indexOf('{', at);
    let depth = 1;
    let i = open + 1;
    for (; i < text.length && depth > 0; i += 1) {
      if (text[i] === '{') depth += 1;
      else if (text[i] === '}') depth -= 1;
    }
    const body = text.slice(open + 1, i - 1);
    for (const m of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const decls = {};
      for (const d of m[2].split(';')) {
        const c = d.indexOf(':');
        if (c > 0) decls[d.slice(0, c).trim()] = d.slice(c + 1).trim();
      }
      rules.push({ selectors: m[1].split(',').map((s) => s.trim().replace(/\s+/g, ' ')), decls });
    }
    from = i;
  }
  return rules;
}

/** Colours that read as dark text on white paper. */
const DARK_ON_PAPER = new Set(['var(--navy)', '#022C54', '#022c54', 'inherit', 'currentColor', 'currentcolor']);

/**
 * The colour print rules give an element that a selector in `targets` picks
 * out on the home page (the last one in the file wins), or undefined.
 */
function printColour(css, targets) {
  let colour;
  for (const r of printRules(css)) {
    if (r.decls.color !== undefined && r.selectors.some((s) => targets.includes(s))) colour = r.decls.color;
  }
  return colour;
}

describe('T27 tester: the printed home page footer stays readable', () => {
  const CSS = read('../docs/css/site.css');

  test('the "Floc Nation is flocnationbrew on:" line (.site-footer__label) prints in a dark colour, as before T27', () => {
    // On screen the label is pale blue (#EEF4F8) on the navy footer. In print
    // the footer has no background, so the label needs its own dark colour.
    // Before T27 the print rules made it navy; T27 dropped it from that rule.
    const html = read('../docs/index.html');
    assert.match(html, /<p class="site-footer__label" id="social-label">Floc Nation is <strong>flocnationbrew<\/strong> on:<\/p>/);
    const colour = printColour(CSS, ['.site-footer__label', '.site-footer .site-footer__label', '.site-footer p', '.site-footer *']);
    assert.ok(DARK_ON_PAPER.has(colour), `in print .site-footer__label is ${colour ?? 'its screen colour, var(--pale) #EEF4F8'}: pale blue on white paper`);
  });

  test('the "Follow along" heading and the flocnationbrew handle print in a dark colour', () => {
    // Older than T27: on screen both are white (#FDFDFD) on the navy footer,
    // so without a print colour they print white on white paper. Chromium
    // greys them; other browsers may not.
    for (const file of ['../docs/index.html', '../docs/th/index.html']) {
      const html = read(file);
      assert.match(html, /<h2 class="site-footer__heading">[^<]+<\/h2>/, `${file}: the footer heading`);
      assert.match(html, /<p class="site-footer__label" id="social-label">[^<]*<strong>flocnationbrew<\/strong>/, `${file}: the handle`);
    }
    const heading = printColour(CSS, ['.site-footer__heading', '.site-footer h2', '.site-footer *']);
    const handle = printColour(CSS, ['.site-footer__label strong', '.site-footer strong', '.site-footer *']);
    assert.ok(DARK_ON_PAPER.has(heading), `.site-footer__heading prints ${heading ?? 'white'}`);
    assert.ok(DARK_ON_PAPER.has(handle), `.site-footer__label strong prints ${handle ?? 'white'}`);
  });

  test('in print every footer text on the home pages is navy, and the calculator footer keeps its label and links hidden', () => {
    for (const s of ['.site-footer__heading', '.site-footer__label', '.site-footer__label strong', '.site-footer__tagline', '.site-footer a']) {
      assert.equal(printColour(CSS, [s]), 'var(--navy)', `${s} prints navy`);
    }
    const hidden = printRules(CSS).filter((r) => r.decls.display === 'none').flatMap((r) => r.selectors);
    for (const s of ['.site-footer__tagline ~ .site-footer__label', '.site-footer__tagline ~ nav']) {
      assert.ok(hidden.includes(s), `${s} stays hidden in print`);
    }
  });
});
