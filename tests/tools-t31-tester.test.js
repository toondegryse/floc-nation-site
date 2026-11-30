// T31 tester checks: the Tools page and one Tools link in the menu.
//
// These fill gaps the builder's tests (tests/tools.test.js) and the shared
// page tests (tests/pages.test.js) leave:
//   - the current-link style: its contrast against the header, and that it
//     is marked by an underline as well as colour (WCAG 1.4.1);
//   - keyboard order: no tabindex, and the first stops on every page are the
//     skip link, the badge, Home, Tools and the language switch;
//   - the home page's calculator section keeps its pre-T31 text word for
//     word (G1-approved, plus the T28 ABV line), with the Tools line after it;
//   - the Tools page outline (h1, then one h2 per tool, nothing else);
//   - the new English in the brand voice: short sentences, no exclamation marks;
//   - COPY.md and THAI.md describe the Thai menu as the Thai pages show it.
//
// Checked in Chromium too (Playwright, fallback fonts, no network): every
// page in both languages at 1280, 360 and 320 px, a wide-Thai-font stress
// test, Tab order and focus rings, the calculators' reference cases through
// the pages, the language switch carrying the settings, and print. That run
// is in the T31 tester report, not here: npm test has no browser.
// Node's built-in runner only; no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = join(ROOT, 'docs');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const CSS = read('docs/css/site.css').replace(/\/\*[\s\S]*?\*\//g, '');
const COPY_MD = read('COPY.md');
const THAI_MD = read('THAI.md');
const LANGS = ['en', 'th'];
const DIR = { en: '', th: 'th/' };
// The unit converter joined in T34, the brew day sheet in T35.
const TOOLS = ['calculator.html', 'abv.html', 'keg.html', 'refractometer.html', 'units.html', 'brew-day.html'];
const pagesIn = (dir) => readdirSync(join(DOCS, dir)).filter((f) => f.endsWith('.html')).sort();
const ALL_PAGES = [...pagesIn('').map((f) => f), ...pagesIn('th').map((f) => `th/${f}`)];

const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;
const plain = (fragment) => fragment.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- CSS helpers ----------

