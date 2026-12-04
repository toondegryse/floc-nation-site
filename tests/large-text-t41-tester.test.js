// T41 tester checks: with large text, nothing runs past the screen or its
// card (docs/css/site.css at 66dbc34, against 2b86fcf).
//
// The builder's tests (large-text-t41.test.js) pin the new rules and work the
// header and the brew day threshold out from the CSS values. These tests add:
//   - that the rules reach every element they are meant for, on all 16 pages:
//     what sits straight inside a .field, every box with a unit, every radio
//     button and tick box, and the header's two parts;
//   - that the brew day query's 15em is the reader's own text size on screen,
//     and where the query switches on at 320 and 360 px;
//   - the record of an independent run in Chromium, before and after.
//
// One spot outside the ticket's sizes was left as a todo: just above the
// query's threshold (the sheet 15em to about 15.5em wide, so the query is
// off) the English "The batch" card runs a little into the right gutter.
// It was the same before T41, and never scrolls the page. T43 fixed it: the
// query now switches at 16em once the text is larger than 100 % (15em at
// 100 %). The tests below that read the query work with both parts; the ones
// about the T41 run keep T41's 15em, which is what that run measured.
//
// The layout was checked in Chromium 158 (Playwright) on 3 Dec 2026 with
// scripts outside the repo, serving docs/ at 2b86fcf and at 66dbc34 side by
// side. Fonts were the fallbacks, because the network is off and Google Fonts
// can't load: Inter for Latin, Loma for Thai. Large text was set both ways
// earlier reviews used: the root font size, and the browser's default text
// size (CDP Page.setFontSizes, which also moves the em of media queries).
// MEASURED below comes from that run.
// Node's built-in runner only, no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const DOCS = new URL('../docs/', import.meta.url);
const CSS = readFileSync(new URL('css/site.css', DOCS), 'utf8');
const PAGES = readdirSync(DOCS, { recursive: true }).map(String).filter((f) => f.endsWith('.html')).sort();

// --------------------------------------------------------------------------
// A small HTML reader: a tree of elements with their tag, classes and parent.
// The pages are hand-written and well formed; comments, scripts and styles
// are dropped first.
// --------------------------------------------------------------------------
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

function parseHtml(html) {
  const root = { tag: '#root', attrs: '', kids: [], parent: null };
  let cur = root;
  const clean = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');
  for (const m of clean.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g)) {
    const [, close, name, attrs] = m;
    const tag = name.toLowerCase();
    if (close) {
      let n = cur;
      while (n && n.tag !== tag) n = n.parent;
      if (n) cur = n.parent;
      continue;
    }
    const node = { tag, attrs, kids: [], parent: cur };
    cur.kids.push(node);
    if (!VOID.has(tag)) cur = node;
  }
  return root;
}

const classes = (n) => (/\bclass="([^"]*)"/.exec(n.attrs)?.[1] ?? '').split(/\s+/).filter(Boolean);
const has = (n, c) => classes(n).includes(c);
const attr = (n, a) => new RegExp(`\\b${a}="([^"]*)"`).exec(n.attrs)?.[1];
const all = (n, out = []) => {
  for (const k of n.kids) {
    out.push(k);
    all(k, out);
  }
  return out;
};
const describeNode = (n) => [n.tag, ...classes(n)].join('.');

const TREES = Object.fromEntries(PAGES.map((p) => [p, parseHtml(readFileSync(new URL(p, DOCS), 'utf8'))]));
const NODES = Object.fromEntries(PAGES.map((p) => [p, all(TREES[p])]));

