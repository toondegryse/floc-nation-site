// Tests for the fixes library copy in FIXES.md (T24), English draft.
// They check the file's structure, so a later ticket can put the copy on the
// pages word for word, and the voice rules in CLAUDE.md. Node's built-in
// runner only, no packages.
//
// FIXES.md conventions these rely on (explained at the top of the file):
// pages "## 1." to "## N." before "## Questions for you"; section 1 is the
// library index, the rest are fixes; '*Page heading:* **X**',
// '*Summary:* **X**', '*Section heading:* **X**' and
// '*Link text: "X" (page).*' (an optional note may follow the page) are page
// text; lines that start with "- " are list items; other italic lines are
// notes; other lines are paragraphs; bold marks are not page text.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { batchSugarGrams, gramsPerBottle, HIGH_PRESSURE_VOLS } from '../docs/js/priming.js';
import { NOTES } from '../docs/js/calculator.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const FIXES_MD = read('../FIXES.md');
const STYLES_TEST = read('./styles.test.js');
const CALCULATOR_HTML = read('../docs/calculator.html');

// ==========================================================================
// Parsing
// ==========================================================================

const SECTION_HEADINGS = ['Why it happens', 'How to fix it', 'Next time'];
const LINK_PAGES = { 'calculator.html': /priming calculator/i, 'abv.html': /ABV calculator/ };
const LABELLED = /^\*([A-Z][^:*]*):\*/; // '*Label:* ...'
const LINK_LINE = /^\*Link text: "([^"]+)" \(([^)\s]+)\)\.(?: [^*]+)?\*$/;

/** The text before the first "## " heading: the notes on how the file is laid out. */
const HEADER = FIXES_MD.slice(0, FIXES_MD.indexOf('\n## '));

/** One line of a page: { kind, text, href?, raw } */
function pieceOf(line) {
  let m;
  if ((m = line.match(/^\*Page heading:\* \*\*([^*]+)\*\*$/))) return { kind: 'heading', text: m[1] };
  if ((m = line.match(/^\*Summary:\* \*\*([^*]+)\*\*$/))) return { kind: 'summary', text: m[1] };
  if ((m = line.match(/^\*Section heading:\* \*\*([^*]+)\*\*$/))) return { kind: 'section', text: m[1] };
  if ((m = line.match(LINK_LINE))) return { kind: 'link', text: m[1], href: m[2] };
  if (LABELLED.test(line) || line.startsWith('*Link text:')) return { kind: 'bad-label', text: line };
  if (/^\*[^*]/.test(line)) return { kind: 'note', text: line };
  if (line.startsWith('- ')) return { kind: 'item', text: line.slice(2).replace(/\*\*/g, '') };
  return { kind: 'paragraph', text: line.replace(/\*\*/g, '') };
}

