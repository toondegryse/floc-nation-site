// Tests for T31: the Tools page and one Tools link in the menu.
//
// The menu on every page reads Home · Tools · ไทย (Thai pages: หน้าแรก ·
// เครื่องมือ · English). The home page and the Tools page mark their own link
// with aria-current="page"; the tool pages mark Tools with
// aria-current="true", as the section they belong to. The Tools page lists
// every tool that exists, each with its own page heading as the link and its
// opening line, in English and in Thai. COPY.md has the new English in a
// "New in T31" section and THAI.md the Thai in "Added Mon 30 Nov (T31)".
//
// The layout at 360 and 320 px is checked in Chromium outside npm test,
// which has no browser (see the T31 builder report).
// Node's built-in runner only; no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = join(ROOT, 'docs');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const COPY_MD = read('COPY.md');
const THAI_MD = read('THAI.md');
const CSS = read('docs/css/site.css').replace(/\/\*[\s\S]*?\*\//g, '');

const LANGS = ['en', 'th'];
const DIR = { en: '', th: 'th/' };
const THAI = /[฀-๿]/;

// The tools that exist, in the order the Tools page lists them. The unit
// converter joined in T34, the brew day sheet in T35.
const TOOLS = ['calculator.html', 'abv.html', 'keg.html', 'refractometer.html', 'units.html', 'brew-day.html'];

const MENU = {
  en: { home: 'Home', tools: 'Tools', switchLabel: 'ไทย', other: 'th' },
  th: { home: 'หน้าแรก', tools: 'เครื่องมือ', switchLabel: 'English', other: 'en' },
};

// ---------- small HTML helpers (the pages are hand-written) ----------

const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;
const inner = (html, tag) => html.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? '';
const plain = (fragment) => fragment.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const menuOf = (html) => html.match(/<nav class="site-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? '';

/** The menu's items, in order: { li class, a tag, href, label }. */
const menuItems = (html) =>
  [...menuOf(html).matchAll(/<li( class="[^"]*")?>(<a\b[^>]*>)([^<]*)<\/a><\/li>/g)].map((m) => ({
    liClass: m[1] ? attr(m[1], 'class') : null,
    tag: m[2],
    href: attr(m[2], 'href'),
    label: m[3],
  }));

/** Where a link from a page in docs/ goes, as a file path. */
const resolveFrom = (pageFile, href) => {
  let p = join(DOCS, dirname(pageFile), href.split(/[?#]/)[0]);
  if (href.endsWith('/') || href === '.' || href === './') p = join(p, 'index.html');
  return p;
};

const pagesIn = (dir) => readdirSync(join(DOCS, dir)).filter((f) => f.endsWith('.html')).sort();

// ==========================================================================
// The menu on every page
// ==========================================================================

describe('T31: the menu on every page reads Home · Tools, then the language switch', () => {
  test('the Tools page exists in English and Thai, and every tool page has a Thai twin', () => {
    for (const f of ['tools.html', ...TOOLS]) {
      assert.ok(existsSync(join(DOCS, f)), `docs/${f}`);
      assert.ok(existsSync(join(DOCS, 'th', f)), `docs/th/${f}`);
    }
  });

  for (const lang of LANGS) {
    for (const file of pagesIn(DIR[lang])) {
      const page = `${DIR[lang]}${file}`;
      const html = read(`docs/${page}`);
      const items = menuItems(html);
      const M = MENU[lang];

      test(`${page}: ${M.home} · ${M.tools} · ${M.switchLabel}, linking the home page, the Tools page and this page's twin`, () => {
        assert.deepEqual(items.map((i) => i.label), [M.home, M.tools, M.switchLabel]);
        assert.equal(resolveFrom(page, items[0].href), join(DOCS, DIR[lang], 'index.html'), 'Home goes to this language\'s home page');
        assert.equal(resolveFrom(page, items[1].href), join(DOCS, DIR[lang], 'tools.html'), 'Tools goes to this language\'s Tools page');
        assert.equal(resolveFrom(page, items[2].href), join(DOCS, DIR[M.other], file), 'the switch goes to the twin');
        assert.equal(items[2].liClass, 'site-nav__lang');
        assert.equal(attr(items[2].tag, 'hreflang'), M.other);
        assert.equal(attr(items[2].tag, 'lang'), M.other);
        for (const i of items.slice(0, 2)) {
          assert.equal(i.liClass, null, `${i.label}: a plain menu item`);
          assert.equal(attr(i.tag, 'hreflang'), null, `${i.label}: same language, so no hreflang`);
        }
      });

      test(`${page}: marks where you are with aria-current, and nothing else`, () => {
        const marked = items.filter((i) => attr(i.tag, 'aria-current') !== null).map((i) => `${i.label}=${attr(i.tag, 'aria-current')}`);
        let expected = [];
        if (file === 'index.html') expected = [`${M.home}=page`];
        else if (file === 'tools.html') expected = [`${M.tools}=page`];
        else if (TOOLS.includes(file)) expected = [`${M.tools}=true`];
        assert.deepEqual(marked, expected);
        assert.equal((html.match(/aria-current=/g) ?? []).length, expected.length, 'no aria-current anywhere else on the page');
      });

      test(`${page}: the old calculator links, Priming and ABV, are gone from the menu`, () => {
        for (const href of ['calculator.html', 'abv.html']) {
          assert.ok(!items.some((i) => i.href === href), `menu links ${href}`);
        }
        assert.doesNotMatch(menuOf(html), />(Priming|ไพรมิ่ง|ABV)</);
      });
    }
  }

  test('site.css marks the current section (aria-current="true") the same way as the current page', () => {
    const rule = CSS.match(/([^{}]+)\{([^{}]*)\}/g)?.find((r) => r.includes('.site-nav a[aria-current="page"]')) ?? '';
    const selectors = rule.slice(0, rule.indexOf('{')).split(',').map((s) => s.trim());
    assert.deepEqual(selectors, ['.site-nav a[aria-current="page"]', '.site-nav a[aria-current="true"]'], 'one rule for both');
    assert.match(rule, /color:\s*var\(--teal-deep\)/);
    assert.match(rule, /text-decoration-color:\s*var\(--teal\)/);
  });
});

// ==========================================================================
// The Tools page
// ==========================================================================

describe('T31: the Tools page, in English and Thai', () => {
  const TOOLS_HTML = { en: read('docs/tools.html'), th: read('docs/th/tools.html') };
  const CALC_HTML = { en: read('docs/calculator.html'), th: read('docs/th/calculator.html') };
  const TITLE = { en: 'Tools · Floc Nation', th: 'เครื่องมือ · Floc Nation' };

  /** The tool list: one entry per li, with its link and its line. */
  const toolList = (html) => {
    const list = html.match(/<ul class="tool-list">([\s\S]*?)<\/ul>/)?.[1] ?? '';
    return [...list.matchAll(/<li class="card card--accent">([\s\S]*?)<\/li>/g)].map(([, li]) => ({
      li,
      heading: li.match(/<h2 class="card__title"><a href="([^"]+)">([^<]+)<\/a><\/h2>/),
      lines: [...li.matchAll(/<p>([^<]*)<\/p>/g)].map((m) => m[1]),
      links: (li.match(/<a\b/g) ?? []).length,
    }));
  };

  for (const lang of LANGS) {
    const html = TOOLS_HTML[lang];
    const file = `${DIR[lang]}tools.html`;

    test(`${file}: sets lang="${lang}", keeps noindex, and has the same CSP, word for word, as the calculator page`, () => {
      assert.match(html, new RegExp(`^<!doctype html>\\s*<html lang="${lang}">`));
      assert.deepEqual(html.match(/<meta name="robots"[^>]*>/g), ['<meta name="robots" content="noindex">']);
      const csp = (h) => h.match(/<meta http-equiv="Content-Security-Policy"[^>]*>/)?.[0];
      assert.ok(csp(html), 'CSP meta present');
      assert.equal(csp(html), csp(CALC_HTML[lang]));
      assert.equal(csp(html), csp(read(`docs/${DIR[lang]}index.html`)), 'and as the home page');
    });

    test(`${file}: the head lists both versions with hreflang, and the title is "${TITLE[lang]}"`, () => {
      const alt = (hl) => html.match(new RegExp(`<link rel="alternate" hreflang="${hl}" href="([^"]+)">`))?.[1];
      assert.equal(resolveFrom(file, alt('en')), join(DOCS, 'tools.html'));
      assert.equal(resolveFrom(file, alt('th')), join(DOCS, 'th', 'tools.html'));
      assert.equal(inner(html, 'title'), TITLE[lang]);
      assert.equal(plain(inner(html, 'h1')), MENU[lang].tools, 'the page heading is the menu label');
    });

    test(`${file}: has the same skip link, header and footer as the calculator page, apart from what marks the page and the switch`, () => {
      const same = (h) => h.replace(/\s+aria-current="[^"]*"/g, '').replace(/(<li class="site-nav__lang"><a href=")[^"]*"/, '$1"').replace(/\s+id="lang-switch"/, '');
      const header = (h) => same(h.match(/<a class="skip-link"[\s\S]*?<\/header>/)?.[0] ?? '');
      assert.ok(header(html).length > 0);
      assert.equal(header(html), header(CALC_HTML[lang]));
      assert.equal(html.match(/<footer[\s\S]*?<\/footer>/)?.[0], CALC_HTML[lang].match(/<footer[\s\S]*?<\/footer>/)?.[0]);
    });

    test(`${file}: loads no script and has no form, field or button`, () => {
      assert.doesNotMatch(html, /<script\b/i);
      assert.doesNotMatch(html, /<(form|input|select|textarea|button)\b/i);
    });

    test(`${file}: lists every tool that exists, in order, each heading linking to the tool in the same language`, () => {
      const list = toolList(html);
      assert.deepEqual(list.map((t) => t.heading?.[1]), TOOLS);
      for (const t of list) {
        assert.equal(resolveFrom(file, t.heading[1]), join(DOCS, DIR[lang], t.heading[1]), `${t.heading[1]} is in the same language`);
        assert.ok(existsSync(resolveFrom(file, t.heading[1])), `${t.heading[1]} exists`);
        assert.equal(t.links, 1, `${t.heading[1]}: one link per tool`);
      }
    });

    test(`${file}: each tool is named by its own page heading, with that page's opening line under it`, () => {
      for (const t of toolList(html)) {
        const toolPage = read(`docs/${DIR[lang]}${t.heading[1]}`);
        assert.equal(t.heading[2], plain(inner(toolPage, 'h1')), `${t.heading[1]}: name`);
        const lead = toolPage.match(/<p class="lead[^"]*">([^<]*)<\/p>/)?.[1];
        assert.deepEqual(t.lines, [lead], `${t.heading[1]}: one line, the page's lead`);
      }
    });

    test(`${file}: the opening line under the heading is a lead, and every line is in ${lang === 'en' ? 'English' : 'Thai'}`, () => {
      const main = inner(html, 'main');
      assert.match(main, /<h1>[^<]+<\/h1>\s*<p class="lead">[^<]+<\/p>/);
      const texts = main.replace(/<!--[\s\S]*?-->/g, '').split(/<[^>]*>/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
      for (const t of texts) assert.equal(THAI.test(t), lang === 'th', t);
    });
  }

  test('every page that marks Tools as its section is on the Tools page, and every tool on the Tools page marks Tools', () => {
    const sectionPages = pagesIn('').filter((f) => /<a href="tools\.html" aria-current="true">/.test(read(`docs/${f}`)));
    assert.deepEqual(sectionPages.sort(), [...TOOLS].sort());
    assert.deepEqual(toolList(TOOLS_HTML.en).map((t) => t.heading[1]).sort(), sectionPages);
  });

  test('the Tools list is one column on a phone, at most two on a wide screen, and has no list bullets (site.css)', () => {
    const rule = CSS.match(/\.tool-list\s*\{([^}]*)\}/)?.[1] ?? '';
    assert.match(rule, /display:\s*grid/);
    const min = rule.match(/grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(min\(100%,\s*([\d.]+)rem\),\s*1fr\)\)/);
    assert.ok(min, 'cards shrink to the screen width, so a phone never scrolls sideways');
    // The widest container is 60rem with a 2rem gutter each side (56rem of
    // room) and the cards are 1rem apart: three cards need 3 × min + 2rem.
    assert.ok(3 * Number(min[1]) + 2 > 56, `three ${min[1]}rem cards would fit side by side`);
    assert.ok(2 * Number(min[1]) + 1 <= 56, `two ${min[1]}rem cards don't fit side by side`);
    assert.match(rule, /list-style:\s*none/);
    assert.match(rule, /padding:\s*0/);
  });
});

// ==========================================================================
// The home page points to the Tools page
// ==========================================================================

describe('T31: the home page calculator section points to the Tools page', () => {
  const LINE = {
    en: 'Kegging, or using a refractometer? The <a href="tools.html">Tools page</a> has those calculators, and all the others.',
    th: 'ถ้าจะใส่ถังเคก หรือวัดด้วยรีแฟรกโตมิเตอร์ <a href="tools.html">หน้าเครื่องมือ</a> มีเครื่องคำนวณสำหรับงานนั้น และเครื่องมืออื่นๆ ทั้งหมด',
  };

  for (const lang of LANGS) {
    test(`${DIR[lang]}index.html: the section's last line links the Tools page; the button and the ABV link still work`, () => {
      const section = read(`docs/${DIR[lang]}index.html`).match(/<section class="section" aria-labelledby="calculator-heading">([\s\S]*?)<\/section>/)?.[1] ?? '';
      const paragraphs = [...section.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1]);
      assert.equal(paragraphs.at(-1), LINE[lang]);
      for (const href of ['calculator.html', 'abv.html', 'tools.html']) {
        assert.ok(section.includes(`href="${href}"`), `links ${href}`);
        assert.ok(existsSync(join(DOCS, DIR[lang], href)), `${DIR[lang]}${href} exists`);
      }
    });
  }
});

