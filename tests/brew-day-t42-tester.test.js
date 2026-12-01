// T42 tester checks (Tue 1 Dec): the brew day sheet asks how you brew
// (docs/brew-day.html, docs/th/brew-day.html, docs/js/brew-day-page.js,
// the brew-day rules in docs/css/site.css).
//
// These add to the builder's tests in brew-day-t42.test.js. They are
// written from the ticket's done-when, not from SETUPS, so a change to
// SETUPS that drops or moves a step shows here. The page script runs on a
// small stand-in DOM built from the real HTML of both pages; a few
// screen-layout rules from site.css are matched against it with a small
// selector matcher (enough for the sheet's rules; it fails loudly on a
// selector it doesn't know, rather than guessing).
//
// Checked in Chromium outside npm test, which has no browser (T42 tester
// report): each setup in both languages at 360 and 320 px (steps, labels,
// no sideways scroll), Tab order and arrow keys, the skip link, odd
// addresses, reload, the language switch, Back and Forward, storage and
// network, 56 printouts on 2 pages, the page without JavaScript, 150 and
// 200 % text against the page before T42, and contrast. Fallback fonts
// (Google Fonts is blocked in the test browser).
//
// Review 2 (Tue 1 Dec, after 2641663), in Chromium: the dividers of each
// setup (and none in the address) in both languages at 360 and 320 px, on
// a fresh load, after every switch (click, arrow keys, address) and
// without JavaScript; no lines in print, and 2 pages on A4 and Letter for
// each setup, blank and filled, with the print layout unchanged by the fix.
// Node's built-in runner only; no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { initPage, readSetupFragment } from '../docs/js/brew-day-page.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const LANGS = ['en', 'th'];
const PAGE = { en: read('docs/brew-day.html'), th: read('docs/th/brew-day.html') };
const CSS = read('docs/css/site.css').replace(/\/\*[\s\S]*?\*\//g, '');
const KEYS = ['biab', 'all-in-one', 'three-vessel', 'extract'];

// ==========================================================================
// What the ticket asks for, as tick box and text box ids
// ==========================================================================

const RESTS = ['rest-1-done', 'rest-2-done', 'rest-3-done', 'mash-out-done'];
const ADDITIONS = [1, 2, 3, 4, 5].map((n) => `addition-${n}-done`);
const AFTER_BOIL = ['step-chill', 'og-done', 'yeast-done', 'step-clean-up'];

// The done-when, step by step, then the boil, its additions and Into the
// fermenter, which stay for every setup.
const STEPS = {
  // heat the full volume to strike temp; bag in, mash in, stir; mash rests
  // (and mash out, as T35 had it); lift and drain the bag; pre-boil; boil.
  biab: ['biab-heat-done', 'step-biab-mash-in', ...RESTS, 'step-biab-lift', 'preboil-done',
    ...ADDITIONS, 'step-sanitise', ...AFTER_BOIL],
  // fill and heat to strike temp; malt pipe in, mash in, pump on; mash
  // rests; mash out; lift the malt pipe and sparge; pre-boil; boil.
  'all-in-one': ['all-in-one-heat-done', 'step-all-in-one-mash-in', ...RESTS, 'all-in-one-sparge-done', 'preboil-done',
    ...ADDITIONS, 'step-sanitise', ...AFTER_BOIL],
  // strike and sparge water in the HLT; mash in; mash rests (mash out);
  // recirculate until clear; sparge into the kettle; pre-boil; boil.
  'three-vessel': ['three-vessel-heat-done', 'step-mash-in', ...RESTS, 'step-recirculate', 'three-vessel-sparge-done', 'preboil-done',
    ...ADDITIONS, 'step-sanitise', ...AFTER_BOIL],
  // heat water and steep (temp, time); lift out the grain; boil and add
  // extract off the heat; boil; top up to batch volume (before the OG).
  extract: ['extract-steep-done', 'step-extract-lift', 'step-extract-add',
    ...ADDITIONS, 'step-sanitise', 'step-chill', 'extract-top-up-done', 'og-done', 'yeast-done', 'step-clean-up'],
};

const BATCH_BOXES = ['recipe', 'brew-date', 'batch-size'];
const REST_BOXES = ['rest-1-temp', 'rest-1-time', 'rest-2-temp', 'rest-2-time', 'rest-3-temp', 'rest-3-time', 'mash-out-temp', 'mash-out-time'];
const BOIL_BOXES = ['boil-length', ...[1, 2, 3, 4, 5].flatMap((n) => [`addition-${n}-name`, `addition-${n}-grams`, `addition-${n}-time`])];
const FERMENTER_BOXES = ['og', 'og-temp-c', 'yeast', 'pitch-temp-c'];

// The text boxes each setup shows, in page order, the notes last.
const BOXES = {
  biab: [...BATCH_BOXES, 'biab-water', 'biab-strike-temp', ...REST_BOXES, 'preboil-volume', 'preboil-gravity',
    ...BOIL_BOXES, ...FERMENTER_BOXES, 'notes'],
  'all-in-one': [...BATCH_BOXES, 'all-in-one-water', 'all-in-one-strike-temp', ...REST_BOXES,
    'all-in-one-sparge-water', 'all-in-one-sparge-temp', 'preboil-volume', 'preboil-gravity',
    ...BOIL_BOXES, ...FERMENTER_BOXES, 'notes'],
  'three-vessel': [...BATCH_BOXES, 'three-vessel-water', 'three-vessel-strike-temp', ...REST_BOXES,
    'three-vessel-sparge-water', 'three-vessel-sparge-temp', 'preboil-volume', 'preboil-gravity',
    ...BOIL_BOXES, ...FERMENTER_BOXES, 'notes'],
  extract: [...BATCH_BOXES, 'extract-steep-temp', 'extract-steep-time',
    ...BOIL_BOXES, 'extract-top-up-water', ...FERMENTER_BOXES, 'notes'],
};

// ==========================================================================
// A small DOM, built from the real page
// ==========================================================================

class El {
  constructor(tag, attrs, parent) {
    this.tag = tag;
    this.attrs = attrs;
    this.parent = parent;
    this.childNodes = [];
    this.listeners = {};
    this.checked = 'checked' in attrs;
    this.value = tag === 'input' && attrs.type === 'radio' ? attrs.value : '';
  }

  // hidden reflects the attribute, as in a browser, so CSS [hidden] sees it.
  get hidden() { return 'hidden' in this.attrs; }
  set hidden(v) {
    if (v) this.attrs.hidden = '';
    else delete this.attrs.hidden;
  }

  get id() { return this.attrs.id ?? ''; }
  get type() { return this.tag === 'textarea' ? 'textarea' : (this.attrs.type ?? ''); }
  get classes() { return (this.attrs.class ?? '').split(/\s+/).filter(Boolean); }
  get children() { return this.childNodes.filter((n) => n instanceof El); }
  get previousElementSibling() {
    if (!(this.parent instanceof El)) return null;
    const kids = this.parent.children;
    return kids[kids.indexOf(this) - 1] ?? null;
  }
  get textContent() { return this.childNodes.map((n) => (n instanceof El ? n.textContent : n.text)).join(''); }
  set textContent(v) { this.childNodes = [{ text: String(v) }]; }

  *walk() {
    for (const n of this.children) {
      yield n;
      yield* n.walk();
    }
  }

  querySelectorAll(selector) { return [...this.walk()].filter((n) => matches(n, selector)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  closest(selector) {
    for (let n = this; n instanceof El; n = n.parent) if (matches(n, selector)) return n;
    return null;
  }

  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  dispatch(type) {
    for (let n = this; n instanceof El; n = n.parent) for (const fn of n.listeners[type] ?? []) fn({ target: this });
  }

  /** On screen and on paper: neither it nor anything around it is hidden. */
  get shown() {
    for (let n = this; n instanceof El; n = n.parent) if (n.hidden) return false;
    return true;
  }
}

// --- selectors: compound (tag, .class, [attr], [attr="v"], :not(compound),
// :first-child) and the combinators " ", ">", "+" and "~". ---

function splitCompound(compound) {
  const parts = [];
  let i = 0;
  const tag = compound.match(/^(\*|[a-z][a-z0-9]*)/i);
  if (tag) {
    parts.push({ kind: 'tag', name: tag[1].toLowerCase() });
    i = tag[1].length;
  }
  while (i < compound.length) {
    const rest = compound.slice(i);
    let m;
    if ((m = rest.match(/^\.([\w-]+)/))) parts.push({ kind: 'class', name: m[1] });
    else if ((m = rest.match(/^\[([\w-]+)(?:="([^"]*)")?\]/))) parts.push({ kind: 'attr', name: m[1], value: m[2] });
    else if ((m = rest.match(/^:not\(([^()]+)\)/))) parts.push({ kind: 'not', inner: splitCompound(m[1].trim()) });
    else if ((m = rest.match(/^:first-child/))) parts.push({ kind: 'first-child' });
    else throw new Error(`the stand-in can't judge "${compound}"; check this rule in a browser`);
    i += m[0].length;
  }
  return parts;
}

function compoundMatches(el, parts) {
  return parts.every((p) => {
    if (p.kind === 'tag') return p.name === '*' || el.tag === p.name;
    if (p.kind === 'class') return el.classes.includes(p.name);
    if (p.kind === 'attr') return p.name in el.attrs && (p.value === undefined || el.attrs[p.name] === p.value);
    if (p.kind === 'not') return !compoundMatches(el, p.inner);
    if (p.kind === 'first-child') return el.previousElementSibling === null;
    return false;
  });
}

/** A selector as [compound, combinator, compound, ...], right to left. */
function parseSelector(selector) {
  const tokens = selector.trim().replace(/\s*([>+~])\s*/g, ' $1 ').split(/\s+/);
  const out = [];
  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    const t = tokens[i];
    if (['>', '+', '~'].includes(t)) out.push(t);
    else {
      if (out.length && typeof out.at(-1) !== 'string') out.push(' ');
      out.push(splitCompound(t));
    }
  }
  return out;
}

function matchFrom(el, chain, k) {
  if (!compoundMatches(el, chain[k])) return false;
  if (k === chain.length - 1) return true;
  const comb = chain[k + 1];
  if (comb === '>') return el.parent instanceof El && matchFrom(el.parent, chain, k + 2);
  if (comb === '+') return Boolean(el.previousElementSibling) && matchFrom(el.previousElementSibling, chain, k + 2);
  if (comb === '~') {
    for (let s = el.previousElementSibling; s; s = s.previousElementSibling) if (matchFrom(s, chain, k + 2)) return true;
    return false;
  }
  for (let a = el.parent; a instanceof El; a = a.parent) if (matchFrom(a, chain, k + 2)) return true;
  return false;
}

function matches(el, selector) {
  return selector.split(',').some((one) => matchFrom(el, parseSelector(one), 0));
}

/** Classes, attributes and pseudo-classes x 100, plus tags (no ids in the sheet's rules). */
function specificity(selector) {
  let b = 0;
  let c = 0;
  const count = (parts) => {
    for (const p of parts) {
      if (p.kind === 'tag' && p.name !== '*') c += 1;
      else if (p.kind === 'not') count(p.inner);
      else if (p.kind !== 'tag') b += 1;
    }
  };
  for (const x of parseSelector(selector)) if (typeof x !== 'string') count(x);
  return b * 100 + c;
}

const VOID = new Set(['meta', 'link', 'input', 'img', 'br', 'hr']);

function parse(html) {
  const root = new El('#document', {}, null);
  let at = root;
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-zA-Z][a-zA-Z0-9]*)\s*>|<([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^\s=>]+(?:="[^"]*")?)*)\s*>|([^<]+)/gi;
  for (const m of html.matchAll(re)) {
    if (m[1]) {
      let n = at;
      while (n !== root && n.tag !== m[1].toLowerCase()) n = n.parent;
      if (n !== root) at = n.parent;
    } else if (m[2]) {
      const attrs = {};
      for (const a of (m[3] ?? '').matchAll(/([^\s=]+)(?:="([^"]*)")?/g)) attrs[a[1]] = a[2] ?? '';
      const el = new El(m[2].toLowerCase(), attrs, at);
      at.childNodes.push(el);
      if (!VOID.has(el.tag)) at = el;
    } else if (m[4]) {
      at.childNodes.push({ text: m[4] });
    }
  }
  return root;
}

/** The page with its window: the address, history and a brewer's actions. */
function openPage(lang, hash = '') {
  const root = parse(PAGE[lang]);
  const listeners = {};
  const win = {
    location: { hash },
    print() {},
    addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
    fire(type, event = {}) { for (const fn of listeners[type] ?? []) fn(event); },
  };
  const writes = [];
  win.history = {
    state: null,
    replaceState(state, title, url) {
      writes.push(url);
      win.location.hash = url;
    },
    pushState() { throw new Error('pushState adds a history entry'); },
  };
  const all = [...root.walk()];
  const doc = {
    readyState: 'interactive',
    defaultView: win,
    getElementById: (id) => all.find((n) => n.id === id) ?? null,
    querySelector: (s) => root.querySelector(s),
    querySelectorAll: (s) => root.querySelectorAll(s),
  };
  const $ = (id) => doc.getElementById(id);
  initPage(doc);
  return {
    root,
    win,
    $,
    writes,
    choose(key) {
      for (const k of KEYS) $(`setup-${k}`).checked = k === key;
      $(`setup-${key}`).dispatch('input');
      $(`setup-${key}`).dispatch('change');
    },
    type(id, value) {
      $(id).value = value;
      $(id).dispatch('input');
    },
    tick(id) {
      $(id).checked = !$(id).checked;
      $(id).dispatch('change');
    },
    goToHash(h) {
      win.location.hash = h;
      win.fire('hashchange');
    },
    shownTicks() {
      return $('sheet').querySelectorAll('input').filter((i) => i.type === 'checkbox' && i.shown).map((i) => i.id);
    },
    shownBoxes() {
      return $('sheet').querySelectorAll('input, textarea').filter((i) => (i.type === 'text' || i.type === 'textarea') && i.shown).map((i) => i.id);
    },
    fields() {
      return $('sheet').querySelectorAll('input, textarea').filter((i) => i.type !== 'radio');
    },
    chosen() { return KEYS.filter((k) => $(`setup-${k}`).checked); },
  };
}

// ==========================================================================
// site.css rules for the screen (any media but print), and for paper
// ==========================================================================

/** Every style rule in the sheet, with its @media (null outside one). */
function allRules(css) {
  const text = css.replace(/@import\s+url\([^)]*\)\s*;/g, '');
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
      const prelude = text.slice(i, open).trim();
      if (prelude.startsWith('@media')) walk(open + 1, j - 1, prelude.slice(6).trim());
      else if (!prelude.startsWith('@')) {
        const decls = {};
        for (const d of text.slice(open + 1, j - 1).split(';')) {
          const c = d.indexOf(':');
          if (c > 0) decls[d.slice(0, c).trim()] = d.slice(c + 1).trim();
        }
        rules.push({ order: rules.length, selectors: prelude.split(',').map((s) => s.trim().replace(/\s+/g, ' ')), decls, media });
      }
      i = j;
    }
  };
  walk(0, text.length, null);
  return rules;
}

const RULES = allRules(CSS);
// On screen: rules outside @media and in any @media but print. The sheet's
// only other @media are min-width and reduced motion, which set no borders.
const SCREEN = RULES.filter((r) => r.media === null || !/\bprint\b/.test(r.media));
// On paper: rules outside @media and in @media print.
const PRINT = RULES.filter((r) => r.media === null || r.media === 'print');

/**
 * The top border a row gets on screen (or with PRINT, on paper), by the
 * cascade: of the rules that set border-top (or border) on it, the most
 * specific, then the last. Only selectors that can reach a row are judged
 * (their last part names li, .log-row or *).
 */
function topBorder(row, rules = SCREEN) {
  let best = null;
  for (const r of rules) {
    for (const prop of ['border', 'border-top', 'border-block', 'border-block-start']) {
      if (!(prop in r.decls)) continue;
      for (const sel of r.selectors) {
        const last = sel.split(/\s*[\s>+~]\s*/).at(-1);
        if (!(last.includes('.log-row') || /^li\b/.test(last) || last.startsWith('*'))) continue;
        if (!matches(row, sel)) continue;
        const key = [specificity(sel), r.order, prop === 'border' ? 0 : 1];
        if (!best || key[0] > best.key[0] || (key[0] === best.key[0] && (key[1] > best.key[1] || (key[1] === best.key[1] && key[2] > best.key[2])))) {
          best = { key, value: r.decls[prop], sel };
        }
      }
    }
  }
  if (!best || /^(0|none|0px)(\s+(0|none|0px))*$/.test(best.value)) return null;
  return best;
}

// ==========================================================================
// The steps and boxes each setup shows
// ==========================================================================

for (const lang of LANGS) {
  describe(`T42 tester, ${lang}: each setup shows the steps the ticket names`, () => {
    for (const key of KEYS) {
      test(`${key}: exactly the done-when steps, in brew-day order, each with its tick box, and nothing from another setup`, () => {
        const p = openPage(lang, `#setup=${key}`);
        assert.deepEqual(p.chosen(), [key]);
        assert.deepEqual(p.shownTicks(), STEPS[key]);
      });

      test(`${key}: exactly the temp, time and volume boxes its steps need, and no other setup's`, () => {
        const p = openPage(lang, `#setup=${key}`);
        assert.deepEqual(p.shownBoxes(), BOXES[key]);
      });
    }
  });
}

describe('T42 tester: the Thai page gives each setup step the same boxes, in the same units', () => {
  test('each box after a setup step has the matching Thai unit: L is ลิตร, °C stays °C, min is นาที', () => {
    const UNIT = { L: 'ลิตร', '°C': '°C', min: 'นาที' };
    const units = (html) => [...html.matchAll(/<input type="text" id="([^"]+)"[^>]*>\s*(?:<span class="log-field__unit" aria-hidden="true">([^<]+)<\/span>)?/g)]
      .map((m) => [m[1], m[2] ?? '']);
    const en = units(PAGE.en);
    const th = units(PAGE.th);
    assert.deepEqual(th.map(([id]) => id), en.map(([id]) => id));
    // The boxes of the setups' own steps: those not shown for every setup.
    const setupBoxes = new Set(Object.values(BOXES).flat().filter((id) => !KEYS.every((k) => BOXES[k].includes(id))));
    assert.ok(setupBoxes.has('biab-water') && setupBoxes.has('extract-steep-time') && setupBoxes.has('preboil-volume') && !setupBoxes.has('og'));
    en.forEach(([id, u], i) => {
      if (!setupBoxes.has(id)) return;
      assert.equal(th[i][1], u === '' ? '' : UNIT[u], `#${id}: ${u}`);
    });
  });
});

// ==========================================================================
// Switching setups
// ==========================================================================

for (const lang of LANGS) {
  describe(`T42 tester, ${lang}: switching setups`, () => {
    test('a tick on a setup\'s own step stays while another setup is chosen, hidden (so it doesn\'t print), and shows again on switching back', () => {
      const p = openPage(lang, '#setup=three-vessel');
      p.tick('step-recirculate');
      p.choose('all-in-one');
      assert.equal(p.$('step-recirculate').checked, true);
      assert.equal(p.$('step-recirculate').shown, false);
      p.choose('three-vessel');
      assert.equal(p.$('step-recirculate').checked, true);
      assert.equal(p.$('step-recirculate').shown, true);
    });

    test('a full round of picks changes no typed value and no tick, in any setup\'s boxes', () => {
      const p = openPage(lang);
      p.fields().forEach((f, i) => {
        if (f.type === 'checkbox') {
          if (i % 2) p.tick(f.id);
        } else p.type(f.id, `v${i}`);
      });
      const before = p.fields().map((f) => [f.id, f.value, f.checked]);
      for (const key of ['extract', 'three-vessel', 'all-in-one', 'biab', 'extract', 'biab']) p.choose(key);
      assert.deepEqual(p.fields().map((f) => [f.id, f.value, f.checked]), before);
    });
  });
}

// ==========================================================================
// A fresh load
// ==========================================================================

for (const lang of LANGS) {
  describe(`T42 tester, ${lang}: a fresh load`, () => {
    test('a figure the browser puts back in a hidden setup\'s box is cleared too, so it can\'t come back on switching', () => {
      const p = openPage(lang, '#setup=extract');
      // Put back by the browser, no events: Brew in a bag's box, hidden now.
      p.$('biab-strike-temp').value = '72';
      p.$('step-recirculate').checked = true;
      p.win.fire('pageshow', { persisted: false });
      p.choose('biab');
      assert.equal(p.$('biab-strike-temp').value, '');
      assert.equal(p.$('step-recirculate').checked, false);
    });
  });
}

// ==========================================================================
// The address
// ==========================================================================

for (const lang of LANGS) {
  describe(`T42 tester, ${lang}: the address`, () => {
    test('a fragment over 200 characters typed into the address bar keeps the current setup and puts it back in the address', () => {
      const p = openPage(lang, '#setup=extract');
      p.goToHash(`#setup=three-vessel&${'x'.repeat(300)}`);
      assert.deepEqual(p.chosen(), ['extract']);
      assert.equal(p.win.location.hash, '#setup=extract');
      assert.deepEqual(p.shownTicks(), STEPS.extract);
    });

    test('odd values typed into the address bar give Brew in a bag and only ever write setup=biab', () => {
      const p = openPage(lang, '#setup=all-in-one');
      for (const h of ['#setup=%3Cimg%20src=x%3E', '#setup=__proto__', '#setup=extract#x', '#setup=EXTRACT', '#setup=']) {
        p.choose('all-in-one');
        p.goToHash(h);
        assert.deepEqual(p.chosen(), ['biab'], h);
        assert.equal(p.win.location.hash, '#setup=biab', h);
      }
      assert.ok(p.writes.every((w) => /^#setup=(biab|all-in-one|three-vessel|extract)$/.test(w)), p.writes.join(' '));
    });
  });
}

test('T42 tester: a second # is not split off or decoded: #setup=extract#x is not extract', () => {
  assert.deepEqual(readSetupFragment('#setup=extract#x'), { found: true, setup: 'biab' });
});

// ==========================================================================
// The look of each setup's steps (site.css on screen and on paper)
// ==========================================================================

/**
 * What is wrong with the dividers of the parts that show: a line above the
 * first step that shows, or a step after it without the 1 px line. On
 * paper (rules = PRINT) no step has a line at all.
 */
function dividerProblems(root, rules = SCREEN) {
  const problems = [];
  const sheet = root.querySelector('[id="sheet"]');
  assert.ok(sheet, 'the page has #sheet');
  for (const list of sheet.querySelectorAll('.checklist').filter((ul) => ul.shown)) {
    list.children.filter((li) => li.shown).forEach((row, i) => {
      const id = row.querySelector('input')?.id ?? '?';
      const border = topBorder(row, rules);
      if (rules === PRINT || i === 0) {
        if (border) problems.push(`${id} has ${border.sel} { ${border.value} }`);
      } else if (!border || !/^1px solid var\(--line\)$/.test(border.value)) {
        problems.push(`${id} (step ${i + 1} that shows) has no 1px divider: ${border ? border.value : 'none'}`);
      }
    });
  }
  return problems;
}

for (const lang of LANGS) {
  describe(`T42 tester, ${lang}: the first step in each part`, () => {
    for (const key of KEYS) {
      // In Chromium (T42 tester, review 1): all-in-one and three-vessel
      // showed a 1 px divider (#D5DEE6) between the Mash heading and the
      // first step, because the hidden Brew in a bag rows before it still
      // counted for ".checklist > .log-row + .log-row". Fixed in 2641663
      // (".checklist > :not([hidden]) ~ .log-row"); confirmed in Chromium
      // in review 2.
      test(`${key}: the first step that shows in each part has no divider line above it, as in Brew in a bag`, () => {
        const p = openPage(lang, `#setup=${key}`);
        const lines = [];
        for (const list of p.$('sheet').querySelectorAll('.checklist').filter((ul) => ul.shown)) {
          const first = list.children.find((li) => li.shown);
          const border = topBorder(first);
          if (border) lines.push(`${first.querySelector('input').id}: ${border.sel} { ${border.value} }`);
        }
        assert.deepEqual(lines, []);
      });
    }
  });

  describe(`T42 tester, ${lang}: the steps after the first in each part`, () => {
    for (const key of ['', ...KEYS]) {
      const name = key || 'no setup in the address (Brew in a bag)';
      test(`${name}: every step that shows after the first in each part has the 1 px divider line above it`, () => {
        const p = openPage(lang, key ? `#setup=${key}` : '');
        assert.deepEqual(dividerProblems(p.root), []);
      });
    }
  });

  describe(`T42 tester, ${lang}: dividers after switching setups`, () => {
    test('after every switch from one setup to another, without a reload, no line shows above the first step of a part and every later step has one', () => {
      const p = openPage(lang);
      const problems = [];
      for (const from of KEYS) {
        for (const to of KEYS) {
          if (from === to) continue;
          p.choose(from);
          p.choose(to);
          for (const x of dividerProblems(p.root)) problems.push(`${from} -> ${to}: ${x}`);
        }
      }
      assert.deepEqual(problems, []);
    });
  });

  describe(`T42 tester, ${lang}: dividers without JavaScript`, () => {
    test('without JavaScript (Brew in a bag, as the HTML has it) no line shows above the first step of a part and every later step has one', () => {
      // The page as it arrives: no initPage, so only the HTML's own hidden attributes.
      const root = parse(PAGE[lang]);
      assert.deepEqual(dividerProblems(root), []);
    });
  });

  describe(`T42 tester, ${lang}: dividers on paper`, () => {
    for (const key of KEYS) {
      test(`${key}: in print no step has a divider line (the print rule still wins over the screen one)`, () => {
        const p = openPage(lang, `#setup=${key}`);
        assert.deepEqual(dividerProblems(p.root, PRINT), []);
      });
    }
  });

  describe(`T42 tester, ${lang}: what a checklist holds`, () => {
    // The divider rule ".checklist > :not([hidden]) ~ .log-row" counts any
    // child that shows, and the print rule ".checklist > .log-row +
    // .log-row" only rows. In Chromium (review 2) a non-row child first in a
    // list put a line above the first step, on screen and on paper.
    // (The batch and the boil length are div.log-row outside any checklist,
    // as in T35; neither divider rule reaches them.)
    test('every child of every checklist is a step row (li.log-row)', () => {
      const root = parse(PAGE[lang]);
      const lists = root.querySelectorAll('.checklist');
      assert.equal(lists.length, 4, 'Mash, Steep, Boil, Into the fermenter');
      const odd = lists.flatMap((ul) => ul.children).filter((k) => !(k.tag === 'li' && k.classes.includes('log-row')))
        .map((k) => `<${k.tag} class="${k.attrs.class ?? ''}">`);
      assert.deepEqual(odd, []);
    });
  });
}

test('T42 tester: no page but the brew day sheet uses .checklist or .log-row, so the divider rule reaches nothing else', () => {
  const pages = [];
  const walkDir = (dir) => {
    for (const name of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
      const rel = `${dir}/${name.name}`;
      if (name.isDirectory()) walkDir(rel);
      else if (name.name.endsWith('.html')) pages.push(rel);
    }
  };
  walkDir('docs');
  const users = pages.filter((p) => /class="[^"]*\b(checklist|log-row)\b/.test(read(p))).sort();
  assert.deepEqual(users, ['docs/brew-day.html', 'docs/th/brew-day.html']);
});

test('T42 tester: in print, Rest 1 keeps its Temp and Time column heads in every all-grain setup (no setup row before it repeats its boxes)', () => {
  // print: ".log-row--step + .log-row--step .log-row__fields label" hides the
  // heads of a rest row that follows another; Rest 1 must follow none.
  for (const lang of LANGS) {
    for (const key of ['biab', 'all-in-one', 'three-vessel']) {
      const p = openPage(lang, `#setup=${key}`);
      const rest1 = p.$('rest-1-done').closest('li');
      assert.equal(matches(rest1, '.log-row--step + .log-row--step'), false, `${lang} ${key}`);
      assert.equal(matches(p.$('rest-2-done').closest('li'), '.log-row--step + .log-row--step'), true, 'the rule still applies to Rest 2');
    }
  }
});