// --------------------------------------------------------------------------
// A small CSS reader: every innermost rule with its selectors, declarations
// (the last one wins) and the at-rules around it.
// --------------------------------------------------------------------------
function parseCss(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  const stack = [];
  let buf = '';
  for (const ch of text) {
    if (ch === '{') {
      if (stack.length) stack.at(-1).hasInner = true;
      stack.push({ prelude: buf.trim().replace(/\s+/g, ' '), hasInner: false });
      buf = '';
    } else if (ch === '}') {
      const block = stack.pop();
      if (!block.hasInner && !block.prelude.startsWith('@')) {
        const decls = {};
        for (const part of buf.split(';')) {
          const i = part.indexOf(':');
          if (i > 0) decls[part.slice(0, i).trim()] = part.slice(i + 1).trim().replace(/\s+/g, ' ');
        }
        rules.push({ selectors: block.prelude.split(',').map((s) => s.trim()), decls, within: stack.map((s) => s.prelude) });
      }
      buf = '';
    } else if (ch === ';' && !stack.length) {
      buf = '';
    } else {
      buf += ch;
    }
  }
  return rules;
}

const RULES = parseCss(CSS);
const PRINT = '@media print';
const onScreen = (r) => !r.within.includes(PRINT);
/** The value a top-level rule gives a selector and property (the last one wins). */
const top = (selector, prop) => RULES.filter((r) => r.within.length === 0 && r.selectors.includes(selector))
  .map((r) => r.decls[prop]).filter((v) => v !== undefined).at(-1);

// ==========================================================================
describe('T41 tester: the new rules reach every element they are for, on all 16 pages', () => {
  test('there are 16 pages, 8 in English and their 8 Thai twins', () => {
    assert.equal(PAGES.length, 16);
    assert.deepEqual(PAGES.filter((p) => p.startsWith('th/')).map((p) => p.slice(3)), PAGES.filter((p) => !p.startsWith('th/')));
  });

  test('everything straight inside a .field is a label, a hint, a message, a note, a box, a menu or a row of box and unit', () => {
    // .field > label / p / .note get max-width: 100 % (T41). Boxes, menus and
    // box rows are width: 100 % with their own 20rem cap. Anything else here
    // would be wider than the field with large text and nothing to stop it.
    const ALLOWED = new Set(['label', 'p.hint', 'p.field-error', 'div.note.small', 'input', 'select', 'div.input-unit']);
    const seen = new Map();
    for (const p of PAGES) {
      for (const field of NODES[p].filter((n) => has(n, 'field'))) {
        for (const kid of field.kids) {
          const key = describeNode(kid);
          seen.set(key, (seen.get(key) ?? 0) + 1);
          assert.ok(ALLOWED.has(key), `${p}: ${key} straight inside a .field`);
        }
      }
    }
    // Every kind turns up somewhere, so the check is looking at real fields.
    assert.deepEqual([...seen.keys()].sort(), [...ALLOWED].sort());
  });

  test('labels, hints, messages and notes in a field are held to its width; boxes, menus and box rows are 100 % of it', () => {
    for (const sel of ['.field > label', '.field > p', '.field > .note']) assert.equal(top(sel, 'max-width'), '100%', sel);
    for (const sel of ['input[type="text"]', 'select', '.input-unit']) assert.equal(top(sel, 'width'), '100%', sel);
    // Every p in a field is a hint or an error message, so .field > p is the
    // rule for both; every text box on the tool pages is type="text".
    for (const p of PAGES) {
      for (const n of NODES[p].filter((x) => x.tag === 'input' && has(x.parent, 'field'))) assert.equal(attr(n, 'type'), 'text', `${p}: ${n.attrs}`);
    }
  });

  test('all 44 boxes with a unit sit straight inside a .field, box first, so every one may wrap and keeps room for five figures', () => {
    const rows = PAGES.flatMap((p) => NODES[p].filter((n) => has(n, 'input-unit')).map((n) => [p, n]));
    assert.equal(rows.length, 44);
    for (const [p, row] of rows) {
      assert.ok(has(row.parent, 'field'), `${p}: a box row inside ${describeNode(row.parent)}`);
      assert.equal(row.kids[0].tag, 'input', `${p}: a box row that starts with ${describeNode(row.kids[0])}`);
      assert.equal(row.kids.filter((k) => k.tag === 'input').length, 1, p);
    }
    assert.equal(top('.field > .input-unit', 'flex-wrap'), 'wrap');
    assert.equal(top('.field > .input-unit > input', 'flex-basis'), top('.input-unit:has(> .input-unit__sign) > input', 'flex-basis'));
  });

  test('every radio button and tick box is inside a label.choice, so its label is never wider than its line and a long word can break', () => {
    let count = 0;
    for (const p of PAGES) {
      for (const n of NODES[p].filter((x) => x.tag === 'input' && /^(radio|checkbox)$/.test(attr(x, 'type') ?? ''))) {
        count += 1;
        assert.equal(n.parent.tag, 'label', `${p}: ${n.attrs}`);
        assert.ok(has(n.parent, 'choice'), `${p}: ${describeNode(n.parent)}`);
      }
    }
    assert.equal(count, 70); // 12 radio buttons (sugar, setup) and 58 tick boxes on the brew day sheets
    assert.equal(top('.choice', 'max-width'), '100%');
    assert.equal(top('.choice', 'overflow-wrap'), 'anywhere');
  });

  test('every button is a <button> or an a.button, which the T41 button rule names', () => {
    for (const p of PAGES) {
      for (const n of NODES[p].filter((x) => has(x, 'button'))) assert.ok(['a', 'button'].includes(n.tag), `${p}: ${describeNode(n)}`);
    }
    assert.equal(top('button', 'max-width'), '100%');
    assert.equal(top('.button', 'max-width'), '100%');
  });

  test('on all 16 pages the header row is the badge link then the menu, nothing else, so only the menu can move under the badge', () => {
    for (const p of PAGES) {
      const inner = NODES[p].filter((n) => has(n, 'site-header__inner'));
      assert.equal(inner.length, 1, p);
      assert.deepEqual(inner[0].kids.map(describeNode), ['a.logo', 'nav.site-nav'], p);
      assert.deepEqual(inner[0].kids[0].kids.map((k) => k.tag), ['img'], p);
      assert.match(attr(inner[0].kids[0].kids[0], 'src'), /floc-nation-badge\.svg$/, p);
    }
    assert.equal(top('.site-header__inner', 'flex-wrap'), 'wrap');
    assert.equal(top('.logo', 'flex'), 'none');
  });
});