// ==========================================================================
// COPY.md: the new English, for Toon to sign off with gate G4
// ==========================================================================

describe('T31: COPY.md has the new English in a "New in T31" section', () => {
  const from = COPY_MD.indexOf('\n## New in T31');
  const to = COPY_MD.indexOf('\n## Thai version');
  const section = COPY_MD.slice(from, to);
  const lines = section.split('\n');
  const TOOLS_EN = read('docs/tools.html');

  test('the section sits after the questions and before the Thai version, so the home page sections stay as they are', () => {
    assert.ok(from > COPY_MD.indexOf('\n## Questions for you'), 'after "## Questions for you"');
    assert.ok(to > from, 'before "## Thai version"');
  });

  test('it says the wording is not signed off yet and goes to Toon with gate G4', () => {
    assert.match(section, /Not signed off yet/);
    assert.match(section, /gate G4/);
  });

  test('it has the menu, Home · Tools · ไทย', () => {
    assert.ok(lines.includes('**Home · Tools · ไทย**'));
  });

  test('it has the Tools page title, description, heading and opening line, word for word as on the page', () => {
    assert.ok(lines.includes(`*Browser tab:* **${inner(TOOLS_EN, 'title')}**`), 'title');
    const desc = TOOLS_EN.match(/<meta name="description" content="([^"]*)">/)?.[1];
    assert.ok(lines.includes(`*Description (search results and link previews):* **${desc}**`), 'description');
    assert.ok(lines.includes(`*Page heading:* **${plain(inner(TOOLS_EN, 'h1'))}**`), 'heading');
    assert.ok(lines.includes(TOOLS_EN.match(/<p class="lead">([^<]*)<\/p>/)?.[1]), 'opening line');
  });

  test('it has each tool, its name in bold and its line, as on the page', () => {
    const tools = [...TOOLS_EN.matchAll(/<h2 class="card__title"><a href="[^"]+">([^<]+)<\/a><\/h2>\s*<p>([^<]*)<\/p>/g)];
    assert.equal(tools.length, TOOLS.length);
    for (const [, name, line] of tools) assert.ok(lines.includes(`**${name}** ${line}`), name);
  });

  test('it has the new home page line, as on the home page', () => {
    const home = read('docs/index.html').match(/<p>Kegging[\s\S]*?<\/p>/)?.[0] ?? '';
    assert.ok(lines.includes(plain(home)), plain(home));
  });

  test('the new wording has no hype words and nothing about selling or prices', () => {
    const words = [
      ...lines.filter((l) => l && !l.startsWith('*')).map((l) => l.replace(/\*\*/g, '')),
      plain(read('docs/tools.html').match(/<main[\s\S]*<\/main>/)[0]),
    ].join(' ');
    assert.doesNotMatch(words, /\b(amazing|awesome|ultimate|best|powerful|easy|simple|free|buy|sell|price|prices|shop|order)\b/i);
  });
});

