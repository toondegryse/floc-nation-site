// T27 tester checks, round 2: the printed home page footer (fix 3ca6305).
//
// In print every footer text on the home pages (English and Thai) must be
// navy on white paper, while the screen footer keeps its colours on navy.
// These tests read docs/css/site.css and the home pages' footer markup.
//
// The real-browser checks ran outside `npm test`, which uses no packages
// (Chromium via Playwright, print media and PDFs on A4 and Letter, screen
// screenshots at 360 px compared with d6f4de9). See the T27 round 2 tester
// report.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

/**
 * Every style rule in a stylesheet, in file order:
 * { selectors, decls, media, order }. media is the @media condition around
 * the rule ('print', '(min-width: 40em)', ...) or null at the top level.
 */
function cssRules(css) {
  const text = css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@import\s+url\([^)]*\)\s*;/g, '');
  const rules = [];
  const walk = (start, end, media) => {
    let i = start;
    while (i < end) {
      const open = text.indexOf('{', i);
      if (open < 0 || open >= end) break;
      let depth = 1;
      let j = open + 1;
      for (; j < end && depth > 0; j += 1) {
        if (text[j] === '{') depth += 1;
        else if (text[j] === '}') depth -= 1;
      }
      const close = j - 1;
      const prelude = text.slice(i, open).trim();
      if (prelude.startsWith('@media')) {
        walk(open + 1, close, prelude.slice('@media'.length).trim());
      } else if (!prelude.startsWith('@')) {
        const decls = {};
        for (const d of text.slice(open + 1, close).split(';')) {
          const c = d.indexOf(':');
          if (c > 0) decls[d.slice(0, c).trim()] = d.slice(c + 1).trim();
        }
        rules.push({ selectors: prelude.split(',').map((s) => s.trim().replace(/\s+/g, ' ')), decls, media, order: rules.length });
      }
      i = close + 1;
    }
  };
  walk(0, text.length, null);
  return rules;
}

const RULES = cssRules(read('../docs/css/site.css'));
const ROOT = RULES.find((r) => r.media === null && r.selectors.includes(':root')).decls;

/** A colour value with var(--token) worked out, upper case: '#022C54'. */
const resolve = (value) => {
  const v = value?.match(/^var\(\s*(--[\w-]+)\s*\)$/);
  const colour = v ? ROOT[v[1]] : value;
  return colour?.toUpperCase();
};

const isPrint = (r) => r.media === 'print';

/** The last rule (screen or print) that sets `prop` for exactly this selector. */
const lastRule = (selector, prop, inPrint) =>
  RULES.filter((r) => isPrint(r) === inPrint && r.decls[prop] !== undefined && r.selectors.includes(selector)).at(-1);

const NAVY = '#022C54';

/** The five footer texts on the home pages and the selector each is styled by. */
const FOOTER_TEXT_SELECTORS = [
  '.site-footer__heading',
  '.site-footer__label',
  '.site-footer__label strong',
  '.site-footer__tagline',
  '.site-footer a',
];

/**
 * Each piece of text in a page's footer and the element holding it:
 * { text, tag, classes, parent } with parent the element around that one.
 */