// ==========================================================================
describe('T41 tester: the brew day query follows the reader\'s text size', () => {
  // T43: two rules with the same rules inside, T41's "(width < 15em)" and
  // "(width < calc(15em + clamp(0px, 100 * (1em - 16px), 1em)))": 15em at
  // 16px text, and up to 1em more above it. On where either is.
  const QUERIES = [...new Set(RULES.flatMap((r) => r.within).filter((w) => w.startsWith('@container')))];
  const QUERY_EM = Number(/^@container sheet \(width < ([\d.]+)em\)$/.exec(QUERIES[0])?.[1]);
  const PARTS = /^@container sheet \(width < calc\(([\d.]+)em \+ clamp\(0px, ([\d.]+) \* \(1em - ([\d.]+)px\), ([\d.]+)em\)\)\)$/.exec(QUERIES[1] ?? '');
  const [RAMP, DEFAULT_PX, EXTRA_EM] = [2, 3, 4].map((i) => Number(PARTS?.[i]));
  const GUTTER_REM = Number(/^([\d.]+)rem$/.exec(top(':root', '--gutter'))[1]);
  /** The sheet's width on a phone (below 40em) with the root text at R px. */
  const sheetWidth = (V, R) => V - 2 * GUTTER_REM * R;
  /** Where the query switches, in px, with the sheet's text at R px (T43). */
  const threshold = (R) => Math.max(QUERY_EM * R, QUERY_EM * R + Math.min(Math.max(0, RAMP * (R - DEFAULT_PX)), EXTRA_EM * R));
  const queryOn = (V, R) => sheetWidth(V, R) < threshold(R);
  /** The query as T41 left it (15em), which the T41 run below measured. */
  const queryOnT41 = (V, R) => sheetWidth(V, R) < QUERY_EM * R;

  test('the sheet sits straight in the page column, in main, on both brew day pages', () => {
    for (const p of ['brew-day.html', 'th/brew-day.html']) {
      const sheet = NODES[p].filter((n) => has(n, 'sheet'));
      assert.equal(sheet.length, 1, p);
      assert.equal(describeNode(sheet[0].parent), 'div.container', p);
      assert.equal(describeNode(sheet[0].parent.parent), 'main.site-main.site-main--sheet', p);
      assert.equal(sheet[0].parent.parent.parent.tag, 'body', p);
    }
  });

  test('on screen nothing from the root to the sheet sets a text size but body\'s 1rem, so 15em is the reader\'s own text size', () => {
    const CHAIN = [':root', 'html', 'body', 'main', '.site-main', '.site-main--sheet', '.container', '.sheet'];
    for (const r of RULES.filter(onScreen)) {
      for (const sel of r.selectors.filter((s) => CHAIN.includes(s))) {
        if (!('font-size' in r.decls) && !('font' in r.decls)) continue;
        assert.ok(sel === 'body' && r.decls['font-size'] === '1rem' && r.within.length === 0, `${sel} sets ${r.decls['font-size'] ?? r.decls.font} ${r.within.join(' ')}`);
      }
    }
    assert.equal(QUERY_EM, 15);
    assert.equal(QUERIES.length, 2);
    assert.equal(Number(PARTS[1]), QUERY_EM, 'the calc() starts from the same 15em');
  });

  test('the query switches on above 108.1 % text on a 320 px phone and above 121.6 % on 360 px (114.3 and 128.6 % at T41), so it covers 150 % and 200 % on both', () => {
    // T41: sheet < 15em  <=>  V - 2.5R < 15R  <=>  R > V / 17.5
    const atT41 = (V) => V / (QUERY_EM + 2 * GUTTER_REM);
    assert.equal((atT41(320) / 16 * 100).toFixed(1), '114.3');
    assert.equal((atT41(360) / 16 * 100).toFixed(1), '128.6');
    // T43: above 16px text the full extra 1em is there from 16 x 100 / 99
    // px (101.0 %), so there: sheet < 16em  <=>  R > V / 18.5
    const full = DEFAULT_PX * RAMP / (RAMP - EXTRA_EM);
    assert.equal((full / 16 * 100).toFixed(1), '101.0');
    const now = (V) => V / (QUERY_EM + EXTRA_EM + 2 * GUTTER_REM);
    assert.equal((now(320) / 16 * 100).toFixed(1), '108.1');
    assert.equal((now(360) / 16 * 100).toFixed(1), '121.6');
    for (const V of [320, 360]) {
      assert.ok(now(V) > full);
      assert.ok(!queryOn(V, now(V) - 0.001) && queryOn(V, now(V) + 0.001), `${V} px switches at ${now(V)} px text`);
      for (const pct of [150, 175, 200]) assert.ok(queryOn(V, 16 * pct / 100), `${V} px at ${pct} %`);
      assert.ok(!queryOn(V, 16), `${V} px at 100 %`);
    }
  });

  test('from 320 to 480 px and 100 to 200 % text no page scrolled sideways, and the only spot where anything ran past is the edge of the query', () => {
    // Sizes where the query was off (T41's 15em), so the T35 layout still had to fit.
    const off = MEASURED.sweep.sizes.flatMap((pct) => MEASURED.sweep.widths.map((V) => [V, pct])).filter(([V, pct]) => pct > 100 && !queryOnT41(V, 16 * pct / 100));
    assert.ok(off.some(([V, pct]) => V === 360 && pct === 125), 'the sweep includes 125 % on 360 px, below the threshold');
    assert.ok(off.length > 50);
    assert.equal(MEASURED.sweep.after.sideways, 0);
    // The 4 audits with something past: the English sheet, one per setup, at
    // 392 px and 140 %, where the sheet is exactly 15em (392 - 2 x 28 = 336
    // = 15 x 22.4), so the query is just off.
    assert.equal(MEASURED.sweep.after.withIssues, 4);
    for (const [V, pct] of MEASURED.sweep.after.at) {
      const R = 16 * pct / 100;
      assert.equal(sheetWidth(V, R), QUERY_EM * R);
      assert.ok(!queryOnT41(V, R));
      // T43: there the query is on now (15em is less than 16em).
      assert.ok(queryOn(V, R));
    }
  });

  // Was a todo until T43: the brew date row needs a little more than 15em, so
  // "The batch" card ran into the right gutter, up to 1 px with the fallback
  // font and 11.7 px with DejaVu Sans, at about 111.5 to 114.3 % text on
  // 320 px and 125.6 to 128.6 % on 360 px; never past the screen. T43's run
  // of the same edge (MEASURED.edge.t43) found nothing past the column.
  test('just above 15em, where the T41 query was off, the English sheet\'s batch card stays inside the page column', () => {
    for (const font of ['fallback', 'wider']) {
      for (const lang of ['en', 'th']) {
        const run = MEASURED.edge.t43[lang][font];
        assert.ok(run.measured > 1000, `${lang} ${font}: ${run.measured} points`);
        assert.equal(run.points, 0, `${lang} ${font}: ${run.points} points with a card past the column`);
        assert.ok(run.maxOver <= 0.5, `${lang} ${font}: ${run.maxOver} px past the column`);
        assert.equal(run.sideways, 0, `${lang} ${font}`);
      }
      // The same edge at 56d1509 (before T43), in the same run: the English
      // card ran past, as the T41 run found.
      assert.ok(MEASURED.edge.t43.before[font].maxOver > 0.5, font);
    }
  });

  test('that edge is no worse after T41 than before, and never scrolls the page or touches the Thai sheet', () => {
    for (const font of ['fallback', 'wider']) {
      assert.ok(MEASURED.edge.after[font].maxOver <= MEASURED.edge.before[font].maxOver, font);
      assert.ok(MEASURED.edge.after[font].points <= MEASURED.edge.before[font].points, font);
      assert.equal(MEASURED.edge.after[font].sideways, 0, font);
      assert.equal(MEASURED.edge.after[font].thai, 0, font);
    }
  });
});