// ==========================================================================
// THAI.md: every new Thai string next to its English one
// ==========================================================================

describe('T31: THAI.md lists the new Thai next to its English, in "Added Mon 30 Nov (T31)"', () => {
  const from = THAI_MD.indexOf('\n## Added Mon 30 Nov (T31)');
  const next = THAI_MD.indexOf('\n## ', from + 1);
  const section = THAI_MD.slice(from, next < 0 ? undefined : next);

  /** Rows of the table under a ### heading in the T31 section, as [English, Thai]. */
  const table = (heading) => {
    const start = section.indexOf(`\n### ${heading}`);
    assert.ok(start >= 0, `T31 section has "### ${heading}"`);
    const end = section.indexOf('\n#', start + 1);
    return section.slice(start, end < 0 ? undefined : end).split('\n')
      .filter((l) => l.startsWith('| ') && !l.startsWith('| English |'))
      .map((l) => l.slice(2, -2).split(' | '));
  };

  /** The Tools page's own text, in page order: title, description, then <main>. */
  const toolsPieces = (html) => [
    inner(html, 'title'),
    html.match(/<meta name="description" content="([^"]*)">/)[1],
    ...inner(html, 'main').replace(/<!--[\s\S]*?-->/g, '').split(/<[^>]*>/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean),
  ];

  test('THAI.md has the T31 section', () => {
    assert.ok(from >= 0);
  });

  // The unit converter's card came later (T34), in THAI.md's T34 section, and
  // the brew day sheet's card later still (T35), so the T31 table and the two
  // card tables together cover the page, in order.
  const laterRows = (ticket, heading) => {
    const at = THAI_MD.indexOf(`\n## Added Mon 30 Nov (${ticket})`);
    assert.ok(at >= 0, `THAI.md has the ${ticket} section`);
    const next = THAI_MD.indexOf('\n## ', at + 1);
    const part = THAI_MD.slice(at, next < 0 ? undefined : next);
    const start = part.indexOf(`\n### ${heading}`);
    assert.ok(start >= 0, `${ticket} section has "### ${heading}"`);
    const end = part.indexOf('\n#', start + 1);
    return part.slice(start, end < 0 ? undefined : end).split('\n')
      .filter((l) => l.startsWith('| ') && !l.startsWith('| English |'))
      .map((l) => l.slice(2, -2).split(' | '));
  };

  test('the Tools page tables (T31, then the converter card from T34 and the brew day sheet\'s card from T35) pair every piece of text on th/tools.html with the English in the same place on tools.html', () => {
    const en = toolsPieces(read('docs/tools.html'));
    const th = toolsPieces(read('docs/th/tools.html'));
    assert.equal(th.length, en.length, 'same number of pieces');
    const t31 = table('Tools page (`docs/th/tools.html`)');
    const t34 = laterRows('T34', "Tools page, the unit converter's card (`docs/th/tools.html`)");
    const t35 = laterRows('T35', "Tools page, the brew day sheet's card (`docs/th/tools.html`)");
    assert.equal(t34.length, 2, 'the converter card: its name and its line');
    assert.equal(t35.length, 2, 'the brew day sheet\'s card: its name and its line');
    assert.deepEqual([...t31, ...t34, ...t35], en.map((e, i) => [e, th[i]]));
  });

  test('the new description and opening line (T35) are listed for checking in the T35 section, as they are on the pages', () => {
    const en = toolsPieces(read('docs/tools.html'));
    const th = toolsPieces(read('docs/th/tools.html'));
    // Pieces 1 and 3: the description, then the opening line under the heading.
    assert.deepEqual(laterRows('T35', 'Tools page, the new description and opening line (`docs/th/tools.html`)'), [[en[1], th[1]], [en[3], th[3]]]);
    assert.match(section, /changed in T35 \(Mon 30 Nov\)/, 'the T31 section says the two rows changed');
  });

  test('the old description and opening line, which named only the calculators, are no longer listed for checking', () => {
    assert.doesNotMatch(THAI_MD, /เครื่องคำนวณสำหรับคนต้มเบียร์เอง ทั้งน้ำตาลไพรมิ่ง/);
    assert.doesNotMatch(THAI_MD, /\| เครื่องคำนวณสำหรับวันต้ม ช่วงหมัก/);
  });

  test('the menu label is listed: Tools, เครื่องมือ', () => {
    assert.deepEqual(table('Header links on every page'), [['Tools', 'เครื่องมือ']]);
  });

  test('the home page line is listed whole and in the parts around its link', () => {
    const p = (lang) => read(`docs/${DIR[lang]}index.html`).match(/<p>[^<]*<a href="tools\.html">[^<]*<\/a>[^<]*<\/p>/)?.[0] ?? '';
    const parts = (html) => html.replace(/^<p>|<\/p>$/g, '').split(/<[^>]*>/).map((s) => s.trim());
    const [enBefore, enLink, enAfter] = parts(p('en'));
    const [thBefore, thLink, thAfter] = parts(p('th'));
    assert.deepEqual(table('Home page copy (`docs/th/index.html`)'), [
      [plain(p('en')), plain(p('th'))],
      [`${enBefore} (before the link)`, thBefore],
      [`${enLink} (the link)`, thLink],
      [`${enAfter} (after the link)`, thAfter],
    ]);
  });

  test('the retired menu labels are no longer listed for checking', () => {
    assert.doesNotMatch(THAI_MD, /^\| Priming \| ไพรมิ่ง \|$/m);
    assert.doesNotMatch(THAI_MD, /^\| ABV \| ABV \|$/m);
  });
});