/** Pages "## N. Title" before "## Questions for you", each with its pieces in order. */
function pages() {
  const end = FIXES_MD.indexOf('\n## Questions for you');
  assert.ok(end > 0, 'FIXES.md has a "## Questions for you" heading');
  const out = [];
  for (const raw of FIXES_MD.slice(0, end).split('\n')) {
    const line = raw.trim();
    const m = line.match(/^## (\d+)\. (.+)$/);
    if (m) out.push({ num: Number(m[1]), title: m[2], pieces: [] });
    else if (line && out.length) out.at(-1).pieces.push({ ...pieceOf(line), raw: line });
  }
  return out;
}

const PAGES = pages();
const INDEX = PAGES[0];
const FIXES = PAGES.slice(1);

/** The pieces a reader sees on a page: no notes. */
const shown = (page) => page.pieces.filter((p) => p.kind !== 'note');
/** Running text: paragraphs and list items. */
const runningText = (page) => page.pieces.filter((p) => p.kind === 'paragraph' || p.kind === 'item');
/** Every piece of page text in the file, with the page it is on. */
const ALL_TEXT = PAGES.flatMap((page) => shown(page).map((p) => ({ page: page.title, text: p.text })));

const wordCount = (text) => (text.match(/\S+/g) ?? []).length;
/** Words in a text, lower case, split the same way as tests/styles.test.js. */
const words = (text) => text.toLowerCase().match(/[a-z][a-z-]*/g) ?? [];

/** A word list from tests/styles.test.js, so both files ban the same words. */
function stylesTestList(name) {
  const m = STYLES_TEST.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`));
  assert.ok(m, `tests/styles.test.js still has ${name}`);
  const list = [...m[1].matchAll(/'([^']+)'/g)].map((w) => w[1]);
  assert.ok(list.length >= 10, `${name} has ${list.length} words`);
  return list;
}

// ==========================================================================
// Structure
// ==========================================================================

describe('fixes library copy: structure in FIXES.md (T24)', () => {
  test('the pages are numbered 1 to N in order, with the library index first', () => {
    assert.deepEqual(PAGES.map((p) => p.num), PAGES.map((_, i) => i + 1));
    assert.equal(INDEX?.title, 'Library index');
  });

  test('there are 4 to 6 fixes after the index', () => {
    assert.ok(FIXES.length >= 4 && FIXES.length <= 6, `${FIXES.length} fixes`);
  });

  test('the notes at the top explain every label the pages use, and list items', () => {
    for (const label of ['*Page heading:* **', '*Summary:* **', '*Section heading:* **', '*Link text: "']) {
      assert.ok(HEADER.includes(label), `the top of FIXES.md explains ${label}`);
    }
    assert.ok(HEADER.includes('`- `'), 'the top of FIXES.md explains list items');
  });

  test('every labelled line is one of the explained labels, written in full', () => {
    const bad = PAGES.flatMap((p) => p.pieces.filter((x) => x.kind === 'bad-label').map((x) => `${p.title}: ${x.text}`));
    assert.deepEqual(bad, []);
  });

  test('the index has a page heading and an intro paragraph, and no summary, sections or links', () => {
    const kinds = shown(INDEX).map((p) => p.kind);
    assert.deepEqual(kinds, ['heading', 'paragraph']);
  });

  test('each fix starts with its page heading, the same as its "## N." title', () => {
    for (const fix of FIXES) {
      const first = shown(fix)[0];
      assert.equal(first?.kind, 'heading', fix.title);
      assert.equal(first.text, fix.title);
    }
  });

  test('each fix has exactly one page heading and one summary, in that order', () => {
    for (const fix of FIXES) {
      const kinds = shown(fix).map((p) => p.kind);
      assert.equal(kinds.filter((k) => k === 'heading').length, 1, `${fix.title}: one page heading`);
      assert.equal(kinds.filter((k) => k === 'summary').length, 1, `${fix.title}: one summary`);
      assert.equal(kinds[1], 'summary', `${fix.title}: the summary comes right after the page heading`);
    }
  });

  test('each summary is one sentence ending in a full stop', () => {
    for (const fix of FIXES) {
      const summary = fix.pieces.find((p) => p.kind === 'summary')?.text ?? '';
      assert.match(summary, /^[A-Z][^.?!]*\.$/, `${fix.title}: "${summary}"`);
    }
  });

  test('each fix describes the problem in a paragraph before its first section heading', () => {
    for (const fix of FIXES) {
      const kinds = shown(fix).map((p) => p.kind);
      const firstSection = kinds.indexOf('section');
      assert.ok(firstSection > 2 && kinds.slice(2, firstSection).includes('paragraph'), `${fix.title}: ${kinds.join(', ')}`);
    }
  });

  test('each fix has the three section headings, once each, in order: Why it happens, How to fix it, Next time', () => {
    for (const fix of FIXES) {
      const sections = fix.pieces.filter((p) => p.kind === 'section').map((p) => p.text);
      assert.deepEqual(sections, SECTION_HEADINGS, fix.title);
    }
  });

  test('each section heading is followed by page text before the next heading', () => {
    for (const fix of FIXES) {
      const kinds = shown(fix).map((p) => p.kind);
      kinds.forEach((k, i) => {
        if (k === 'section') {
          assert.ok(['paragraph', 'item'].includes(kinds[i + 1]), `${fix.title}: text after section ${i}`);
        }
      });
    }
  });
});

// ==========================================================================
// Links
// ==========================================================================

describe('fixes library copy: calculator links in FIXES.md (T24)', () => {
  const links = FIXES.flatMap((fix) => fix.pieces.filter((p) => p.kind === 'link').map((p) => ({ fix, ...p })));

  test('each fix links to the priming calculator or the ABV calculator at least once', () => {
    for (const fix of FIXES) {
      assert.ok(fix.pieces.some((p) => p.kind === 'link'), `${fix.title} has a calculator link`);
    }
  });

  test('every link points to calculator.html or abv.html', () => {
    assert.ok(links.length > 0, 'found the links');
    for (const l of links) assert.ok(l.href in LINK_PAGES, `${l.fix.title}: ${l.href}`);
  });

  test('each page is always linked with the same link text', () => {
    const textFor = {};
    for (const l of links) {
      textFor[l.href] ??= l.text;
      assert.equal(l.text, textFor[l.href], `${l.fix.title}: link to ${l.href}`);
    }
  });

  test('each link comes right after a line that names the calculator it opens', () => {
    const bad = [];
    for (const fix of FIXES) {
      const seen = shown(fix);
      seen.forEach((p, i) => {
        if (p.kind !== 'link') return;
        const before = seen[i - 1];
        const ok = before && ['paragraph', 'item'].includes(before.kind) && LINK_PAGES[p.href]?.test(before.text);
        if (!ok) bad.push(`${fix.title}: the line before "${p.text}" (${p.href}) is "${before?.text}"`);
      });
    }
    assert.deepEqual(bad, []);
  });
});

// ==========================================================================
// Length and voice
// ==========================================================================

describe('fixes library copy: length and voice in FIXES.md (T24)', () => {
  test('each fix has 120 to 230 words of running text (paragraphs and list items), short enough for a phone', () => {
    for (const fix of FIXES) {
      const n = wordCount(runningText(fix).map((p) => p.text).join(' '));
      assert.ok(n >= 120 && n <= 230, `${fix.title}: ${n} words`);
    }
  });

  test('no sentence in the page text is longer than 25 words', () => {
    for (const { page, text } of ALL_TEXT) {
      for (const sentence of text.split(/(?<=[.?:])\s+/)) {
        assert.ok(wordCount(sentence) <= 25, `${page}: ${wordCount(sentence)} words: "${sentence}"`);
      }
    }
  });

  test('no page text has an exclamation mark', () => {
    for (const { page, text } of ALL_TEXT) assert.doesNotMatch(text, /!/, `${page}: ${text}`);
  });

  test('no page text has the hype words banned in tests/styles.test.js', () => {
    const banned = stylesTestList('HYPE_WORDS');
    for (const { page, text } of ALL_TEXT) {
      assert.deepEqual(words(text).filter((w) => banned.includes(w)), [], `${page}: ${text}`);
    }
  });

  test('no page text has the sales, price or legal words banned in tests/styles.test.js, or a currency sign', () => {
    const banned = [...stylesTestList('SALES_WORDS'), ...stylesTestList('LEGAL_WORDS')];
    for (const { page, text } of ALL_TEXT) {
      assert.deepEqual(words(text).filter((w) => banned.includes(w)), [], `${page}: ${text}`);
      assert.doesNotMatch(text, /[$€£¥฿]/u, `${page}: ${text}`);
    }
  });

  test('no page text makes health claims', () => {
    const health = [
      'health', 'healthy', 'healthier', 'hangover', 'hangovers', 'cure', 'cures', 'medicine', 'medicinal',
      'medical', 'calorie', 'calories', 'gluten', 'gluten-free', 'diet', 'nutrition', 'nutritious',
      'vitamin', 'vitamins', 'probiotic', 'probiotics', 'detox', 'immune', 'immunity',
    ];
    for (const { page, text } of ALL_TEXT) {
      assert.deepEqual(words(text).filter((w) => health.includes(w)), [], `${page}: ${text}`);
    }
  });

  test('no page text has an email address, phone number, web address or @handle', () => {
    for (const { page, text } of ALL_TEXT) {
      assert.doesNotMatch(text, /@|https?:|www\.|\+?\d[\d -]{7,}\d/, `${page}: ${text}`);
    }
  });

  test('Floc Nation is never spelled with a K', () => {
    assert.doesNotMatch(FIXES_MD, /flock/i);
  });
});

// ==========================================================================
// Facts the calculator can check
// ==========================================================================

describe('fixes library copy: facts that match the calculator (T24)', () => {
  const textOf = (title) => runningText(FIXES.find((f) => f.title === title) ?? { pieces: [] }).map((p) => p.text).join('\n');

  test('"about 2 g of dextrose per 330 ml bottle" is within 0.5 g of priming.js for 20 L, 20 °C, 2.4 vols', () => {
    const m = textOf('Measuring priming sugar by hand').match(/about (\d+(?:\.\d+)?) g of dextrose per 330 ml bottle/);
    assert.ok(m, 'the measuring fix gives grams per 330 ml bottle');
    const batch = batchSugarGrams({ litres: 20, tempC: 20, targetVols: 2.4, sugar: 'dextrose' });
    const perBottle = gramsPerBottle(batch, 0.33, 20);
    assert.ok(Math.abs(Number(m[1]) - perBottle) <= 0.5, `copy ${m[1]} g, priming.js ${perBottle.toFixed(2)} g`);
  });

  test('"a 20-litre batch fills about 60" 330 ml bottles is within one bottle of 20 ÷ 0.33', () => {
    const m = textOf('Measuring priming sugar by hand').match(/A (\d+)-litre batch fills about (\d+)/);
    assert.ok(m, 'the measuring fix gives a bottle count');
    const bottles = Number(m[1]) / 0.33;
    assert.ok(Math.abs(Number(m[2]) - bottles) < 1, `copy ${m[2]}, ${m[1]} ÷ 0.33 = ${bottles.toFixed(1)}`);
  });

  test('high-pressure advice uses the calculator\'s 3.0-volume line and its exact note', () => {
    const lines = ALL_TEXT.filter(({ text }) => /high pressure/i.test(text));
    assert.ok(lines.length > 0, 'the copy has high-pressure advice');
    assert.equal(typeof NOTES.highPressure, 'string');
    for (const { page, text } of lines) {
      assert.ok(text.includes(`${HIGH_PRESSURE_VOLS.toFixed(1)} volumes`), `${page}: "${text}" names ${HIGH_PRESSURE_VOLS.toFixed(1)} volumes`);
      assert.ok(text.includes(NOTES.highPressure), `${page}: "${text}" uses "${NOTES.highPressure}"`);
    }
  });

  test('every line that says which temperature to give the priming calculator says "after fermentation", like its label', () => {
    const label = CALCULATOR_HTML.match(/<label for="temp-c">([^<]+)</)?.[1];
    assert.match(label ?? '', /after fermentation/, `calculator.html temperature label: "${label}"`);
    const lines = ALL_TEXT.filter(({ text }) => /priming calculator/i.test(text) && /temperature/i.test(text));
    assert.ok(lines.length > 0, 'the copy tells the reader which temperature to enter');
    const bad = lines.filter(({ text }) => !/after fermentation/.test(text)).map(({ page, text }) => `${page}: ${text}`);
    assert.deepEqual(bad, []);
  });
});

// ==========================================================================
// First-review findings, checked again (T24, round 2)
// ==========================================================================

/** The fix with this page heading. */
function fixNamed(title) {
  const fix = FIXES.find((f) => f.title === title);
  assert.ok(fix, `FIXES.md has the fix "${title}"`);
  return fix;
}

/** The running text under one section heading of a fix, up to the next section heading. */
function sectionText(title, heading) {
  const seen = shown(fixNamed(title));
  const start = seen.findIndex((p) => p.kind === 'section' && p.text === heading);
  assert.ok(start >= 0, `${title} has the section "${heading}"`);
  const rest = seen.slice(start + 1);
  const end = rest.findIndex((p) => p.kind === 'section');
  return (end < 0 ? rest : rest.slice(0, end)).filter((p) => p.kind === 'paragraph' || p.kind === 'item').map((p) => p.text);
}

/** The sentences in some lines of page text. */
const sentencesOf = (lines) => lines.flatMap((t) => t.split(/(?<=[.?!])\s+/));

/** The line a reader sees right before a fix's link to a page. */
function lineBeforeLink(title, href) {
  const seen = shown(fixNamed(title));
  const i = seen.findIndex((p) => p.kind === 'link' && p.href === href);
  assert.ok(i > 0, `${title} links to ${href}`);
  return seen[i - 1].text;
}

describe('fixes library copy: first-review findings stay fixed (T24 round 2)', () => {
  test('Gushing: after re-capping, the fix says to keep the bottles cold or the pressure builds again', () => {
    const sentences = sentencesOf(sectionText('Gushing bottles', 'How to fix it'));
    const recap = sentences.findIndex((s) => /new cap/i.test(s));
    assert.ok(recap >= 0, 'the fix tells the reader to fit a new cap');
    const after = sentences.slice(recap + 1);
    assert.ok(
      after.some((s) => /\bcold\b/i.test(s) && /\bpressure\b/i.test(s)),
      `a sentence after "${sentences[recap]}" says to keep them cold, or the pressure builds: ${JSON.stringify(after)}`,
    );
  });

  test('Measuring by hand: the double-dose line warns it can gush or burst the bottle', () => {
    const sentence = sentencesOf(sectionText('Measuring priming sugar by hand', 'Why it happens')).find((s) => /double dose/i.test(s));
    assert.ok(sentence, 'the fix mentions a double dose');
    assert.match(sentence, /\bgush/i);
    assert.match(sentence, /\bburst/i);
  });

  test('Heat: the saison advice says many strains keep fermenting for weeks, and to wait for steady readings before bottling', () => {
    const item = sectionText('Fermenting in Bangkok heat', 'Next time').find((t) => /saison/i.test(t));
    assert.ok(item, 'the heat fix mentions saison yeast');
    assert.match(item, /keep fermenting for weeks/i);
    assert.match(item, /steady (hydrometer )?readings before bottling/i);
  });

  test('no page text names a commercial yeast product or yeast maker', () => {
    const products = new RegExp(
      [
        "\\b(Lallemand|LalBrew|Fermentis|Saf(Ale|Lager|Brew)|Wyeast|White Labs|WLP ?\\d+|Imperial Yeast|Omega Yeast|Mangrove Jack'?s?",
        'Belle Saison|Voss|Hornindal|Lutra|Escarpment|Bootleg Biology|Kveiking|CellarScience|Verdant|Nottingham|Windsor)\\b',
        '\\b[A-Z]{1,2}-\\d{2,3}\\b', // US-05, S-04, T-58, BE-134
        '\\b[A-Z]\\d{2}\\b', // M29, M44
      ].join('|'),
      'i',
    );
    const bad = ALL_TEXT.filter(({ text }) => products.test(text)).map(({ page, text }) => `${page}: ${text}`);
    assert.deepEqual(bad, []);
  });

  test('Flat beer: the line right before the priming calculator link says it works out the sugar the beer needs', () => {
    const line = lineBeforeLink('Flat beer after two weeks', 'calculator.html');
    assert.match(line, /priming calculator/i, line);
    assert.match(line, /\bsugar\b/i, line);
  });

  test('Heat and Cloudy: the line before the calculator link says "the warmest temperature after fermentation", like the calculator\'s label', () => {
    const label = CALCULATOR_HTML.match(/<label for="temp-c">([^<]+)</)?.[1] ?? '';
    assert.equal(label, 'Highest temperature after fermentation', 'calculator.html temperature label');
    const phrase = `warmest ${label.replace(/^\S+\s/, '')}`; // "warmest temperature after fermentation"
    for (const title of ['Fermenting in Bangkok heat', 'Cloudy beer']) {
      const line = lineBeforeLink(title, 'calculator.html');
      assert.ok(line.includes(`the ${phrase}`), `${title}: "${line}" says "the ${phrase}"`);
    }
  });

  test('Cloudy: the summary does not say that yeast clears the haze', () => {
    const summary = fixNamed('Cloudy beer').pieces.find((p) => p.kind === 'summary')?.text ?? '';
    assert.ok(summary, 'the cloudy fix has a summary');
    assert.doesNotMatch(summary, /yeast/i, summary);
  });

  test('Cloudy: How to fix it says chill haze often drops out after a few weeks in the fridge', () => {
    const line = sectionText('Cloudy beer', 'How to fix it').find((t) => /chill haze/i.test(t));
    assert.ok(line, 'How to fix it covers chill haze');
    assert.match(line, /drops? out/i, line);
    assert.match(line, /\bweeks\b/i, line);
    assert.match(line, /\bfridge\b/i, line);
  });

  test('Gushing: the bottling rule says fermentation has finished when two hydrometer readings, days apart, match', () => {
    const item = sectionText('Gushing bottles', 'Next time').find((t) => /fermentation has finished/i.test(t));
    assert.ok(item, 'Next time says when fermentation has finished');
    assert.match(item, /two hydrometer readings/i, item);
    assert.match(item, /days apart/i, item);
    assert.match(item, /\b(match|the same)\b/i, item);
  });

  test('Flat beer: the slow-carbonation cause names too little yeast, and Next time offers fresh yeast at bottling', () => {
    const cause = sectionText('Flat beer after two weeks', 'Why it happens').find((t) => /not enough time/i.test(t));
    assert.ok(cause, 'Why it happens has the not-enough-time cause');
    assert.match(cause, /not enough yeast/i, cause);
    assert.match(cause, /less live yeast/i, cause);
    assert.ok(sectionText('Flat beer after two weeks', 'Next time').some((t) => /fresh yeast at bottling/i.test(t)), 'Next time offers fresh yeast');
  });

  test('the notes at the top show the link line the way the pages write it, ending ".*"', () => {
    assert.ok(HEADER.includes('`*Link text: "X" (page).*`'), 'the top of FIXES.md shows *Link text: "X" (page).*');
    const links = FIXES.flatMap((f) => f.pieces.filter((p) => p.raw.startsWith('*Link text:')));
    assert.ok(links.length > 0, 'found the link lines');
    for (const l of links) assert.match(l.raw, /^\*Link text: "[^"]+" \([^)\s]+\)\./, l.raw);
  });
});