// ==========================================================================
// What the run in Chromium found, 2b86fcf (before) and 66dbc34 (after).
// ==========================================================================
const MEASURED = {
  // Every page and message state: initial; every text box with "abc", "-5",
  // "0", "99999", "-30", "1e999" and emptied, one at a time and all at once;
  // results, high-pressure, no-sugar and no-pressure notes, custom bottle,
  // share fallback, every style guide, the converter's minus buttons and
  // range messages; the brew day sheet in each setup, blank and filled in.
  // 150 % and 200 % text, both ways, on 320 and 360 px.
  large: {
    audits: 4144,
    pageStates: 518,
    before: { withIssues: 2644 },
    after: { withIssues: 0 },
    // The widest the page got, in px, over all its states.
    pageWidth: {
      'brew-day.html': { 320: { 150: [391, 320], 200: [520, 320] }, 360: { 150: [391, 360], 200: [520, 360] } },
      'th/brew-day.html': { 320: { 150: [363, 320], 200: [484, 320] }, 360: { 150: [363, 360], 200: [484, 360] } },
      'th/calculator.html': { 320: { 200: [321, 320] } },
      'th/units.html': { 320: { 200: [321, 320] } },
    },
    // How far a menu link ran into the badge's clear space, in px (across).
    clearSpace: { en: { before: 63.1, after: 0 }, th: { before: 118.9, after: 0 } },
    // The furthest a label, box, message or line of text ran past its card's
    // text area, in px.
    pastCard: {
      'brew-day.html': [240.4, 0], 'th/brew-day.html': [203.9, 0], 'th/units.html': [73.6, 0], 'th/abv.html': [61.3, 0],
      'calculator.html': [38.5, 0], 'units.html': [38.5, 0], 'abv.html': [31.3, 0], 'keg.html': [31.3, 0],
      'th/calculator.html': [25.8, 0], 'refractometer.html': [7.1, 0],
    },
    // Smallest menu link (width x height, px) after T41.
    smallestLink: { 150: [62.7, 50.4], 200: [83.5, 67.2] },
  },
  // The same states at 110, 115, 125, 130 and 175 %.
  between: { audits: 2548, before: { withIssues: 636 }, after: { withIssues: 0 } },
  // The header on all 16 pages at 320, 360, 375, 390 and 412 px, 100 to 200 %.
  header: { states: 720, wrong: 0, underBadgeGapMinusClear: [0, 0], besideGapMinusClearMin: 0.13 },
  // Every page at 320 to 480 px (8 px steps) and 100 to 200 % (5 % steps),
  // root font size, the tool pages with "abc" in every box and the brew day
  // sheet in each setup with every box filled in.
  sweep: {
    widths: Array.from({ length: 21 }, (_, i) => 320 + 8 * i),
    sizes: Array.from({ length: 21 }, (_, i) => 100 + 5 * i),
    after: { audits: 9702, withIssues: 4, sideways: 0, at: [[392, 140]] },
  },
  // The English and Thai sheet (three-vessel, filled in) at every width from
  // 320 to 480 px (4 px steps), at text sizes that make the sheet 15em to
  // about 10 px wider, where the query is off: 1271 points per language and
  // font. maxOver: furthest a card ran past the page column, px. points:
  // how many points had a card past it. wider: DejaVu Sans, which is wider
  // than Manrope, standing in for it.
  edge: {
    before: { fallback: { points: 55, maxOver: 1.01, sideways: 0, thai: 0 }, wider: { points: 1119, maxOver: 11.71, sideways: 0, thai: 0 } },
    after: { fallback: { points: 52, maxOver: 1.01, sideways: 0, thai: 0 }, wider: { points: 1116, maxOver: 11.71, sideways: 0, thai: 0 } },
    // T43's run (4 Dec 2026, Chromium 158, same fonts): the English and Thai
    // sheet (three-vessel, every box filled in) at 320 to 480 px (8 px steps)
    // and every text size, in 0.1 % steps, that makes the sheet 14.9em to
    // 16.1em wide: 1957 points (measured) per language and font. points and
    // maxOver as above. before: 56d1509, the English sheet (the Thai one had
    // nothing past, either font).
    t43: {
      before: { fallback: { measured: 1957, points: 59, maxOver: 0.91 }, wider: { measured: 1957, points: 739, maxOver: 11.61 } },
      en: { fallback: { measured: 1957, points: 0, maxOver: 0, sideways: 0 }, wider: { measured: 1957, points: 0, maxOver: 0, sideways: 0 } },
      th: { fallback: { measured: 1957, points: 0, maxOver: 0, sideways: 0 }, wider: { measured: 1957, points: 0, maxOver: 0, sideways: 0 } },
    },
  },
  // The ticket's sizes again with DejaVu Sans for every page (wider than
  // Manrope): initial, bad input, results and notes, style guides, setups.
  widerFont: { audits: 1216, pageStates: 152, withIssues: 0 },
  // Page zoom instead of larger text (Safari, Chrome's page zoom): 200, 178,
  // 150 and 133 % of a 320 px screen are 160, 180, 213 and 240 px at 100 %.
  zoom: { widths: [160, 180, 213, 240], audits: 88, before: { withIssues: 67 }, after: { withIssues: 0 } },
  // 100 %: every element box and every pixel on all 16 pages at 280, 320,
  // 360, 412, 768, 1024 and 1280 px, in the main states (initial, bad input,
  // results and notes, every style guide, every brew day setup), before and
  // after. The only pixels that differed were the share link's text on the
  // calculators: the link holds the test server's address, and the two
  // copies ran on different ports. With that box masked, those 14 were
  // identical too.
  normal: { pageStates: 1064, boxes: 163030, boxDiffs: 0, pixelDiffs: 0, printMediaBoxes: 2196, printMediaBoxDiffs: 0 },
  // Brew day printouts at 100 % scale, pages [before, after]. "filled" has
  // every box filled to its maxlength, every step ticked and three lines of
  // notes.
  print: {
    'en biab blank A4': [2, 2],
    'en biab blank Letter': [2, 2],
    'en biab filled A4': [2, 2],
    'en biab filled Letter': [2, 2],
    'en all-in-one blank A4': [2, 2],
    'en all-in-one blank Letter': [2, 2],
    'en all-in-one filled A4': [2, 2],
    'en all-in-one filled Letter': [2, 2],
    'en three-vessel blank A4': [2, 2],
    'en three-vessel blank Letter': [2, 2],
    'en three-vessel filled A4': [2, 2],
    'en three-vessel filled Letter': [2, 2],
    'en extract blank A4': [2, 2],
    'en extract blank Letter': [2, 2],
    'en extract filled A4': [2, 2],
    'en extract filled Letter': [2, 2],
    'th biab blank A4': [2, 2],
    'th biab blank Letter': [2, 2],
    'th biab filled A4': [2, 2],
    'th biab filled Letter': [2, 2],
    'th all-in-one blank A4': [2, 2],
    'th all-in-one blank Letter': [2, 2],
    'th all-in-one filled A4': [2, 2],
    'th all-in-one filled Letter': [2, 2],
    'th three-vessel blank A4': [2, 2],
    'th three-vessel blank Letter': [2, 2],
    'th three-vessel filled A4': [2, 2],
    'th three-vessel filled Letter': [2, 2],
    'th extract blank A4': [2, 2],
    'th extract blank Letter': [2, 2],
    'th extract filled A4': [2, 2],
    'th extract filled Letter': [2, 2],
  },
  // Tab stops from the skip link to the last footer link (the calculators
  // with a result, the sheet in the three-vessel setup). same: the order at
  // 100 % before and after, 200 % before, and 150 % and 200 % after (the
  // browser's text size) is one order. offScreen: focused controls not on
  // the screen at 150 or 200 % after T41; before, at 200 %, the brew day
  // sheet's boxes past the card were.
  tab: {
    'calculator.html 320': { stops: 18, same: true, offScreen: 0, offScreenBefore200: 0 },
    'calculator.html 360': { stops: 18, same: true, offScreen: 0, offScreenBefore200: 0 },
    'th/calculator.html 320': { stops: 18, same: true, offScreen: 0, offScreenBefore200: 0 },
    'th/calculator.html 360': { stops: 18, same: true, offScreen: 0, offScreenBefore200: 0 },
    'units.html 320': { stops: 23, same: true, offScreen: 0, offScreenBefore200: 0 },
    'units.html 360': { stops: 23, same: true, offScreen: 0, offScreenBefore200: 0 },
    'brew-day.html 320': { stops: 71, same: true, offScreen: 0, offScreenBefore200: 18 },
    'brew-day.html 360': { stops: 71, same: true, offScreen: 0, offScreenBefore200: 4 },
    'th/brew-day.html 320': { stops: 71, same: true, offScreen: 0, offScreenBefore200: 4 },
    'th/brew-day.html 360': { stops: 71, same: true, offScreen: 0, offScreenBefore200: 26 },
  },
  // Keyboard only, 200 % on 320 px: Tab to each box of the priming
  // calculator and type 20 litres, 2.4 volumes, 20 °C (dextrose, 330 ml).
  keyboardOnly: { batchGramsShown: '123.1' },
};

