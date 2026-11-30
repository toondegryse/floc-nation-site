// Static checks for the pages in docs/ and the shared stylesheet.
// Node's built-in test runner only; no packages. Every *.html page in docs/
// gets the per-page checks, so new pages (e.g. calculator.html) are covered
// as soon as they are added.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = join(ROOT, 'docs');
const CSS_PATH = join(DOCS, 'css', 'site.css');

// English pages sit in docs/, their Thai twins in docs/th/ (CLAUDE.md, Tech rules).
const TH_DIR = join(DOCS, 'th');
const pages = [
  ...readdirSync(DOCS).filter((f) => f.endsWith('.html')),
  ...(existsSync(TH_DIR) ? readdirSync(TH_DIR).filter((f) => f.endsWith('.html')).map((f) => `th/${f}`) : []),
].sort();

// What differs between the English and the Thai pages.
const langOfPage = (page) => (page.startsWith('th/') ? 'th' : 'en');
const PER_LANG = {
  en: { up: '', homeLabel: 'Floc Nation, home', navLabel: 'Main', tagline: /Brewed and built in Bangkok/ },
  th: { up: '../', homeLabel: 'Floc Nation หน้าแรก', navLabel: 'เมนูหลัก', tagline: /ต้มเบียร์และสร้างเครื่องมือเองในกรุงเทพฯ/ },
};
// Header links, in order: home, then the Tools page (T31). Until T31 the menu
// was home, priming calculator, ABV calculator (T28).
const NAV_LABELS = {
  en: ['Home', 'Tools'],
  th: ['หน้าแรก', 'เครื่องมือ'],
};
// The pages the header links to, in menu order.
const NAV_PAGES = ['index.html', 'tools.html'];
// The tool pages, which sit under Tools: their menu marks the Tools link as
// the current section, aria-current="true" (T31). The unit converter joined
// in T34, the brew day sheet in T35.
const TOOL_SECTION_PAGES = ['calculator.html', 'abv.html', 'keg.html', 'refractometer.html', 'units.html', 'brew-day.html'];
const read = (p) => readFileSync(p, 'utf8');
const css = read(CSS_PATH);
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, '');

// Badge palette from CLAUDE.md (Brand). Token name in site.css -> hex.
const BRAND = {
  navy: '#022C54',
  teal: '#06929E',
  'teal-deep': '#06727B',
  sky: '#2BACC7',
  white: '#FDFDFD',
  pale: '#EEF4F8',
  line: '#D5DEE6',
  muted: '#4F5B6B',
};

// The retired bottle-cap brand (navy, steel, copper, paper, paper border).
// Muted #4F5B6B carried over into the badge palette, so it is not here.
const RETIRED_HEXES = ['#13233A', '#2F5D8A', '#B8741F', '#F3EEE5', '#D9D1C3'];

// The three-hops badge (CLAUDE.md): served copy and source copy.
const BADGE_SRC = 'assets/floc-nation-badge.svg';
const BADGE_PATH = join(DOCS, BADGE_SRC);
const BADGE_SOURCE_PATH = join(ROOT, 'brand', 'logo', 'floc-nation-badge.svg');

// The four flocnationbrew accounts (CLAUDE.md). Host -> platform name.
const SOCIAL_HOSTS = {
  'www.instagram.com': 'Instagram',
  'www.youtube.com': 'YouTube',
  'www.facebook.com': 'Facebook',
  'www.tiktok.com': 'TikTok',
};

const GOOGLE_FONTS_CSS = 'https://fonts.googleapis.com';
const GOOGLE_FONTS_FILES = 'https://fonts.gstatic.com';

// ---------- small HTML helpers (regex based; the pages are hand-written) ----------

const tags = (html) => html.match(/<[a-zA-Z][^>]*>/g) ?? [];
const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? (m[2] ?? m[3] ?? m[4]) : null;
};
const metaByName = (html, name) =>
  tags(html).filter((t) => /^<meta\b/i.test(t) && (attr(t, 'name') ?? '').toLowerCase() === name);
const cspOf = (html) => {
  const t = tags(html).find(
    (x) => /^<meta\b/i.test(x) && (attr(x, 'http-equiv') ?? '').toLowerCase() === 'content-security-policy',
  );
  if (!t) return null;
  const directives = {};
  for (const part of attr(t, 'content').split(';')) {
    const [name, ...sources] = part.trim().split(/\s+/);
    if (name) directives[name.toLowerCase()] = sources;
  }
  return directives;
};
const section = (html, tag) => {
  const m = html.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return m ? m[1] : null;
};
const text = (fragment) => fragment.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const links = (html) =>
  tags(html)
    .filter((t) => /^<a\b/i.test(t))
    .map((t) => ({ tag: t, href: attr(t, 'href'), target: attr(t, 'target'), rel: attr(t, 'rel') }));
const isExternal = (url) => /^(https?:)?\/\//i.test(url ?? '');

// ---------- WCAG contrast ----------

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const token = (name) => {
  const m = cssNoComments.match(new RegExp(`--${name}\\s*:\\s*(#[0-9a-fA-F]{6})\\s*;`));
  assert.ok(m, `site.css defines --${name}`);
  return m[1];
};

// ---------- small CSS rule parser (enough for the hand-written site.css) ----------