/** Declarations of the first rule whose selector list includes `selector` exactly. */
const declsFor = (selector) => {
  for (const m of CSS.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
    const selectors = m[1].split(',').map((s) => s.trim());
    if (selectors.includes(selector)) {
      return Object.fromEntries(m[2].split(';').map((d) => d.split(':').map((s) => s.trim())).filter((d) => d.length === 2 && d[0]));
    }
  }
  return null;
};
const TOKENS = Object.fromEntries([...(CSS.match(/:root\s*\{([^}]*)\}/)?.[1] ?? '').matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const colour = (value) => {
  const v = value?.match(/var\(--([\w-]+)\)/)?.[1];
  const hex = v ? TOKENS[v] : value;
  assert.match(hex ?? '', /^#[0-9A-Fa-f]{6}$/, `a hex colour: ${value}`);
  return hex;
};
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// ==========================================================================
// The current-link style
// ==========================================================================

describe('T31 tester: the current-link style in the menu', () => {
  test('the colour that marks Tools on a tool page, and the current page, is at least 4.5:1 on the header background (WCAG AA)', () => {
    const header = declsFor('.site-header');
    assert.ok(header, '.site-header rule');
    const bg = colour(header.background ?? header['background-color']);
    for (const sel of ['.site-nav a[aria-current="true"]', '.site-nav a[aria-current="page"]']) {
      const rule = declsFor(sel);
      assert.ok(rule, `${sel} rule`);
      const r = contrast(colour(rule.color), bg);
      assert.ok(r >= 4.5, `${sel}: ${rule.color} on ${bg} is ${r.toFixed(2)}:1`);
    }
  });

  test('the current link is underlined and a plain menu link is not, so the mark is not colour alone (WCAG 1.4.1)', () => {
    assert.equal(declsFor('.site-nav a')?.['text-decoration'], 'none', 'plain menu links have no underline');
    for (const sel of ['.site-nav a[aria-current="true"]', '.site-nav a[aria-current="page"]']) {
      const rule = declsFor(sel);
      assert.equal(rule?.['text-decoration'], 'underline', `${sel} underlines`);
      assert.ok(parseFloat(rule['text-decoration-thickness']) >= 2, `${sel}: underline at least 2px`);
    }
  });
});

// ==========================================================================
// Keyboard order
// ==========================================================================

describe('T31 tester: the keyboard reaches the menu in reading order on every page', () => {
  for (const page of ALL_PAGES) {
    const lang = page.startsWith('th/') ? 'th' : 'en';
    const html = read(`docs/${page}`);
    test(`${page}: no tabindex, and the first five stops are the skip link, the badge, ${lang === 'en' ? 'Home, Tools' : 'หน้าแรก, เครื่องมือ'} and the language switch`, () => {
      assert.doesNotMatch(html, /\stabindex=/i);
      const body = html.slice(html.indexOf('<body'));
      const stops = [...body.matchAll(/<(a|button|input|select|textarea)\b[^>]*>([^<]*)/g)].slice(0, 5).map(([tag, , text]) => ({ tag, text: text.trim() }));
      assert.equal(attr(stops[0].tag, 'class'), 'skip-link');
      assert.equal(attr(stops[0].tag, 'href'), '#main');
      assert.equal(attr(stops[1].tag, 'class'), 'logo');
      assert.deepEqual(stops.slice(2).map((s) => s.text), lang === 'en' ? ['Home', 'Tools', 'ไทย'] : ['หน้าแรก', 'เครื่องมือ', 'English']);
    });
  }
});

// ==========================================================================
// The home page keeps its approved text
// ==========================================================================

describe('T31 tester: the home page calculator section keeps its text from before T31', () => {
  // docs/index.html and docs/th/index.html at 31a4070^ (before T31), word for word.
  const BEFORE = {
    en: [
      '<h2 id="calculator-heading">Priming-sugar calculator</h2>',
      '<p>Bottling soon? The priming-sugar calculator tells you how much sugar to add, for the whole batch and per bottle.</p>',
      '<p><a class="button" href="calculator.html">Open the calculator</a></p>',
      '<p>Fermentation finished? The <a href="abv.html">ABV calculator</a> works out how strong your beer is from the starting and final gravity.</p>',
    ],
    th: [
      '<h2 id="calculator-heading">คำนวณน้ำตาลไพรมิ่ง</h2>',
      '<p>ถ้าใกล้จะบรรจุขวดแล้ว เครื่องคำนวณน้ำตาลไพรมิ่งจะบอกว่าต้องใส่น้ำตาลเท่าไร ทั้งแบตช์และต่อขวด</p>',
      '<p><a class="button" href="calculator.html">เปิดเครื่องคำนวณ</a></p>',
      '<p>ถ้าหมักเสร็จแล้ว <a href="abv.html">เครื่องคำนวณ ABV</a> จะบอกว่าเบียร์ของคุณแรงแค่ไหน จากค่า OG และ FG</p>',
    ],
  };
  const TOOLS_LINE = {
    en: '<p>Kegging, or using a refractometer? The <a href="tools.html">Tools page</a> has those calculators, and all the others.</p>',
    th: '<p>ถ้าจะใส่ถังเคก หรือวัดด้วยรีแฟรกโตมิเตอร์ <a href="tools.html">หน้าเครื่องมือ</a> มีเครื่องคำนวณสำหรับงานนั้น และเครื่องมืออื่นๆ ทั้งหมด</p>',
  };

  for (const lang of LANGS) {
    test(`${DIR[lang]}index.html: the heading, text, button and ABV line are as before T31, word for word, and the Tools line is the only addition`, () => {
      const section = read(`docs/${DIR[lang]}index.html`).match(/<section class="section" aria-labelledby="calculator-heading">([\s\S]*?)<\/section>/)?.[1] ?? '';
      const pieces = section.split('\n').map((l) => l.trim()).filter(Boolean);
      assert.deepEqual(pieces, [...BEFORE[lang], TOOLS_LINE[lang]]);
    });
  }
});

// ==========================================================================
// The Tools page
// ==========================================================================

describe('T31 tester: the Tools page', () => {
  for (const lang of LANGS) {
    const file = `${DIR[lang]}tools.html`;
    const html = read(`docs/${file}`);

    test(`${file}: the outline is the page heading, then one h2 per tool, and no other heading`, () => {
      const headings = [...html.matchAll(/<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => `${m[1]} ${plain(m[2])}`);
      const toolNames = TOOLS.map((t) => plain(read(`docs/${DIR[lang]}${t}`).match(/<h1>([\s\S]*?)<\/h1>/)[1]));
      assert.deepEqual(headings, [`h1 ${lang === 'en' ? 'Tools' : 'เครื่องมือ'}`, ...toolNames.map((n) => `h2 ${n}`)]);
    });
  }

  test('tools.html and the new home page line: short plain sentences, 20 words or fewer, with no exclamation marks', () => {
    const main = read('docs/tools.html').match(/<main[\s\S]*<\/main>/)[0].replace(/<!--[\s\S]*?-->/g, '');
    const desc = read('docs/tools.html').match(/<meta name="description" content="([^"]*)">/)[1];
    const home = read('docs/index.html').match(/<p>Kegging[\s\S]*?<\/p>/)[0];
    // One block per heading or paragraph, so a heading never runs into the line under it.
    const blocks = [...main.matchAll(/<(h[1-6]|p)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => plain(m[2]));
    blocks.push(desc, plain(home));
    assert.doesNotMatch(blocks.join(' '), /!/);
    const sentences = blocks.flatMap((b) => b.split(/(?<=[.?])\s+/)).filter(Boolean);
    assert.ok(sentences.length >= 8, `found the sentences: ${sentences.length}`);
    for (const s of sentences) assert.ok(s.split(/\s+/).length <= 20, `${s.split(/\s+/).length} words: ${s}`);
  });
});

// ==========================================================================
// COPY.md and THAI.md describe the menu the pages show
// ==========================================================================

describe('T31 tester: COPY.md and THAI.md describe the Thai menu as the Thai pages show it', () => {
  const thMenu = (html) => [...html.match(/<nav class="site-nav"[\s\S]*?<\/nav>/)[0].matchAll(/<a\b[^>]*>([^<]+)<\/a>/g)].map((m) => m[1]).join(' · ');

  test('every Thai page shows the same menu, หน้าแรก · เครื่องมือ · English', () => {
    for (const f of pagesIn('th')) assert.equal(thMenu(read(`docs/th/${f}`)), 'หน้าแรก · เครื่องมือ · English', `th/${f}`);
  });

  test('COPY.md\'s "New in T31" note gives the Thai menu as the pages show it', () => {
    const section = COPY_MD.slice(COPY_MD.indexOf('\n## New in T31'), COPY_MD.indexOf('\n## Thai version'));
    assert.ok(section.includes(`*On the Thai pages: ${thMenu(read('docs/th/index.html'))}.`));
  });

  test('THAI.md\'s T31 section gives the Thai menu as the pages show it', () => {
    const from = THAI_MD.indexOf('\n## Added Mon 30 Nov (T31)');
    assert.ok(from >= 0);
    assert.ok(THAI_MD.slice(from).includes(`The menu now reads ${thMenu(read('docs/th/index.html'))}.`));
  });
});