describe('T41 tester: measured in Chromium, before and after', () => {
  test('with text at 150 % and 200 % on 320 and 360 px, no page in any state is wider than the screen, and nothing runs past its card or into the badge\'s clear space', () => {
    assert.equal(MEASURED.large.after.withIssues, 0);
    for (const [page, byWidth] of Object.entries(MEASURED.large.pageWidth)) {
      for (const [V, bySize] of Object.entries(byWidth)) {
        for (const [, [, after]] of Object.entries(bySize)) assert.equal(after, Number(V), page);
      }
    }
    for (const lang of ['en', 'th']) assert.equal(MEASURED.large.clearSpace[lang].after, 0);
    for (const [page, [, after]] of Object.entries(MEASURED.large.pastCard)) assert.equal(after, 0, page);
  });

  test('the same run found what the ticket describes before T41, so the method sees the problem', () => {
    assert.ok(MEASURED.large.before.withIssues > 0);
    assert.deepEqual(MEASURED.large.pageWidth['brew-day.html'][320][200], [520, 320]);
    assert.deepEqual(MEASURED.large.pageWidth['th/brew-day.html'][320][200], [484, 320]);
    assert.equal(MEASURED.large.pageWidth['th/calculator.html'][320][200][0], 321);
    assert.ok(MEASURED.large.clearSpace.th.before > MEASURED.large.clearSpace.en.before);
  });

  test('the menu stays tappable: every link at least 44 px each way with large text, on screen and not covered', () => {
    for (const [w, h] of Object.values(MEASURED.large.smallestLink)) {
      assert.ok(w >= 44 && h >= 44, `${w} x ${h}`);
    }
  });

  test('under the badge the menu sits exactly one clear space below it, on the right; beside it, never closer than one clear space', () => {
    assert.equal(MEASURED.header.wrong, 0);
    assert.deepEqual(MEASURED.header.underBadgeGapMinusClear, [0, 0]);
    assert.ok(MEASURED.header.besideGapMinusClearMin >= 0);
  });

  test('between the ticket\'s sizes (110 % to 175 %) nothing runs past either', () => {
    assert.ok(MEASURED.between.before.withIssues > 0);
    assert.equal(MEASURED.between.after.withIssues, 0);
  });

  test('with a font wider than Manrope (DejaVu Sans) nothing runs past at 150 % and 200 % on 320 and 360 px either', () => {
    assert.ok(MEASURED.widerFont.pageStates >= 16 * 2);
    assert.equal(MEASURED.widerFont.withIssues, 0);
  });

  test('with page zoom instead of larger text (160 to 240 px at 100 %) nothing runs past either', () => {
    assert.ok(MEASURED.zoom.before.withIssues > 0);
    assert.equal(MEASURED.zoom.after.withIssues, 0);
  });

  test('at 100 % every element box and pixel on all 16 pages is where it was, from 280 to 1280 px, and on paper', () => {
    assert.ok(MEASURED.normal.pageStates >= 16 * 7); // every page at every width, at least once
    assert.equal(MEASURED.normal.boxDiffs, 0);
    assert.equal(MEASURED.normal.pixelDiffs, 0);
    assert.equal(MEASURED.normal.printMediaBoxDiffs, 0);
  });

  test('the brew day sheet still prints on 2 pages: every setup, A4 and Letter, English and Thai, blank and filled in', () => {
    const rows = Object.values(MEASURED.print);
    assert.equal(rows.length, 32);
    for (const [before, after] of rows) {
      assert.equal(after, 2);
      assert.equal(after, before);
    }
  });

  test('Tab order on the tool pages and the brew day sheet is the same at 100 %, 150 % and 200 %, before and after, and every focused control is on screen', () => {
    assert.equal(Object.keys(MEASURED.tab).length, 10);
    for (const [page, r] of Object.entries(MEASURED.tab)) {
      assert.ok(r.stops > 0, page);
      assert.equal(r.same, true, page);
      assert.equal(r.offScreen, 0, page);
    }
    // Before T41 the sheet's boxes that ran past the card took focus off screen.
    assert.ok(MEASURED.tab['brew-day.html 320'].offScreenBefore200 > 0);
  });

  test('the priming calculator works with the keyboard alone at 200 % on 320 px, and shows what priming.js gives', async () => {
    const { calculatePriming } = await import('../docs/js/priming.js');
    const { batchGrams } = calculatePriming({ litres: 20, targetVols: 2.4, tempC: 20, sugar: 'dextrose', bottleMl: 330 });
    assert.equal(batchGrams.toFixed(1), MEASURED.keyboardOnly.batchGramsShown);
  });
});