// Returns [{ media, selectors: [..], decls: { prop: value } }] for every style
// rule, including rules inside @media blocks. Statements such as @import are skipped.
const parseRules = (source, media = '') => {
  const rules = [];
  let i = 0;
  while (i < source.length) {
    const open = source.indexOf('{', i);
    if (open === -1) break;
    // Drop statements like @import ...; that come before this block.
    let prelude = source.slice(i, open);
    prelude = prelude.slice(prelude.lastIndexOf(';') + 1).trim();
    let depth = 1;
    let j = open + 1;
    while (j < source.length && depth > 0) {
      if (source[j] === '{') depth += 1;
      else if (source[j] === '}') depth -= 1;
      j += 1;
    }
    const body = source.slice(open + 1, j - 1);
    if (/^@media\b/i.test(prelude)) {
      rules.push(...parseRules(body, prelude));
    } else if (!prelude.startsWith('@')) {
      const decls = {};
      for (const d of body.split(';')) {
        const k = d.indexOf(':');
        if (k > 0) decls[d.slice(0, k).trim().toLowerCase()] = d.slice(k + 1).trim();
      }
      rules.push({ media, selectors: prelude.split(',').map((s) => s.trim()).filter(Boolean), decls });
    }
    i = j;
  }
  return rules;
};
const cssRules = parseRules(cssNoComments);
const screenRules = cssRules.filter((r) => !/\bprint\b/i.test(r.media));
const usesToken = (value, name) => new RegExp(`var\\(\\s*--${name}\\s*\\)`).test(value ?? '');
const ruleFor = (selector) => screenRules.find((r) => r.selectors.includes(selector));
const resolveColour = (value) => {
  const v = value?.match(/var\(\s*--([\w-]+)\s*\)/);
  return v ? token(v[1]) : value?.match(/#[0-9a-fA-F]{6}\b/)?.[0];
};

// Areas with a navy background on screen, by class or element name, e.g.
// .site-footer, .card--dark, .skip-link, .button, button.
const navyAreas = screenRules
  .filter((r) => usesToken(r.decls.background ?? r.decls['background-color'], 'navy'))
  .flatMap((r) => r.selectors)
  .filter((s) => /^(\.[\w-]+|[a-z]+)$/i.test(s));

// True when a selector targets something inside (or is) one of the given areas.
// BEM elements count as inside their block: .site-footer__label is in .site-footer.
const insideArea = (selector, areas) =>
  areas.some((area) => {
    if (area.startsWith('.')) {
      const name = area.slice(1).replace(/[-]/g, '\\-');
      return new RegExp(`\\.${name}(?![\\w-])|\\.${name}__[\\w-]+`).test(selector);
    }
    return new RegExp(`(^|[\\s>+~(])${area}(?![\\w-])`, 'i').test(selector);
  });

// Selectors whose rule sets the text colour to the given token.
const textSelectors = (name) =>
  screenRules.filter((r) => usesToken(r.decls.color, name)).flatMap((r) => r.selectors.map((s) => ({ s, rule: r })));

// Font size of a rule in px, if it sets one in px or rem.
const fontSizePx = (rule) => {
  const m = (rule.decls['font-size'] ?? '').match(/^([\d.]+)(px|rem)$/);
  return m ? Number(m[1]) * (m[2] === 'rem' ? 16 : 1) : null;
};

const remOf = (value) => {
  const m = (value ?? '').match(/^([\d.]+)rem$/);
  return m ? Number(m[1]) : null;
};

// Every text file in docs/, recursively.
const docsTextFiles = readdirSync(DOCS, { recursive: true })
  .map(String)
  .filter((f) => /\.(html|css|js|mjs|svg|json|txt|md|webmanifest|xml)$/i.test(f));

// ==========================================================================
// Per-page checks
// ==========================================================================

test('docs/ contains at least the home page', () => {
  assert.ok(pages.includes('index.html'), `pages found: ${pages.join(', ')}`);
});

for (const page of pages) {
  const html = read(join(DOCS, page));
  const lang = langOfPage(page);
  const L = PER_LANG[lang];
  const pageDir = dirname(page);
  const baseName = page.replace(/^th\//, '');

  describe(`${page}: head`, () => {
    test(`html element declares lang="${lang}"`, () => {
      const htmlTag = tags(html).find((t) => /^<html\b/i.test(t));
      assert.equal(attr(htmlTag, 'lang'), lang);
    });

    test('declares UTF-8', () => {
      assert.match(html, /<meta\s+charset=["']?utf-8["']?\s*\/?>/i);
    });

    test('has a non-empty title that names Floc Nation', () => {
      const title = section(html, 'title');
      assert.ok(title && title.trim().length > 0, 'title is present and not empty');
      assert.match(title, /Floc Nation/);
    });

    test('has a non-empty meta description', () => {
      const [m] = metaByName(html, 'description');
      assert.ok(m, 'meta description present');
      assert.ok((attr(m, 'content') ?? '').trim().length > 0, 'description is not empty');
    });

    test('keeps robots noindex until gate G3', () => {
      const robots = metaByName(html, 'robots');
      assert.equal(robots.length, 1, 'exactly one robots meta');
      assert.match(attr(robots[0], 'content'), /\bnoindex\b/i);
    });

    test('viewport meta is mobile first and allows zoom', () => {
      const [m] = metaByName(html, 'viewport');
      assert.ok(m, 'viewport meta present');
      const content = attr(m, 'content');
      assert.match(content, /width=device-width/);
      assert.doesNotMatch(content, /user-scalable\s*=\s*(no|0)/i);
      assert.doesNotMatch(content, /maximum-scale\s*=\s*1(\.0)?\b/i);
    });

    test('links the shared stylesheet css/site.css', () => {
      const sheet = tags(html).find((t) => /^<link\b/i.test(t) && attr(t, 'rel') === 'stylesheet');
      assert.ok(sheet, 'stylesheet link present');
      assert.equal(attr(sheet, 'href'), `${L.up}css/site.css`);
    });

    test('theme-color is a badge palette colour', () => {
      for (const m of metaByName(html, 'theme-color')) {
        const c = (attr(m, 'content') ?? '').toUpperCase();
        assert.ok(Object.values(BRAND).includes(c), `theme-color ${c} is not in the badge palette`);
      }
    });
  });

  describe(`${page}: Content Security Policy`, () => {
    const csp = cspOf(html);

    test('has a CSP meta tag', () => {
      assert.ok(csp, 'Content-Security-Policy meta present');
    });

    test('CSP default-src, script-src and img-src allow this site only', () => {
      for (const d of ['default-src', 'script-src', 'img-src']) {
        assert.deepEqual(csp[d], ["'self'"], d);
      }
    });

    test('CSP blocks plugins, base-tag hijacking and form posts', () => {
      assert.deepEqual(csp['object-src'], ["'none'"]);
      assert.deepEqual(csp['base-uri'], ["'self'"]);
      assert.deepEqual(csp['form-action'], ["'none'"]);
    });

    test('CSP style-src and font-src allow this site plus Google Fonts at most', () => {
      const allowed = {
        'style-src': ["'self'", GOOGLE_FONTS_CSS],
        'font-src': ["'self'", GOOGLE_FONTS_FILES],
      };
      for (const [d, ok] of Object.entries(allowed)) {
        const sources = csp[d] ?? csp['default-src'];
        assert.ok(sources.includes("'self'"), `${d} includes 'self'`);
        for (const s of sources) assert.ok(ok.includes(s), `${d} source ${s} is not allowed`);
      }
    });

    test('CSP never allows unsafe-inline, unsafe-eval or wildcards', () => {
      for (const [d, sources] of Object.entries(csp)) {
        for (const s of sources) {
          assert.ok(!/unsafe-|^\*$|^https?:$|^data:$|^blob:$/i.test(s), `${d} allows ${s}`);
        }
      }
    });

    test('CSP allows Google Fonts only while site.css still imports them', () => {
      const cssImportsGoogle = cssNoComments.includes(GOOGLE_FONTS_CSS);
      const cspAllowsGoogle =
        (csp['style-src'] ?? []).includes(GOOGLE_FONTS_CSS) || (csp['font-src'] ?? []).includes(GOOGLE_FONTS_FILES);
      assert.equal(cspAllowsGoogle, cssImportsGoogle, 'CSP Google Fonts entries and the site.css @import must go together');
    });
  });

  describe(`${page}: no inline code the CSP would block`, () => {
    test('has no inline scripts (every script tag has a src)', () => {
      for (const t of tags(html).filter((x) => /^<script\b/i.test(x))) {
        assert.ok(attr(t, 'src'), `inline script: ${t}`);
      }
    });

    test('has no inline event handler attributes', () => {
      const offenders = tags(html).filter((t) => /\son[a-z]+\s*=/i.test(t));
      assert.deepEqual(offenders, []);
    });

    test('has no inline style attributes or style blocks', () => {
      assert.deepEqual(tags(html).filter((t) => /\sstyle\s*=/i.test(t)), [], 'style attributes');
      assert.doesNotMatch(html, /<style\b/i, 'style block');
    });

    test('has no javascript: URLs', () => {
      assert.doesNotMatch(html, /javascript:/i);
    });
  });

  describe(`${page}: loads nothing from other sites`, () => {
    test('scripts, styles and images load from this site only', () => {
      const offenders = tags(html)
        .filter((t) => /^<(script|link|img|source|iframe|video|audio)\b/i.test(t))
        .map((t) => attr(t, 'src') ?? attr(t, 'href'))
        .filter(isExternal);
      assert.deepEqual(offenders, []);
    });

    test('every local file the page references exists', () => {
      const refs = tags(html)
        .filter((t) => /^<(script|link|img|a)\b/i.test(t))
        .map((t) => attr(t, 'src') ?? attr(t, 'href'))
        .filter((u) => u && !isExternal(u) && !u.startsWith('#') && !/^(mailto|tel):/i.test(u));
      for (const ref of refs) {
        let p = join(DOCS, pageDir, ref.split(/[?#]/)[0]);
        if (ref.endsWith('/') || ref === '.' || ref === './') p = join(p, 'index.html');
        assert.ok(existsSync(p), `${ref} -> ${p} is missing`);
      }
    });

    test('every in-page anchor points to an element that exists', () => {
      for (const { href } of links(html).filter((l) => l.href?.startsWith('#') && l.href.length > 1)) {
        assert.match(html, new RegExp(`\\sid=["']${href.slice(1)}["']`), `${href} has no target`);
      }
    });
  });

  describe(`${page}: header badge`, () => {
    const header = section(html, 'header');
    const logoTag = header && tags(header).find((t) => /^<a\b/i.test(t) && /\blogo\b/.test(attr(t, 'class') ?? ''));
    const logoInner = header?.match(/<a\b[^>]*class="[^"]*\blogo\b[^"]*"[^>]*>([\s\S]*?)<\/a>/i)?.[1] ?? '';
    const logoImgs = tags(logoInner).filter((t) => /^<img\b/i.test(t));
    const badgeImg = logoImgs[0];

    test('has a skip link to the main content as the first focusable element', () => {
      const firstLink = links(html)[0];
      assert.ok(firstLink, 'page has links');
      assert.match(firstLink.tag, /\bskip-link\b/);
      assert.equal(firstLink.href, '#main');
      assert.match(html, /<main\b[^>]*\sid=["']main["']/);
    });

    test('logo links to the home page', () => {
      assert.ok(logoTag, 'header contains a.logo');
      assert.ok(['./', 'index.html', './index.html'].includes(attr(logoTag, 'href')), `href=${attr(logoTag, 'href')}`);
    });

    test(`logo has the accessible name "${L.homeLabel}"`, () => {
      assert.equal(attr(logoTag, 'aria-label'), L.homeLabel);
    });

    test('the home link holds exactly one image and nothing else', () => {
      assert.equal(logoImgs.length, 1, `images in a.logo: ${logoImgs.length}`);
      const rest = logoInner.replace(/<img\b[^>]*>/gi, '').trim();
      assert.equal(rest, '', `a.logo also holds: ${rest}`);
    });

    test(`the home link image is the badge, ${L.up}${BADGE_SRC}`, () => {
      assert.equal(attr(badgeImg, 'src'), `${L.up}${BADGE_SRC}`);
    });

    test('the badge image has a non-empty alt', () => {
      assert.ok((attr(badgeImg, 'alt') ?? '').trim().length > 0, `alt="${attr(badgeImg, 'alt')}"`);
    });

    test("the badge image's width and height keep the SVG viewBox ratio", () => {
      const vb = read(BADGE_PATH).match(/<svg\b[^>]*\sviewBox=["']([^"']+)["']/i);
      assert.ok(vb, 'badge SVG has a viewBox');
      const [, , vw, vh] = vb[1].trim().split(/[\s,]+/).map(Number);
      const w = Number(attr(badgeImg, 'width'));
      const h = Number(attr(badgeImg, 'height'));
      assert.ok(w > 0 && h > 0, `width=${attr(badgeImg, 'width')} height=${attr(badgeImg, 'height')}`);
      const off = Math.abs(w / h - vw / vh) / (vw / vh);
      assert.ok(off < 0.01, `img ${w}x${h} (${(w / h).toFixed(4)}) vs viewBox ${vw}x${vh} (${(vw / vh).toFixed(4)})`);
    });

    test('has exactly one h1', () => {
      assert.equal((html.match(/<h1\b/gi) ?? []).length, 1);
    });
  });

  describe(`${page}: footer`, () => {
    const footer = section(html, 'footer') ?? '';
    const footerLinks = links(footer);

    test(`footer shows the tagline ${L.tagline}`, () => {
      assert.match(text(footer), L.tagline);
    });

    test('footer links to the four flocnationbrew accounts, once each', () => {
      const platforms = footerLinks
        .filter((l) => isExternal(l.href))
        .map((l) => SOCIAL_HOSTS[new URL(l.href).hostname])
        .sort();
      assert.deepEqual(platforms, ['Facebook', 'Instagram', 'TikTok', 'YouTube']);
    });

    test('every social link points to the flocnationbrew handle over https', () => {
      for (const { href } of footerLinks.filter((l) => isExternal(l.href))) {
        const u = new URL(href);
        assert.equal(u.protocol, 'https:', href);
        assert.match(u.pathname, /^\/@?flocnationbrew\/?$/, href);
      }
    });

    test('every off-site link on the page is a flocnationbrew account', () => {
      for (const { href } of links(html).filter((l) => isExternal(l.href))) {
        const u = new URL(href);
        assert.ok(u.hostname in SOCIAL_HOSTS, `unexpected outside link ${href}`);
        assert.match(u.pathname, /flocnationbrew/, href);
      }
    });

    test('links that open a new tab use rel="noopener noreferrer"', () => {
      for (const l of links(html).filter((x) => x.target === '_blank')) {
        const rel = (l.rel ?? '').split(/\s+/);
        assert.ok(rel.includes('noopener') && rel.includes('noreferrer'), l.tag);
      }
    });
  });

  describe(`${page}: privacy and brand text`, () => {
    test('has no email addresses, mailto or tel links', () => {
      assert.doesNotMatch(html, /mailto:|tel:/i);
      assert.doesNotMatch(html, /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    });

    test('never spells the brand name with a K', () => {
      assert.doesNotMatch(html, /flock/i);
    });
  });

  describe(`${page}: form labels and ARIA references`, () => {
    const allTags = tags(html);
    const ids = allTags.map((t) => attr(t, 'id')).filter(Boolean);

    test('every input, select and textarea has a label', () => {
      const re = /<(input|select|textarea)\b[^>]*>/gi;
      for (const m of html.matchAll(re)) {
        const t = m[0];
        if (/^(hidden|submit|button|reset|image)$/i.test(attr(t, 'type') ?? '')) continue;
        const id = attr(t, 'id');
        const hasFor = id && allTags.some((x) => /^<label\b/i.test(x) && attr(x, 'for') === id);
        const before = html.slice(0, m.index);
        const wrapped = before.lastIndexOf('<label') > before.lastIndexOf('</label>');
        assert.ok(hasFor || wrapped || attr(t, 'aria-label'), `unlabelled control: ${t}`);
      }
    });

    test('every id named by for, aria-describedby, aria-labelledby or aria-controls exists', () => {
      for (const t of allTags) {
        for (const a of ['for', 'aria-describedby', 'aria-labelledby', 'aria-controls']) {
          for (const ref of (attr(t, a) ?? '').split(/\s+/).filter(Boolean)) {
            assert.ok(ids.includes(ref), `${a}="${ref}" has no element: ${t}`);
          }
        }
      }
    });

    test('ids are unique', () => {
      const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
      assert.deepEqual(dupes, []);
    });
  });

  describe(`${page}: header navigation`, () => {
    const nav = html.match(new RegExp(`<nav\\b[^>]*aria-label="${L.navLabel}"[^>]*>([\\s\\S]*?)<\\/nav>`, 'i'))?.[1] ?? '';
    // Page links only: the language switch (it has hreflang) is checked below.
    const navLinks = links(nav).filter((l) => !attr(l.tag, 'hreflang'));
    const pageOf = (href) => (['./', '.', 'index.html', './index.html'].includes(href) ? 'index.html' : href);

    test('header nav links to the home page and the Tools page, in the same language (T31)', () => {
      const targets = navLinks.map((l) => pageOf(l.href)).sort();
      assert.deepEqual(targets, [...NAV_PAGES].sort());
      for (const { href } of navLinks) {
        let p = join(DOCS, pageDir, href);
        if (href.endsWith('/')) p = join(p, 'index.html');
        assert.equal(dirname(p), join(DOCS, pageDir), `${href} stays in this language's folder`);
      }
    });

    test(`header nav reads ${NAV_LABELS[lang].join(', ')}, in that order, then the language switch (T31)`, () => {
      assert.deepEqual(
        navLinks.map((l) => [pageOf(l.href), nav.match(new RegExp(`<a href="${l.href.replace(/[.]/g, '\\.')}"[^>]*>([^<]*)</a>`))?.[1]]),
        NAV_PAGES.map((p, i) => [p, NAV_LABELS[lang][i]]),
      );
      assert.match(nav, /<\/li>\s*<li class="site-nav__lang">[\s\S]*<\/li>\s*<\/ul>\s*$/, 'the language switch is the last item');
    });

    test('header nav marks this page as current, or Tools as the current section on a tool page (T31)', () => {
      const marked = navLinks.filter((l) => attr(l.tag, 'aria-current') !== null).map((l) => [pageOf(l.href), attr(l.tag, 'aria-current')]);
      let expected = [];
      if (NAV_PAGES.includes(baseName)) expected = [[baseName, 'page']];
      else if (TOOL_SECTION_PAGES.includes(baseName)) expected = [['tools.html', 'true']];
      assert.deepEqual(marked, expected);
      assert.equal((nav.match(/aria-current=/g) ?? []).length, marked.length, 'no other aria-current in the menu, the language switch included');
    });
  });

  describe(`${page}: language switch and twin (T15)`, () => {
    const other = lang === 'en' ? 'th' : 'en';
    // Where each language's version of this page lives, as a file in docs/.
    const twinFile = { en: join(DOCS, baseName), th: join(TH_DIR, baseName) };
    const resolveHref = (href) => {
      let p = join(DOCS, pageDir, href.split(/[?#]/)[0]);
      if (href.endsWith('/') || href === '.' || href === './') p = join(p, 'index.html');
      return p;
    };
    const nav = html.match(new RegExp(`<nav\\b[^>]*aria-label="${L.navLabel}"[^>]*>([\\s\\S]*?)<\\/nav>`, 'i'))?.[1] ?? '';
    const switches = links(nav).filter((l) => attr(l.tag, 'hreflang'));

    test('the twin page in the other language exists', () => {
      assert.ok(existsSync(twinFile[other]), `${twinFile[other]} is missing`);
    });

    test('the header has one language switch, to the twin, marked with hreflang and lang', () => {
      assert.equal(switches.length, 1, 'one switch link');
      const sw = switches[0];
      assert.equal(attr(sw.tag, 'hreflang'), other);
      assert.equal(attr(sw.tag, 'lang'), other, 'the switch text is in the other language');
      assert.equal(resolveHref(sw.href), twinFile[other]);
      assert.match(nav, /<li class="site-nav__lang"><a\b/, 'sits in li.site-nav__lang');
    });

    test('the switch reads "ไทย" on English pages and "English" on Thai pages', () => {
      const label = nav.match(/<a\b[^>]*hreflang[^>]*>([^<]*)<\/a>/)?.[1];
      assert.equal(label, lang === 'en' ? 'ไทย' : 'English');
    });

    test('the head lists both language versions with rel="alternate" hreflang links', () => {
      const alts = tags(html).filter((t) => /^<link\b/i.test(t) && attr(t, 'rel') === 'alternate');
      const byLang = Object.fromEntries(alts.map((t) => [attr(t, 'hreflang'), attr(t, 'href')]));
      assert.deepEqual(Object.keys(byLang).sort(), ['en', 'th']);
      assert.equal(resolveHref(byLang.en), twinFile.en);
      assert.equal(resolveHref(byLang.th), twinFile.th);
    });
  });
}

// ==========================================================================
// Thai pages: same page as the English twin, Thai words (T15)
// ==========================================================================

// A page's tags without the attributes that may differ between languages.
const LANG_ATTRS = /\s(lang|href|src|content|aria-label|hreflang)="[^"]*"/g;
const shape = (html) => tags(html).map((t) => t.replace(LANG_ATTRS, ''));

// Text between tags inside <body>, one entry per run of text.
const bodyTexts = (html) =>
  (section(html, 'body') ?? '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .split(/<[^>]*>/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

const THAI_CHAR = /[\u0E00-\u0E7F]/;
// Words that stay as they are on a Thai page.
// ABV is the header link to the ABV calculator (T28): Thai homebrewers write it in Latin letters too.
// psi is the unit on the keg calculator's second figure (T32), as pressure gauges print it.
// °Bx is the unit after the refractometer calculator's Brix fields (T33), as refractometers print it.
const KEEP_AS_IS = new Set(['Floc Nation', 'flocnationbrew', 'English', 'Instagram', 'YouTube', 'TikTok', 'Facebook', ':', '°C', 'ABV', 'psi', '°Bx']);
// Words that stay as they are on one Thai page only.
// The unit converter (T34): the unit symbols after its boxes, as recipes and
// gauges print them. The label above each box gives its unit in Thai.
const KEEP_AS_IS_ON = {
  'th/units.html': new Set(['°F', 'L', 'gal', 'g', 'oz', 'lb', 'bar', 'SG', '°P']),
};

for (const page of pages.filter((p) => p.startsWith('th/'))) {
  const html = read(join(DOCS, page));
  const twin = page.replace(/^th\//, '');

  describe(`${page}: matches ${twin} (T15)`, () => {
    test(`has the same elements, ids, classes and ARIA wiring as ${twin}`, () => {
      assert.deepEqual(shape(html), shape(read(join(DOCS, twin))));
    });

    test('every piece of visible text is Thai, apart from names that stay as they are', () => {
      const keep = (s) => KEEP_AS_IS.has(s) || Boolean(KEEP_AS_IS_ON[page]?.has(s));
      const left = bodyTexts(html).filter((s) => !THAI_CHAR.test(s) && !keep(s) && /[a-z]/i.test(s));
      assert.deepEqual(left, []);
    });

    test('title and description are in Thai', () => {
      assert.match(section(html, 'title') ?? '', THAI_CHAR);
      assert.match(attr(metaByName(html, 'description')[0] ?? '', 'content') ?? '', THAI_CHAR);
    });
  });
}

// ==========================================================================
// Calculator page
// ==========================================================================

describe('calculator.html: page wiring', { skip: !pages.includes('calculator.html') && 'no calculator page yet' }, () => {
  const html = pages.includes('calculator.html') ? read(join(DOCS, 'calculator.html')) : '';

  test('loads js/calculator.js as an ES module', () => {
    const s = tags(html).find((t) => /^<script\b/i.test(t) && attr(t, 'src') === 'js/calculator.js');
    assert.ok(s, 'script tag for js/calculator.js');
    assert.equal(attr(s, 'type'), 'module');
  });

  test('th/calculator.html loads the same script, ../js/calculator.js, as an ES module', () => {
    const th = read(join(TH_DIR, 'calculator.html'));
    const s = tags(th).find((t) => /^<script\b/i.test(t) && attr(t, 'src') === '../js/calculator.js');
    assert.ok(s, 'script tag for ../js/calculator.js');
    assert.equal(attr(s, 'type'), 'module');
  });

  // T22: the visible results used to be the live region, so every key press
  // re-read them. Now one hidden live region gets a short line after a pause.
  for (const [file, page] of [['calculator.html', html], ['th/calculator.html', pages.includes('th/calculator.html') ? read(join(TH_DIR, 'calculator.html')) : '']]) {
    /** An element from its start tag through its matching closing tag. */
    const elementHtml = (startTag) => {
      const start = page.indexOf(startTag);
      const name = startTag.match(/^<([a-z]+)/i)[1];
      const re = new RegExp(`<${name}\\b|</${name}>`, 'gi');
      re.lastIndex = start;
      let depth = 0;
      for (let m = re.exec(page); m; m = re.exec(page)) {
        depth += m[0].startsWith('</') ? -1 : 1;
        if (depth === 0) return page.slice(start, re.lastIndex);
      }
      return page.slice(start);
    };

    test(`${file}: the only live region is the hidden screen-reader line, #result-announce, polite and atomic`, () => {
      const live = tags(page).filter((t) => attr(t, 'aria-live') !== null || /\srole="(status|alert|log)"/.test(t));
      assert.equal(live.length, 1, `live regions: ${live.join(' ')}`);
      assert.equal(attr(live[0], 'id'), 'result-announce');
      assert.equal(attr(live[0], 'aria-live'), 'polite');
      assert.equal(attr(live[0], 'aria-atomic'), 'true');
      assert.deepEqual((attr(live[0], 'class') ?? '').split(/\s+/), ['visually-hidden'], 'hidden on screen with .visually-hidden');
      assert.doesNotMatch(live[0], /\shidden(\s|>|=)/, 'not hidden from screen readers');
      assert.equal(elementHtml(live[0]), `${live[0]}</div>`, 'starts empty, so opening the page reads nothing out');
    });

    test(`${file}: the visible results, notes and prompt are not in a live region`, () => {
      const result = tags(page).find((t) => attr(t, 'id') === 'result');
      assert.ok(result, '#result is on the page');
      assert.equal(attr(result, 'aria-live'), null, '#result is not a live region');
      assert.equal(attr(result, 'aria-atomic'), null, '#result has no aria-atomic');
      const region = elementHtml(tags(page).find((t) => attr(t, 'id') === 'result-announce'));
      for (const id of ['result-prompt', 'note-high-pressure', 'note-no-sugar', 'batch-grams', 'per-bottle-grams', 'litres-error', 'temp-c-error']) {
        assert.match(page, new RegExp(`\\sid="${id}"`), `#${id} is on the page`);
        assert.doesNotMatch(region, new RegExp(`\\sid="${id}"`), `#${id} is not inside the live region`);
      }
    });

    test(`${file}: the screen-reader line sits in the results section, after the results`, () => {
      const section = page.match(/<section class="stack" aria-labelledby="result-heading">[\s\S]*?<\/section>/)?.[0] ?? '';
      assert.ok(section.indexOf('id="result"') >= 0, 'results in the section');
      assert.ok(section.indexOf('id="result-announce"') > section.indexOf('id="result-residual"'), 'after the results');
    });
  }

  test('site.css has the .visually-hidden rule the screen-reader line uses', () => {
    const rule = ruleFor('.visually-hidden');
    assert.ok(rule, '.visually-hidden rule present');
    assert.match(rule.decls.position, /^absolute/);
    assert.equal(rule.decls.overflow, 'hidden');
    assert.equal(rule.decls.width, '1px');
    assert.equal(rule.decls.height, '1px');
    assert.equal(rule.decls.display, undefined, 'not display: none, which screen readers skip');
    assert.equal(rule.decls.visibility, undefined, 'not visibility: hidden, which screen readers skip');
  });

  test('every inline error message starts hidden', () => {
    const errors = tags(html).filter((t) => /\bfield-error\b/.test(attr(t, 'class') ?? ''));
    assert.ok(errors.length >= 4, 'error slots present');
    for (const t of errors) assert.match(t, /\shidden(\s|>|=)/, `${t} should start hidden`);
  });
});

// ==========================================================================
// ABV calculator page (T28)
// ==========================================================================

describe('abv.html and th/abv.html: page wiring (T28)', () => {
  const ABV_PAGES = [
    ['abv.html', 'js/abv-page.js'],
    ['th/abv.html', '../js/abv-page.js'],
  ];
  // Each field, its error slot and its hint, in page order.
  const FIELD_IDS = ['og', 'og-temp-c', 'fg', 'fg-temp-c', 'calibration-temp-c'];

  test('both ABV pages exist', () => {
    for (const [file] of ABV_PAGES) assert.ok(pages.includes(file), `${file} is missing`);
  });

  for (const [file, script] of ABV_PAGES) {
    const page = pages.includes(file) ? read(join(DOCS, file)) : '';
    const allTags = tags(page);
    const byId = (id) => allTags.find((t) => attr(t, 'id') === id);

    test(`${file}: loads ${script} as an ES module, and no other script`, () => {
      const scripts = allTags.filter((t) => /^<script\b/i.test(t));
      assert.deepEqual(scripts.map((t) => attr(t, 'src')), [script]);
      assert.equal(attr(scripts[0], 'type'), 'module');
    });

    test(`${file}: has the same CSP, word for word, as the priming calculator page`, () => {
      const cspTag = (h) => tags(h).find((t) => (attr(t, 'http-equiv') ?? '').toLowerCase() === 'content-security-policy');
      assert.equal(cspTag(page), cspTag(read(join(DOCS, file.replace('abv.html', 'calculator.html')))));
    });

    test(`${file}: each field is a text field with a label, a hint it is described by, and an error slot that starts hidden`, () => {
      for (const id of FIELD_IDS) {
        const input = byId(id);
        assert.ok(input && /^<input\b/.test(input), `#${id} is an input`);
        assert.equal(attr(input, 'type'), 'text', `#${id} type`);
        assert.equal(attr(input, 'inputmode'), 'decimal', `#${id} inputmode`);
        assert.ok(allTags.some((t) => /^<label\b/.test(t) && attr(t, 'for') === id), `#${id} has a label`);
        assert.equal(attr(input, 'aria-describedby'), `${id}-hint`, `#${id} is described by its hint`);
        assert.ok(byId(`${id}-hint`), `#${id}-hint`);
        const error = byId(`${id}-error`);
        assert.ok(error, `#${id}-error`);
        assert.match(error, /\bclass="field-error"/);
        assert.match(error, /\shidden(\s|>|=)/, `#${id}-error starts hidden`);
      }
    });

    test(`${file}: the only live region is the hidden screen-reader line, #result-announce, polite, atomic and empty`, () => {
      const live = allTags.filter((t) => attr(t, 'aria-live') !== null || /\srole="(status|alert|log)"/.test(t));
      assert.equal(live.length, 1, `live regions: ${live.join(' ')}`);
      assert.equal(attr(live[0], 'id'), 'result-announce');
      assert.equal(attr(live[0], 'aria-live'), 'polite');
      assert.equal(attr(live[0], 'aria-atomic'), 'true');
      assert.deepEqual((attr(live[0], 'class') ?? '').split(/\s+/), ['visually-hidden']);
      assert.doesNotMatch(live[0], /\shidden(\s|>|=)/, 'not hidden from screen readers');
      assert.ok(page.includes(`${live[0]}</div>`), 'starts empty, so opening the page reads nothing out');
    });

    test(`${file}: the results, the note and the prompt sit in #result before the screen-reader line, and start hidden`, () => {
      const section = page.match(/<section class="stack" aria-labelledby="result-heading">[\s\S]*?<\/section>/)?.[0] ?? '';
      for (const id of ['result-prompt', 'note-attenuation', 'result-values', 'result-corrected']) {
        assert.ok(section.includes(`id="${id}"`), `#${id} in the results section`);
        assert.match(byId(id), /\shidden(\s|>|=)/, `#${id} starts hidden`);
        assert.ok(section.indexOf(`id="${id}"`) < section.indexOf('id="result-announce"'), `#${id} comes before the screen-reader line`);
      }
      for (const id of ['abv-percent', 'attenuation-percent']) assert.ok(section.includes(`id="${id}"`), `#${id}`);
      assert.equal(attr(byId('result'), 'aria-live'), null, '#result is not a live region');
    });

    test(`${file}: has no settings link, print card or share buttons (not in T28)`, () => {
      for (const id of ['share', 'copy-link', 'print-card', 'bottling-card', 'lang-switch']) assert.equal(byId(id), undefined, `#${id}`);
      assert.doesNotMatch(page, /<button\b/i);
    });
  }
});

// ==========================================================================
// Keg carbonation calculator page (T32)
// ==========================================================================

describe('keg.html and th/keg.html: page wiring (T32)', () => {
  const KEG_PAGES = [
    ['keg.html', 'js/keg-page.js', 'en'],
    ['th/keg.html', '../js/keg-page.js', 'th'],
  ];
  // The text fields, each with a hint and an error slot, in page order.
  const FIELD_IDS = ['target-vols', 'temp-c'];

  test('both keg pages exist', () => {
    for (const [file] of KEG_PAGES) assert.ok(pages.includes(file), `${file} is missing`);
  });

  for (const [file, script, lang] of KEG_PAGES) {
    const page = pages.includes(file) ? read(join(DOCS, file)) : '';
    const allTags = tags(page);
    const byId = (id) => allTags.find((t) => attr(t, 'id') === id);
    const main = section(page, 'main') ?? '';

    test(`${file}: loads ${script} as an ES module, and no other script`, () => {
      const scripts = allTags.filter((t) => /^<script\b/i.test(t));
      assert.deepEqual(scripts.map((t) => attr(t, 'src')), [script]);
      assert.equal(attr(scripts[0], 'type'), 'module');
    });

    test(`${file}: has the same CSP, word for word, as the priming calculator page`, () => {
      const cspTag = (h) => tags(h).find((t) => (attr(t, 'http-equiv') ?? '').toLowerCase() === 'content-security-policy');
      assert.equal(cspTag(page), cspTag(read(join(DOCS, file.replace('keg.html', 'calculator.html')))));
    });

    test(`${file}: the header menu is the one the other tool pages have, Home · Tools, then the language switch, with Tools as the current section (T31)`, () => {
      const nav = (h) => h.match(/<nav class="site-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1].replace(/href="[^"]*" hreflang/, 'hreflang');
      assert.equal(nav(page), nav(read(join(DOCS, file.replace('keg.html', 'abv.html')))));
      assert.match(nav(page), /<a href="tools\.html" aria-current="true">/);
    });

    test(`${file}: the beer style menu has a label and the hint it is described by, and the options come from the script`, () => {
      const select = byId('style');
      assert.match(select ?? '', /^<select\b/);
      assert.ok(allTags.some((t) => /^<label\b/.test(t) && attr(t, 'for') === 'style'), '#style has a label');
      assert.equal(attr(select, 'aria-describedby'), 'style-hint');
      assert.ok(byId('style-hint'));
      assert.match(page, /<select id="style" aria-describedby="style-hint"><\/select>/, 'empty in the HTML: keg-page.js adds STYLE_PRESETS');
    });

    test(`${file}: each number field is a text field with a label, a hint it is described by, and an error slot that starts hidden`, () => {
      for (const id of FIELD_IDS) {
        const input = byId(id);
        assert.ok(input && /^<input\b/.test(input), `#${id} is an input`);
        assert.equal(attr(input, 'type'), 'text', `#${id} type`);
        assert.equal(attr(input, 'inputmode'), 'decimal', `#${id} inputmode`);
        assert.ok(allTags.some((t) => /^<label\b/.test(t) && attr(t, 'for') === id), `#${id} has a label`);
        assert.equal(attr(input, 'aria-describedby'), `${id}-hint`, `#${id} is described by its hint`);
        assert.ok(byId(`${id}-hint`), `#${id}-hint`);
        const error = byId(`${id}-error`);
        assert.ok(error, `#${id}-error`);
        assert.match(error, /\bclass="field-error"/);
        assert.match(error, /\shidden(\s|>|=)/, `#${id}-error starts hidden`);
      }
    });

    test(`${file}: the only live region is the hidden screen-reader line, #result-announce, polite, atomic and empty`, () => {
      const live = allTags.filter((t) => attr(t, 'aria-live') !== null || /\srole="(status|alert|log)"/.test(t));
      assert.equal(live.length, 1, `live regions: ${live.join(' ')}`);
      assert.equal(attr(live[0], 'id'), 'result-announce');
      assert.equal(attr(live[0], 'aria-live'), 'polite');
      assert.equal(attr(live[0], 'aria-atomic'), 'true');
      assert.deepEqual((attr(live[0], 'class') ?? '').split(/\s+/), ['visually-hidden']);
      assert.doesNotMatch(live[0], /\shidden(\s|>|=)/, 'not hidden from screen readers');
      assert.ok(page.includes(`${live[0]}</div>`), 'starts empty, so opening the page reads nothing out');
    });

    test(`${file}: the prompt, the no-pressure line, the figures and the high-pressure note sit in #result before the screen-reader line, and start hidden; bar comes before psi`, () => {
      const results = page.match(/<section class="stack" aria-labelledby="result-heading">[\s\S]*?<\/section>/)?.[0] ?? '';
      assert.match(byId('note-high-pressure') ?? '', /^<p class="note note--warning" id="note-high-pressure" hidden>$/, 'a note like the priming page\'s high-pressure note');
      for (const id of ['result-prompt', 'note-high-pressure', 'note-no-pressure', 'result-values']) {
        assert.ok(results.includes(`id="${id}"`), `#${id} in the results section`);
        assert.match(byId(id), /\shidden(\s|>|=)/, `#${id} starts hidden`);
        assert.ok(results.indexOf(`id="${id}"`) < results.indexOf('id="result-announce"'), `#${id} comes before the screen-reader line`);
      }
      assert.ok(results.indexOf('id="pressure-bar"') > 0, '#pressure-bar');
      assert.ok(results.indexOf('id="pressure-bar"') < results.indexOf('id="pressure-psi"'), 'bar first, psi second');
      assert.equal(attr(byId('result'), 'aria-live'), null, '#result is not a live region');
      const figures = results.match(/<div class="card card--dark" id="result-values" hidden>[\s\S]*?<\/div>/)?.[0] ?? '';
      assert.equal((figures.match(/class="result__value"/g) ?? []).length, 2, 'two big figures, like the priming results');
      const units = [...figures.matchAll(/<span class="result__unit" aria-hidden="true">([^<]*)<\/span>/g)].map((m) => m[1]);
      assert.deepEqual(units, lang === 'en' ? ['bar', 'psi'] : ['บาร์', 'psi']);
    });

    test(`${file}: the note says to set the regulator, keep the keg at that temperature and give it about a week`, () => {
      const note = text(main).toLowerCase();
      if (lang === 'en') {
        assert.match(note, /set the regulator, keep the keg at this temperature and give it about a week/);
        // T32 review: a claim the page shows, not one about speed.
        assert.match(note, /colder beer needs a lower setting/);
        assert.doesNotMatch(note, /faster/);
      } else {
        assert.match(note, /เก็บถังเคกไว้ที่อุณหภูมินี้ แล้วรอประมาณหนึ่งสัปดาห์/);
        assert.match(note, /เบียร์ที่เย็นกว่าใช้แรงดันต่ำกว่า/);
        assert.doesNotMatch(note, /เร็วกว่า/);
      }
    });

    test(`${file}: links back to the priming calculator in the same language, for bottling`, () => {
      const hrefs = links(main).map((l) => l.href);
      assert.deepEqual(hrefs, ['calculator.html']);
      assert.ok(existsSync(join(DOCS, dirname(file), 'calculator.html')));
    });

    test(`${file}: has no settings link, print card or share buttons (not in T32)`, () => {
      for (const id of ['share', 'copy-link', 'print-card', 'bottling-card', 'lang-switch']) assert.equal(byId(id), undefined, `#${id}`);
      assert.doesNotMatch(page, /<button\b/i);
    });
  }

  for (const [file, lang] of [['calculator.html', 'en'], ['th/calculator.html', 'th']]) {
    test(`${file}: one short line links to the keg calculator in the same language, hidden in print (T32)`, () => {
      const html = read(join(DOCS, file));
      const main = section(html, 'main') ?? '';
      const toKeg = links(main).filter((l) => l.href === 'keg.html');
      assert.equal(toKeg.length, 1, 'one link to keg.html');
      const line = main.match(/<p class="no-print">([^<]*<a href="keg\.html">[^<]*<\/a>[^<]*)<\/p>/)?.[1];
      assert.ok(line, 'the link sits in its own no-print paragraph');
      assert.equal(text(line), lang === 'en'
        ? 'Kegging instead? The keg carbonation calculator gives the regulator pressure.'
        : 'ถ้าจะใส่ถังเคกแทน เครื่องคำนวณแรงดันอัดแก๊สถังเคก จะบอกว่าต้องตั้งแรงดันเท่าไร');
      assert.ok(main.indexOf('href="keg.html"') < main.indexOf('<div class="grid">'), 'in the intro, before the form');
    });
  }
});

// ==========================================================================
// Refractometer calculator page (T33)
// ==========================================================================

describe('refractometer.html and th/refractometer.html: page wiring (T33)', () => {
  const REFRACTOMETER_PAGES = [
    ['refractometer.html', 'js/refractometer-page.js', 'en'],
    ['th/refractometer.html', '../js/refractometer-page.js', 'th'],
  ];
  // The text fields, each with a hint and an error slot, in page order.
  const FIELD_IDS = ['original-brix', 'final-brix', 'correction-factor'];
  const cspTag = (h) => tags(h).find((t) => (attr(t, 'http-equiv') ?? '').toLowerCase() === 'content-security-policy');

  test('both refractometer pages exist', () => {
    for (const [file] of REFRACTOMETER_PAGES) assert.ok(pages.includes(file), `${file} is missing`);
  });

  for (const [file, script, lang] of REFRACTOMETER_PAGES) {
    const page = pages.includes(file) ? read(join(DOCS, file)) : '';
    const allTags = tags(page);
    const byId = (id) => allTags.find((t) => attr(t, 'id') === id);
    const main = section(page, 'main') ?? '';
    const results = page.match(/<section class="stack" aria-labelledby="result-heading">[\s\S]*?<\/section>/)?.[0] ?? '';

    test(`${file}: loads ${script} as an ES module, and no other script`, () => {
      const scripts = allTags.filter((t) => /^<script\b/i.test(t));
      assert.deepEqual(scripts.map((t) => attr(t, 'src')), [script]);
      assert.equal(attr(scripts[0], 'type'), 'module');
    });

    test(`${file}: has the same CSP, word for word, as the priming calculator page`, () => {
      assert.equal(cspTag(page), cspTag(read(join(DOCS, file.replace('refractometer.html', 'calculator.html')))));
    });

    test(`${file}: the header menu is the one the other tool pages have, Home · Tools, then the language switch, with Tools as the current section (T31)`, () => {
      const nav = (h) => h.match(/<nav class="site-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1].replace(/href="[^"]*" hreflang/, 'hreflang');
      assert.equal(nav(page), nav(read(join(DOCS, file.replace('refractometer.html', 'abv.html')))));
      assert.deepEqual(page.match(/aria-current="[^"]*"/g), ['aria-current="true"'], 'one aria-current, on the Tools link');
      assert.match(nav(page), /<a href="tools\.html" aria-current="true">/);
    });

    test(`${file}: each field is a text field with a label, a hint it is described by, and an error slot that starts hidden`, () => {
      for (const id of FIELD_IDS) {
        const input = byId(id);
        assert.ok(input && /^<input\b/.test(input), `#${id} is an input`);
        assert.equal(attr(input, 'type'), 'text', `#${id} type`);
        assert.equal(attr(input, 'inputmode'), 'decimal', `#${id} inputmode`);
        assert.equal(attr(input, 'value'), null, `#${id} has no value in the HTML: the script fills in 1.04`);
        assert.ok(allTags.some((t) => /^<label\b/.test(t) && attr(t, 'for') === id), `#${id} has a label`);
        assert.equal(attr(input, 'aria-describedby'), `${id}-hint`, `#${id} is described by its hint`);
        assert.ok(byId(`${id}-hint`), `#${id}-hint`);
        const error = byId(`${id}-error`);
        assert.ok(error, `#${id}-error`);
        assert.match(error, /\bclass="field-error"/);
        assert.match(error, /\shidden(\s|>|=)/, `#${id}-error starts hidden`);
      }
    });

    test(`${file}: the final Brix hint says it is optional and to wait for fermentation; the factor hint gives 1.02 to 1.06 and 1.04`, () => {
      const hint = (id) => text(page.match(new RegExp(`<p class="hint" id="${id}">([^<]*)</p>`))?.[1] ?? '');
      if (lang === 'en') {
        assert.match(hint('final-brix-hint'), /^Optional\. Leave it blank until the beer has fermented/);
        assert.match(hint('final-brix-hint'), /equal readings .* small ABV/);
        assert.equal(hint('correction-factor-hint'), 'Usually between 1.02 and 1.06. 1.04 is a common starting point.');
      } else {
        assert.match(hint('final-brix-hint'), /^ไม่ต้องใส่ก็ได้ ปล่อยว่างไว้จนกว่าเบียร์จะหมักเสร็จ/);
        assert.match(hint('correction-factor-hint'), /1\.02 ถึง 1\.06 ค่า 1\.04/);
      }
    });

    test(`${file}: the only live region is the hidden screen-reader line, #result-announce, polite, atomic and empty`, () => {
      const live = allTags.filter((t) => attr(t, 'aria-live') !== null || /\srole="(status|alert|log)"/.test(t));
      assert.equal(live.length, 1, `live regions: ${live.join(' ')}`);
      assert.equal(attr(live[0], 'id'), 'result-announce');
      assert.equal(attr(live[0], 'aria-live'), 'polite');
      assert.equal(attr(live[0], 'aria-atomic'), 'true');
      assert.deepEqual((attr(live[0], 'class') ?? '').split(/\s+/), ['visually-hidden']);
      assert.doesNotMatch(live[0], /\shidden(\s|>|=)/, 'not hidden from screen readers');
      assert.ok(page.includes(`${live[0]}</div>`), 'starts empty, so opening the page reads nothing out');
    });

    test(`${file}: the prompt and the figures sit in #result before the screen-reader line; OG first, then FG, ABV and attenuation, which start hidden`, () => {
      for (const id of ['result-prompt', 'result-values']) {
        assert.ok(results.includes(`id="${id}"`), `#${id} in the results section`);
        assert.match(byId(id), /\shidden(\s|>|=)/, `#${id} starts hidden`);
        assert.ok(results.indexOf(`id="${id}"`) < results.indexOf('id="result-announce"'), `#${id} comes before the screen-reader line`);
      }
      assert.equal(attr(byId('result'), 'aria-live'), null, '#result is not a live region');
      const figures = results.match(/<div class="card card--dark" id="result-values" hidden>[\s\S]*?<\/div>/)?.[0] ?? '';
      const rows = [...figures.matchAll(/<p class="result" id="([^"]+)"( hidden)?>/g)].map((m) => [m[1], Boolean(m[2])]);
      assert.deepEqual(rows, [['result-og', false], ['result-fg', true], ['result-abv', true], ['result-attenuation', true]]);
      assert.equal((figures.match(/class="result__value"/g) ?? []).length, 4, 'four big figures');
      for (const id of ['og-value', 'fg-value', 'abv-percent', 'attenuation-percent']) assert.ok(figures.includes(`id="${id}"`), `#${id}`);
      const units = [...figures.matchAll(/<span class="result__unit" aria-hidden="true">([^<]*)<\/span>/g)].map((m) => m[1]);
      assert.deepEqual(units, ['%', '%'], 'gravities have no unit; ABV and attenuation are percent');
    });

    test(`${file}: the notes say the final reading is corrected for alcohol and what the correction factor does`, () => {
      const notes = [...results.matchAll(/<p class="small muted">([^<]*)<\/p>/g)].map((m) => m[1]);
      assert.equal(notes.length, 2);
      if (lang === 'en') {
        assert.match(notes[0], /^The final reading is corrected for alcohol from both readings/);
        assert.match(notes[1], /The correction factor makes up the difference: each Brix reading is divided by it\.$/);
        assert.match(text(main), /After fermentation the alcohol throws the reading off, so the final reading needs a correction/);
      } else {
        assert.match(notes[0], /หักผลของแอลกอฮอล์/);
        assert.match(notes[1], /หารด้วยค่านี้$/);
      }
    });

    test(`${file}: links back to the ABV calculator in the same language, in the intro, hidden in print`, () => {
      assert.deepEqual(links(main).map((l) => l.href), ['abv.html']);
      const line = main.match(/<p class="no-print">([^<]*<a href="abv\.html">[^<]*<\/a>[^<]*)<\/p>/)?.[1];
      assert.ok(line, 'the link sits in its own no-print paragraph');
      assert.equal(text(line), lang === 'en' ? 'Using a hydrometer? The ABV calculator takes gravity readings.' : 'ถ้าวัดด้วยไฮโดรมิเตอร์ เครื่องคำนวณ ABV ใช้ค่าความถ่วงจำเพาะได้เลย');
      assert.ok(main.indexOf('href="abv.html"') < main.indexOf('<div class="grid">'), 'before the form');
    });

    test(`${file}: has no settings link, print card or share buttons, and no form (not in T33)`, () => {
      for (const id of ['share', 'copy-link', 'print-card', 'bottling-card', 'lang-switch']) assert.equal(byId(id), undefined, `#${id}`);
      assert.doesNotMatch(page, /<button\b/i);
      assert.doesNotMatch(page, /<form\b/i);
    });
  }

  for (const [file, lang] of [['abv.html', 'en'], ['th/abv.html', 'th']]) {
    test(`${file}: one short line links to the refractometer calculator in the same language, hidden in print (T33)`, () => {
      const html = read(join(DOCS, file));
      const main = section(html, 'main') ?? '';
      assert.deepEqual(links(main).map((l) => l.href), ['refractometer.html'], 'the only link in the ABV page\'s main');
      const line = main.match(/<p class="no-print">([^<]*<a href="refractometer\.html">[^<]*<\/a>[^<]*)<\/p>/)?.[1];
      assert.ok(line, 'the link sits in its own no-print paragraph');
      assert.equal(text(line), lang === 'en'
        ? 'Using a refractometer? The refractometer calculator converts Brix and corrects the final reading.'
        : 'ถ้าวัดด้วยรีแฟรกโตมิเตอร์ เครื่องคำนวณรีแฟรกโตมิเตอร์ จะแปลงค่าบริกซ์ และปรับแก้ค่าที่วัดหลังหมักให้');
      assert.ok(main.indexOf('href="refractometer.html"') < main.indexOf('<div class="grid">'), 'in the intro, before the form');
      assert.ok(existsSync(join(DOCS, dirname(file), 'refractometer.html')));
    });
  }
});

// ==========================================================================
// Shared stylesheet
// ==========================================================================

describe('badge file', () => {
  const svg = read(BADGE_PATH);

  test('the badge SVG has no script elements', () => {
    assert.doesNotMatch(svg, /<script\b/i);
  });

  test('the badge SVG has no foreignObject', () => {
    assert.doesNotMatch(svg, /<foreignObject\b/i);
  });

  test('the badge SVG has no event-handler attributes', () => {
    const offenders = tags(svg).filter((t) => /\son[a-z]+\s*=/i.test(t));
    assert.deepEqual(offenders, []);
  });

  test('the badge SVG references nothing outside itself', () => {
    for (const t of tags(svg)) {
      for (const a of ['href', 'xlink:href', 'src']) {
        const v = attr(t, a);
        if (v !== null) assert.ok(v.startsWith('#'), `${a}="${v}" in ${t.slice(0, 60)}`);
      }
    }
    for (const [, u] of svg.matchAll(/url\(\s*["']?([^"')]*)/gi)) assert.ok(u.startsWith('#'), `url(${u})`);
    assert.doesNotMatch(svg, /@import/i, '@import');
    assert.doesNotMatch(svg, /<image\b/i, '<image>');
    const withoutNamespaces = svg.replace(/\sxmlns(:\w+)?\s*=\s*["'][^"']*["']/g, '');
    assert.doesNotMatch(withoutNamespaces, /(https?:|data:|javascript:)/i);
  });

  test('the served badge is the source file from brand/logo, unchanged', () => {
    assert.equal(svg, read(BADGE_SOURCE_PATH));
  });
});

describe('retired bottle-cap brand', () => {
  test('cap.svg is gone from docs/assets', () => {
    assert.ok(!existsSync(join(DOCS, 'assets', 'cap.svg')));
  });

  test('no retired brand colour appears anywhere in docs/', () => {
    const found = [];
    for (const f of docsTextFiles) {
      const body = read(join(DOCS, f)).toUpperCase();
      for (const hex of RETIRED_HEXES) if (body.includes(hex)) found.push(`${hex} in docs/${f}`);
    }
    assert.deepEqual(found, []);
  });

  test('no page or stylesheet refers to cap.svg or the old copper, steel and paper tokens', () => {
    const found = [];
    for (const f of docsTextFiles) {
      for (const m of read(join(DOCS, f)).matchAll(/cap\.svg|--(copper|steel|paper)(?![\w])|--paper-border|logo__(mark|nation)/gi)) {
        found.push(`${m[0]} in docs/${f}`);
      }
    }
    assert.deepEqual(found, []);
  });
});

describe('site.css: badge colours', () => {
  test('defines the eight badge colours exactly as in CLAUDE.md', () => {
    for (const [name, hex] of Object.entries(BRAND)) {
      assert.equal(token(name).toUpperCase(), hex, `--${name}`);
    }
  });

  test('uses only badge palette colours', () => {
    const palette = new Set(Object.values(BRAND));
    const hexes = (cssNoComments.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).map((h) => h.toUpperCase());
    for (const h of hexes) assert.ok(palette.has(h), `off-brand colour ${h}`);
    assert.doesNotMatch(cssNoComments, /\b(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color)\(/i, 'colours should come from the badge tokens');
  });

  test('uses no named colours such as white, black, navy or teal', () => {
    // Words allowed in colour-bearing declarations; anything else is a named colour.
    const allowed = new Set([
      'transparent', 'currentcolor', 'inherit', 'initial', 'unset', 'revert', 'none', 'auto',
      'solid', 'dashed', 'dotted', 'double', 'underline', 'var', 'calc', 'linear-gradient', 'deg',
      'light', 'dark', 'normal',
    ]);
    const colourProps = /^(color|background(-color|-image)?|border(-(top|right|bottom|left))?(-color)?|outline(-color)?|text-decoration(-color)?|accent-color|caret-color|fill|stroke|box-shadow|column-rule|color-scheme)$/;
    const offenders = [];
    for (const r of cssRules) {
      for (const [prop, value] of Object.entries(r.decls)) {
        if (!colourProps.test(prop)) continue;
        const words = value.replace(/var\([^)]*\)|#[0-9a-fA-F]+\b/g, ' ').match(/[a-z][a-z-]*/gi) ?? [];
        for (const w of words) {
          if (!allowed.has(w.toLowerCase()) && !/^(px|rem|em|%)$/.test(w)) offenders.push(`${r.selectors.join(', ')} { ${prop}: ${value} }`);
        }
      }
    }
    assert.deepEqual([...new Set(offenders)], []);
  });

  test('every var() in site.css refers to a defined custom property', () => {
    const defined = new Set([...cssNoComments.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    const missing = [...cssNoComments.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]).filter((n) => !defined.has(n));
    assert.deepEqual([...new Set(missing)], []);
  });

  test('the page background is white and body text is navy', () => {
    const body = ruleFor('body');
    assert.ok(usesToken(body.decls.background ?? body.decls['background-color'], 'white'), `body background: ${body.decls.background}`);
    assert.ok(usesToken(body.decls.color, 'navy'), `body color: ${body.decls.color}`);
  });

  test('cards are pale blue with a line-coloured border', () => {
    const card = ruleFor('.card');
    assert.ok(usesToken(card.decls.background ?? card.decls['background-color'], 'pale'), `.card background: ${card.decls.background}`);
    assert.ok(usesToken(card.decls.border, 'line'), `.card border: ${card.decls.border}`);
  });

  test('the footer is navy with sky links', () => {
    const footer = ruleFor('.site-footer');
    assert.ok(usesToken(footer.decls.background ?? footer.decls['background-color'], 'navy'), `.site-footer background: ${footer.decls.background}`);
    assert.ok(usesToken(ruleFor('.site-footer a')?.decls.color, 'sky'), '.site-footer a is sky');
  });

  test('the result card is navy with sky labels and white numbers', () => {
    const dark = ruleFor('.card--dark');
    assert.ok(usesToken(dark.decls.background ?? dark.decls['background-color'], 'navy'), `.card--dark background: ${dark.decls.background}`);
    assert.ok(usesToken(dark.decls.color, 'white'), `.card--dark color: ${dark.decls.color}`);
    assert.ok(usesToken(ruleFor('.card--dark .result__label')?.decls.color, 'sky'), '.card--dark .result__label is sky');
    // The numbers inherit white from .card--dark: .result__value must not set its own colour.
    assert.equal(ruleFor('.result__value')?.decls.color, undefined, '.result__value sets no colour of its own');
  });
});

describe('site.css: the badge in the header', () => {
  const img = ruleFor('.logo img');

  test('the badge is sized by height with an automatic width, so it never stretches', () => {
    assert.ok(img, '.logo img rule present');
    assert.ok(img.decls.height, '.logo img sets a height');
    assert.equal(img.decls.width, 'auto');
    for (const r of cssRules.filter((x) => x.selectors.includes('.logo img'))) {
      assert.ok(r.decls.width === undefined || r.decls.width === 'auto', `${r.media || 'base'} sets width ${r.decls.width}`);
      assert.ok(!r.decls['object-fit'] || r.decls['object-fit'] === 'contain', `object-fit ${r.decls['object-fit']}`);
    }
  });

  test('the badge has no max-width cap that could squash it on a narrow screen', () => {
    // The global img { max-width: 100% } plus a fixed height would distort the badge.
    assert.equal(img.decls['max-width'], 'none');
  });

  test('the badge is 4rem tall on phones and 5rem from 40em', () => {
    const base = screenRules.find((r) => !r.media && r.selectors.includes(':root'));
    const wide = screenRules.find((r) => /min-width:\s*40em/.test(r.media) && r.selectors.includes(':root'));
    assert.ok(usesToken(img.decls.height, 'badge-height'), `.logo img height: ${img.decls.height}`);
    assert.equal(base.decls['--badge-height'], '4rem');
    assert.equal(wide?.decls['--badge-height'], '5rem');
  });

  test('the header keeps clear space of a quarter of the badge height on every side', () => {
    const base = screenRules.find((r) => !r.media && r.selectors.includes(':root'));
    const wide = screenRules.find((r) => /min-width:\s*40em/.test(r.media) && r.selectors.includes(':root'));
    assert.match(base.decls['--badge-clear'], /^calc\(\s*var\(--badge-height\)\s*\/\s*4\s*\)$/);
    const inner = ruleFor('.site-header__inner');
    assert.ok(usesToken(inner.decls['padding-block'], 'badge-clear'), `padding-block: ${inner.decls['padding-block']}`);
    assert.ok(usesToken(inner.decls.gap, 'badge-clear'), `gap: ${inner.decls.gap}`);
    // Left and right: the container gutter must be at least the clear space.
    for (const [label, root] of [['phones', base], ['from 40em', wide]]) {
      const height = remOf(root.decls['--badge-height'] ?? base.decls['--badge-height']);
      const gutter = remOf(root.decls['--gutter'] ?? base.decls['--gutter']);
      assert.ok(gutter >= height / 4, `${label}: gutter ${gutter}rem < clear space ${height / 4}rem`);
    }
  });
});

describe('site.css: text contrast meets WCAG AA', () => {
  const pairs = [
    ['navy text on white', 'navy', 'white'],
    ['navy text on pale blue', 'navy', 'pale'],
    ['muted text on white', 'muted', 'white'],
    ['muted text on pale blue', 'muted', 'pale'],
    ['deep-teal links on white', 'teal-deep', 'white'],
    ['deep-teal links on pale blue', 'teal-deep', 'pale'],
    ['white text on navy', 'white', 'navy'],
    ['sky links and labels on navy', 'sky', 'navy'],
    ['pale-blue text on navy', 'pale', 'navy'],
    ['white text on deep teal (button hover, selection)', 'white', 'teal-deep'],
  ];
  for (const [label, fg, bg] of pairs) {
    test(`${label} is at least 4.5:1`, () => {
      const r = contrast(token(fg), token(bg));
      assert.ok(r >= 4.5, `${label}: ${r.toFixed(2)}:1`);
    });
  }

  test('hop teal on white is at least 3:1, enough for text 24 px or larger', () => {
    const r = contrast(token('teal'), token('white'));
    assert.ok(r >= 3, `hop teal on white: ${r.toFixed(2)}:1`);
  });
});

describe('site.css: colour roles from CLAUDE.md', () => {
  test('navy areas are found in site.css (footer and result card)', () => {
    assert.ok(navyAreas.includes('.site-footer'), `navy areas: ${navyAreas.join(', ')}`);
    assert.ok(navyAreas.includes('.card--dark'), `navy areas: ${navyAreas.join(', ')}`);
  });

  test('sky is text only inside navy areas, never on white or pale', () => {
    const offenders = textSelectors('sky').filter(({ s }) => !insideArea(s, navyAreas)).map(({ s }) => s);
    assert.deepEqual(offenders, [], `navy areas: ${navyAreas.join(', ')}`);
  });

  test('pale blue is text only inside navy areas', () => {
    const offenders = textSelectors('pale').filter(({ s }) => !insideArea(s, navyAreas)).map(({ s }) => s);
    assert.deepEqual(offenders, []);
  });

  test('white text sits only on navy or deep teal', () => {
    const offenders = textSelectors('white')
      .filter(({ s, rule }) => {
        const bg = rule.decls.background ?? rule.decls['background-color'];
        return !insideArea(s, navyAreas) && !usesToken(bg, 'navy') && !usesToken(bg, 'teal-deep');
      })
      .map(({ s }) => s);
    assert.deepEqual(offenders, []);
  });

  test('hop teal is text only at 24 px or larger', () => {
    const offenders = textSelectors('teal')
      .filter(({ rule }) => !(fontSizePx(rule) >= 24))
      .map(({ s, rule }) => `${s} (font-size ${rule.decls['font-size'] ?? 'inherited'})`);
    assert.deepEqual(offenders, []);
  });

  test('the line colour is never used for text', () => {
    assert.deepEqual(textSelectors('line').map(({ s }) => s), []);
  });
});

describe('site.css: focus rings are at least 3:1 against their background', () => {
  const ringColour = (selector) => {
    const r = ruleFor(selector);
    assert.ok(r, `${selector} rule present`);
    const c = resolveColour(r.decls['outline-color'] ?? r.decls.outline);
    assert.ok(c, `${selector} sets an outline colour`);
    return c;
  };

  test('the default focus ring is at least 3:1 on white and on pale blue', () => {
    const c = ringColour(':focus-visible');
    for (const bg of ['white', 'pale']) {
      const r = contrast(c, token(bg));
      assert.ok(r >= 3, `${c} on ${bg}: ${r.toFixed(2)}:1`);
    }
  });

  test('form-control focus rings are at least 3:1 on white and on pale blue', () => {
    const c = ringColour('input[type="text"]:focus-visible');
    for (const bg of ['white', 'pale']) {
      const r = contrast(c, token(bg));
      assert.ok(r >= 3, `${c} on ${bg}: ${r.toFixed(2)}:1`);
    }
  });

  test('focus rings in the navy footer and the navy result card are at least 3:1 on navy', () => {
    for (const sel of ['.site-footer :focus-visible', '.card--dark :focus-visible']) {
      const c = ringColour(sel);
      const r = contrast(c, token('navy'));
      assert.ok(r >= 3, `${sel}: ${c} on navy ${r.toFixed(2)}:1`);
    }
  });
});

describe('site.css: loads nothing from other sites', () => {
  test('the only outside URL is the Google Fonts preview import', () => {
    const urls = [
      ...[...cssNoComments.matchAll(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)/g)].map((m) => m[1]),
      ...[...cssNoComments.matchAll(/url\(\s*["']?([^"')]+)/g)].map((m) => m[1]),
    ].filter(isExternal);
    for (const u of urls) assert.ok(u.startsWith(`${GOOGLE_FONTS_CSS}/`), `outside URL ${u}`);
  });

  test('uses Manrope first in the font stack', () => {
    assert.match(cssNoComments, /--font:\s*"Manrope"/);
  });
});

describe('site.css: font weights (CLAUDE.md, Brand; T5, T7)', () => {
  const root = screenRules.find((r) => !r.media && r.selectors.includes(':root'));
  // A font-weight value as a number, following var(--weight-...) tokens.
  const weightOf = (value) => {
    const v = (value ?? '').match(/^var\(\s*(--[\w-]+)\s*\)$/);
    return Number(v ? root.decls[v[1]] : value);
  };
  const weightRules = screenRules.filter((r) => r.decls['font-weight'] !== undefined);
  // Every tag that carries a class, on every page.
  const tagsWithClass = (cls) =>
    pages.flatMap((p) => tags(read(join(DOCS, p))))
      .filter((t) => (attr(t, 'class') ?? '').split(/\s+/).includes(cls))
      .map((t) => t.match(/^<([a-z0-9]+)/i)[1].toLowerCase());

  test('every font-weight in site.css is 500, 600 or 800', () => {
    for (const r of weightRules) {
      assert.ok([500, 600, 800].includes(weightOf(r.decls['font-weight'])), `${r.selectors.join(', ')} { font-weight: ${r.decls['font-weight']} }`);
    }
  });

  // CLAUDE.md (Brand): 800 for headlines, 500 and 600 for everything else.
  // Two exceptions also use 800 (Toon, Sat 28 Nov): the calculator's result
  // figures and the footer tagline. T22 switched this test on.
  const EXTRABOLD_EXCEPTIONS = ['result__value', 'site-footer__tagline'];
  const lastCompound = (selector) => selector.split(/[\s>+~]+/).filter(Boolean).at(-1);
  const classesOf = (compound) => [...compound.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
  const extraBoldSelectors = () =>
    weightRules.filter((x) => weightOf(x.decls['font-weight']) === 800).flatMap((r) => r.selectors);

  test('only headlines (h1, h2, h3), the result figures and the footer tagline use ExtraBold (800)', () => {
    const offenders = [];
    for (const s of extraBoldSelectors()) {
      const last = lastCompound(s);
      const tag = last.match(/^[a-z][a-z0-9]*/i)?.[0]?.toLowerCase();
      const classes = classesOf(last);
      if (!tag && classes.length === 1 && EXTRABOLD_EXCEPTIONS.includes(classes[0])) continue;
      const onTags = tag ? [tag] : classes.flatMap(tagsWithClass);
      const notHeadings = [...new Set(onTags.filter((t) => !/^h[1-3]$/.test(t)))];
      if (notHeadings.length) offenders.push(`${s} (on ${notHeadings.join(', ')})`);
    }
    assert.deepEqual(offenders, []);
  });

  test('the two ExtraBold exceptions are exactly the result figures and the footer tagline, and both are in use', () => {
    // Exceptions set in 800 in site.css: one-class selectors on tags that are not headings.
    const exceptions = new Set();
    for (const s of extraBoldSelectors()) {
      const last = lastCompound(s);
      const classes = classesOf(last);
      if (/^[a-z]/i.test(last) || classes.length !== 1) continue;
      if (tagsWithClass(classes[0]).some((t) => !/^h[1-3]$/.test(t))) exceptions.add(classes[0]);
    }
    assert.deepEqual([...exceptions].sort(), [...EXTRABOLD_EXCEPTIONS].sort());
    // The figures are on the calculator pages (priming, ABV, keg (T32) and
    // refractometer (T33)), the tagline on every page.
    for (const p of pages) {
      const classes = tags(read(join(DOCS, p))).flatMap((t) => (attr(t, 'class') ?? '').split(/\s+/));
      assert.ok(classes.includes('site-footer__tagline'), `${p} has the footer tagline`);
      if (/(^|\/)(calculator|abv|keg|refractometer)\.html$/.test(p)) assert.ok(classes.includes('result__value'), `${p} has the result figures`);
    }
  });
});

describe('fonts', () => {
  test(
    'Manrope is self-hosted in docs/fonts with its licence',
    { todo: 'Google Fonts fallback is allowed on the preview; must be self-hosted before gate G3' },
    () => {
      const dir = join(DOCS, 'fonts');
      assert.ok(existsSync(dir), 'docs/fonts exists');
      const files = readdirSync(dir);
      assert.ok(files.some((f) => /^Manrope.*\.woff2$/i.test(f)), 'Manrope .woff2 files present');
      assert.ok(files.some((f) => /^(OFL|LICEN[CS]E)/i.test(f)), 'licence file present');
      assert.ok(!cssNoComments.includes(GOOGLE_FONTS_CSS), 'Google Fonts @import removed');
    },
  );
});