function footerTexts(html) {
  const footer = html.match(/<footer class="site-footer">([\s\S]*?)<\/footer>/)?.[1];
  assert.ok(footer, 'the page has a .site-footer');
  const stack = [{ tag: 'footer', classes: ['site-footer'] }];
  const out = [];
  for (const m of footer.matchAll(/<(\/?)([a-z][a-z0-9]*)\b([^>]*)>|([^<]+)/gi)) {
    if (m[4] !== undefined) {
      if (m[4].trim()) out.push({ text: m[4].trim(), ...stack.at(-1), parent: stack.at(-2) });
    } else if (m[1]) {
      stack.pop();
    } else if (!/\/$/.test(m[3])) {
      stack.push({ tag: m[2].toLowerCase(), classes: m[3].match(/class="([^"]*)"/)?.[1].split(/\s+/) ?? [] });
    }
  }
  return out;
}

/** The selector in FOOTER_TEXT_SELECTORS that styles this footer text, or null. */
function selectorFor({ tag, classes, parent }) {
  if (tag === 'h2' && classes.includes('site-footer__heading')) return '.site-footer__heading';
  if (tag === 'p' && classes.includes('site-footer__label')) return '.site-footer__label';
  if (tag === 'strong' && parent?.classes.includes('site-footer__label')) return '.site-footer__label strong';
  if (tag === 'p' && classes.includes('site-footer__tagline')) return '.site-footer__tagline';
  if (tag === 'a') return '.site-footer a';
  return null;
}

describe('T27 tester, round 2: the printed home page footer', () => {
  test('every text in both home page footers is one the navy print rule covers', () => {
    for (const file of ['../docs/index.html', '../docs/th/index.html']) {
      const texts = footerTexts(read(file));
      const used = new Set();
      for (const t of texts) {
        const selector = selectorFor(t);
        assert.ok(selector, `${file}: footer text "${t.text}" in <${t.tag} class="${t.classes.join(' ')}"> is not the heading, label, handle, a link or the tagline`);
        used.add(selector);
        const rule = lastRule(selector, 'color', true);
        assert.equal(resolve(rule?.decls.color), NAVY, `${file}: "${t.text}" (${selector}) prints ${rule?.decls.color ?? 'its screen colour'}`);
      }
      assert.deepEqual([...used].sort(), [...FOOTER_TEXT_SELECTORS].sort(), `${file}: the footer has all five texts`);
      assert.equal(texts.filter((t) => t.tag === 'a').length, 4, `${file}: four account links`);
    }
  });

  test('on screen the footer keeps its colours on navy: heading, handle and tagline white, label pale blue, links sky', () => {
    const background = lastRule('.site-footer', 'background', false) ?? lastRule('.site-footer', 'background-color', false);
    assert.equal(resolve(background?.decls.background ?? background?.decls['background-color']), NAVY, '.site-footer background on screen');
    const expected = {
      '.site-footer__heading': '#FDFDFD',
      '.site-footer__label': '#EEF4F8',
      '.site-footer__label strong': '#FDFDFD',
      '.site-footer__tagline': '#FDFDFD',
      '.site-footer a': '#2BACC7',
    };
    for (const [selector, colour] of Object.entries(expected)) {
      assert.equal(resolve(lastRule(selector, 'color', false)?.decls.color), colour, `${selector} on screen`);
    }
  });

  test('every footer colour set on screen is set again, navy, by a later print rule with the same selector', () => {
    // Same selector means same specificity, so the later print rule wins on
    // paper. :hover and :active never apply to a printed page.
    const screenColours = RULES.filter((r) => !isPrint(r) && r.decls.color !== undefined)
      .flatMap((r) => r.selectors.map((selector) => ({ selector, order: r.order })))
      .filter(({ selector }) => /site-footer|social-links/.test(selector) && !/:(hover|active)\b/.test(selector));
    assert.ok(screenColours.length >= 6, `found ${screenColours.length} footer colour rules on screen`);
    for (const { selector, order } of screenColours) {
      const print = lastRule(selector, 'color', true);
      assert.ok(print, `${selector} sets a colour on screen but has no print colour`);
      assert.equal(resolve(print.decls.color), NAVY, `${selector} prints ${print.decls.color}`);
      assert.ok(print.order > order, `${selector}: the print rule comes after the screen rule`);
    }
  });

  // Was a todo until T28: .button was white (#FDFDFD) on a navy background
  // that browsers leave off paper, so Chromium printed it grey (#A9A9A9,
  // about 2.3:1 on white). T28 prints buttons navy with a navy border.
  test('the home pages\' "Open the calculator" button prints dark text on paper (T28)', () => {
    for (const file of ['../docs/index.html', '../docs/th/index.html']) {
      assert.match(read(file), /<p><a class="button" href="calculator\.html">[^<]+<\/a><\/p>/, `${file}: the button`);
    }
    const hidden = RULES.filter((r) => isPrint(r) && r.decls.display === 'none').some((r) => r.selectors.includes('.button'));
    const colour = resolve(lastRule('.button', 'color', true)?.decls.color);
    assert.ok(hidden || colour === NAVY, `in print .button is ${colour ?? 'its screen colour, white #FDFDFD'} with no background on paper`);
  });

  test('in print every button is navy text with a navy border and no background, after its screen rules (T28)', () => {
    for (const selector of ['.button', 'button']) {
      const colour = lastRule(selector, 'color', true);
      const border = lastRule(selector, 'border-color', true);
      const background = lastRule(selector, 'background', true);
      assert.equal(resolve(colour?.decls.color), NAVY, `${selector} color in print`);
      assert.equal(resolve(border?.decls['border-color']), NAVY, `${selector} border in print`);
      assert.equal(background?.decls.background, 'none', `${selector} background in print`);
      const screen = RULES.filter((r) => !isPrint(r) && r.selectors.includes(selector) && r.decls.color !== undefined).at(-1);
      assert.ok(colour.order > screen.order, `${selector}: the print rule comes after the screen rule`);
    }
  });
});
