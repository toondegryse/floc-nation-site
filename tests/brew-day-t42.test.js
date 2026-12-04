// Tests for T42: the brew day sheet asks how you brew (docs/brew-day.html,
// docs/th/brew-day.html, docs/js/brew-day-page.js, the brew-day rules in
// docs/css/site.css and the T42 part of THAI.md).
//
// A "How do you brew?" choice after The batch: Brew in a bag, All-in-one
// system, Three-vessel setup or Extract. The sheet shows that setup's steps
// before the boil, the printout names it, and the choice is kept in the
// address after the # (setup=biab), read strictly. Without JavaScript the
// sheet shows Brew in a bag and the choice stays hidden.
//
// The page script is run here on a small stand-in DOM built from the real
// HTML of both pages, so the checks follow the pages as they are. The
// screen at 360 and 320 px, the keyboard and the printed PDFs (each setup,
// blank and filled, A4 and Letter, both languages) were checked in Chromium
// outside npm test, which has no browser (see the T42 builder report).
// Node's built-in runner only; no packages.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SETUPS, SETUP_STEPS, DEFAULT_SETUP, SETUP_KEY, MAX_FRAGMENT_LENGTH, IDS,
  knownSetup, stepsFor, setupFragment, readSetupFragment, clearSheet, initPage,
} from '../docs/js/brew-day-page.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const LANGS = ['en', 'th'];
const FILE = { en: 'docs/brew-day.html', th: 'docs/th/brew-day.html' };
const PAGE = { en: read(FILE.en), th: read(FILE.th) };
const SCRIPT = read('docs/js/brew-day-page.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const CSS = read('docs/css/site.css').replace(/\/\*[\s\S]*?\*\//g, '');
const THAI_MD = read('THAI.md');
const THAI = /[฀-๿]/;

const KEYS = ['biab', 'all-in-one', 'three-vessel', 'extract'];
const LABEL = {
  en: { biab: 'Brew in a bag', 'all-in-one': 'All-in-one system (BrewZilla and similar)', 'three-vessel': 'Three-vessel setup', extract: 'Extract' },
  th: { biab: 'ต้มในถุงมอลต์ (BIAB)', 'all-in-one': 'เครื่องต้มแบบ all-in-one (BrewZilla และรุ่นที่คล้ายกัน)', 'three-vessel': 'ชุดต้มแบบสามหม้อ', extract: 'ต้มด้วยมอลต์สกัด (extract)' },
};

// ---------- small HTML helpers (the pages are hand-written) ----------

const tags = (html) => html.match(/<[a-zA-Z][^>]*>/g) ?? [];
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;
const hasAttr = (tag, name) => new RegExp(`\\s${name}(\\s|=|>)`).test(tag);
const plain = (fragment) => fragment.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const mainOf = (html) => html.match(/<main\b[\s\S]*<\/main>/)?.[0] ?? '';
const byId = (html, id) => tags(html).find((t) => attr(t, 'id') === id);

// ---------- a small DOM, built from the real page ----------

class El {
  constructor(tag, attrs, parent) {
    this.tag = tag;
    this.attrs = attrs;
    this.parent = parent;
    this.childNodes = [];
    this.listeners = {};
    this.hidden = 'hidden' in attrs;
    this.checked = 'checked' in attrs;
    this.value = attrs.value ?? '';
  }

  get id() { return this.attrs.id ?? ''; }
  get type() { return this.tag === 'textarea' ? 'textarea' : (this.attrs.type ?? ''); }
  get classes() { return (this.attrs.class ?? '').split(/\s+/).filter(Boolean); }
  get children() { return this.childNodes.filter((n) => n instanceof El); }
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
  /** Fires an event that bubbles up to the document, as input and change do. */
  dispatch(type, event = {}) {
    for (let n = this; n instanceof El; n = n.parent) for (const fn of n.listeners[type] ?? []) fn({ target: this, ...event });
  }

  /** Shown on screen and on paper: neither it nor anything around it is hidden. */
  get shown() {
    for (let n = this; n instanceof El; n = n.parent) if (n.hidden) return false;
    return true;
  }
}

function compoundMatches(el, compound) {
  const m = compound.match(/^([a-z0-9]*)((?:\.[\w-]+)*)((?:\[[\w-]+\])*)$/i);
  assert.ok(m, `the stand-in DOM doesn't know the selector "${compound}"`);
  if (m[1] && el.tag !== m[1]) return false;
  if (!m[2].split('.').filter(Boolean).every((c) => el.classes.includes(c))) return false;
  return [...m[3].matchAll(/\[([\w-]+)\]/g)].every((a) => a[1] in el.attrs);
}

function matches(el, selector) {
  return selector.split(',').some((one) => {
    const parts = one.trim().split(/\s+/);
    if (!compoundMatches(el, parts.at(-1))) return false;
    let i = parts.length - 2;
    for (let n = el.parent; i >= 0 && n instanceof El; n = n.parent) if (compoundMatches(n, parts[i])) i -= 1;
    return i < 0;
  });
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

/**
 * A page as a browser shows it: the document, a window with its address
 * (location.hash) and history, and a few things a brewer does.
 */
function openPage(lang, { hash = '', readyState = 'interactive', replaceState } = {}) {
  const root = parse(PAGE[lang]);
  const listeners = {};
  const win = {
    location: { hash },
    printed: 0,
    print() { this.printed += 1; },
    addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
    fire(type, event = {}) { for (const fn of listeners[type] ?? []) fn(event); },
  };
  const calls = [];
  win.history = {
    state: { kept: true },
    replaceState: replaceState ?? ((state, title, url) => {
      calls.push({ state, title, url });
      win.location.hash = url;
    }),
    pushState() { throw new Error('pushState: a new history entry'); },
  };
  const doc = {
    readyState,
    defaultView: win,
    getElementById: (id) => [...root.walk()].find((n) => n.id === id) ?? null,
    querySelector: (s) => root.querySelector(s),
    querySelectorAll: (s) => root.querySelectorAll(s),
  };
  const $ = (id) => doc.getElementById(id);
  return {
    doc,
    win,
    root,
    $,
    calls,
    /** Picks a setup: the browser checks its button, unchecks the others, then fires input and change. */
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
      $(id).checked = true;
      $(id).dispatch('input');
      $(id).dispatch('change');
    },
    /** A new fragment typed into the address bar, or Back to an older one. */
    goToHash(h) {
      win.location.hash = h;
      win.fire('hashchange');
    },
    /** The tick box ids of the steps that show, in page order. */
    shownSteps() {
      return $('sheet').querySelectorAll('input').filter((i) => i.type === 'checkbox' && i.shown).map((i) => i.id);
    },
    chosen() { return KEYS.filter((k) => $(`setup-${k}`).checked); },
    langLink() { return root.querySelector('.site-nav__lang a[hreflang]'); },
  };
}

// The steps that show for every setup, in page order (T35's boil and fermenter).
const SHARED = [
  ...[1, 2, 3, 4, 5].map((n) => `addition-${n}-done`), 'step-sanitise', 'step-chill', 'og-done', 'yeast-done', 'step-clean-up',
];

/** The tick box ids in page order, from the HTML. */
const checkboxOrder = (html) => tags(mainOf(html)).filter((t) => /type="checkbox"/.test(t)).map((t) => attr(t, 'id'));

/** What a setup shows, in page order: its own steps, then the shared ones, merged as the page has them. */
const expectedShown = (lang, key) => checkboxOrder(PAGE[lang]).filter((id) => SETUPS[key].includes(id) || SHARED.includes(id));

// ==========================================================================
// The setups and the address: the pure parts of brew-day-page.js
// ==========================================================================

describe('T42: SETUPS, the one table of setups and their steps', () => {
  test('four setups, in the order the page lists them, Brew in a bag first and the default', () => {
    assert.deepEqual(Object.keys(SETUPS), KEYS);
    assert.equal(DEFAULT_SETUP, 'biab');
    assert.equal(SETUP_KEY, 'setup');
  });

  test('the table can\'t be changed by mistake: frozen, lists too', () => {
    assert.ok(Object.isFrozen(SETUPS));
    for (const key of KEYS) assert.ok(Object.isFrozen(SETUPS[key]), key);
    assert.ok(Object.isFrozen(SETUP_STEPS));
  });

  test('SETUP_STEPS lists each step once, every setup\'s steps included', () => {
    assert.equal(new Set(SETUP_STEPS).size, SETUP_STEPS.length);
    for (const key of KEYS) for (const id of SETUPS[key]) assert.ok(SETUP_STEPS.includes(id), id);
    assert.equal(SETUP_STEPS.length, new Set(Object.values(SETUPS).flat()).size);
  });

  test('the three all-grain setups share the mash rests, the mash out and the pre-boil reading', () => {
    for (const key of ['biab', 'all-in-one', 'three-vessel']) {
      for (const id of ['rest-1-done', 'rest-2-done', 'rest-3-done', 'mash-out-done', 'preboil-done']) assert.ok(SETUPS[key].includes(id), `${key}: ${id}`);
    }
    for (const id of ['rest-1-done', 'mash-out-done', 'preboil-done']) assert.ok(!SETUPS.extract.includes(id), `extract: ${id}`);
  });

  test('the boil, its additions, chilling, the OG, the yeast and clean up are in no setup: they show for all', () => {
    for (const id of [...SHARED, 'boil-length']) assert.ok(!SETUP_STEPS.includes(id), id);
  });

  test('stepsFor() gives a setup\'s steps, and Brew in a bag\'s for anything else', () => {
    for (const key of KEYS) assert.equal(stepsFor(key), SETUPS[key]);
    for (const odd of ['', 'BIAB', 'extract ', 'all in one', '__proto__', 'constructor', 'toString', undefined, null, 3]) assert.equal(stepsFor(odd), SETUPS.biab, String(odd));
  });

  test('knownSetup() keeps a setup\'s key and turns anything else into biab', () => {
    for (const key of KEYS) assert.equal(knownSetup(key), key);
    for (const odd of ['', 'Biab', 'hasOwnProperty', '__proto__', {}, []]) assert.equal(knownSetup(odd), 'biab');
  });
});

describe('T42: the setup in the address after the #', () => {
  test('setupFragment() writes setup= and the key, and only a known key', () => {
    for (const key of KEYS) assert.equal(setupFragment(key), `setup=${key}`);
    assert.equal(setupFragment('bogus'), 'setup=biab');
    assert.equal(setupFragment('<script>'), 'setup=biab');
  });

  test('round trip: each setup comes back from its fragment, with or without the #', () => {
    for (const key of KEYS) {
      assert.deepEqual(readSetupFragment(`#${setupFragment(key)}`), { found: true, setup: key });
      assert.deepEqual(readSetupFragment(setupFragment(key)), { found: true, setup: key });
    }
  });

  test('no fragment, an empty one and the skip link (#main) are not a setup: Brew in a bag, found false', () => {
    for (const hash of [undefined, null, '', '#', '#main', 'main', '#setup2=extract', '#xsetup=extract', '#l=20&t=20']) {
      assert.deepEqual(readSetupFragment(hash), { found: false, setup: 'biab' }, String(hash));
    }
  });

  test('an unknown value falls back to Brew in a bag, and still counts as found (the page writes setup=biab back)', () => {
    for (const hash of ['#setup=', '#setup', '#setup=bogus', '#setup=BIAB', '#setup=Extract', '#setup= extract', '#setup=extract%20',
      '#setup=%65xtract', '#setup=extract=1', '#setup=<img src=x onerror=alert(1)>', '#setup=__proto__', '#setup=constructor', '#setup=toString']) {
      assert.deepEqual(readSetupFragment(hash), { found: true, setup: 'biab' }, hash);
    }
  });

  test('other keys are ignored; the setup next to them still counts, wherever it is', () => {
    assert.deepEqual(readSetupFragment('#main&setup=extract'), { found: true, setup: 'extract' });
    assert.deepEqual(readSetupFragment('#a=1&setup=three-vessel&b=2'), { found: true, setup: 'three-vessel' });
  });

  test('keys are exact: SETUP=, "setup " and %73etup are not the setup', () => {
    for (const hash of ['#SETUP=extract', '#Setup=extract', '#setup =extract', '#%73etup=extract']) {
      assert.deepEqual(readSetupFragment(hash), { found: false, setup: 'biab' }, hash);
    }
  });

  test('the key twice: the first one counts, even when it is unknown', () => {
    assert.deepEqual(readSetupFragment('#setup=extract&setup=biab'), { found: true, setup: 'extract' });
    assert.deepEqual(readSetupFragment('#setup=bogus&setup=extract'), { found: true, setup: 'biab' });
  });

  test(`a fragment over ${MAX_FRAGMENT_LENGTH} characters is ignored as a whole`, () => {
    const long = `#setup=extract&${'x'.repeat(MAX_FRAGMENT_LENGTH)}`;
    assert.deepEqual(readSetupFragment(long), { found: false, setup: 'biab' });
    assert.deepEqual(readSetupFragment(`#setup=extract&${'x'.repeat(MAX_FRAGMENT_LENGTH - 16)}`), { found: true, setup: 'extract' });
  });

  test('random fragments never throw and only give a setup the page has', () => {
    const chars = 'setup=&#%biaextrc-_<>"\' 0123456789ก';
    let seed = 42;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let i = 0; i < 2000; i += 1) {
      const hash = Array.from({ length: Math.floor(next() * 40) }, () => chars[Math.floor(next() * chars.length)]).join('');
      const out = readSetupFragment(hash);
      assert.ok(KEYS.includes(out.setup), hash);
      assert.equal(typeof out.found, 'boolean');
    }
  });
});

// ==========================================================================
// The pages: the choice, the steps and the table agree
// ==========================================================================

for (const lang of LANGS) {
  const html = PAGE[lang];
  const main = mainOf(html);
  const file = FILE[lang];

  describe(`T42, ${file}: the "How do you brew?" choice`, () => {
    const part = main.slice(main.indexOf('<div class="card card--accent sheet__part sheet__setup no-print"'), main.indexOf('</fieldset>') + '</fieldset>'.length);

    test('a part of its own, straight after The batch and before the Mash, hidden until the script shows it, and never printed', () => {
      assert.match(main, /<\/section>\s*<!--[\s\S]*?-->\s*<div class="card card--accent sheet__part sheet__setup no-print" id="setup-part" hidden>\s*<fieldset/);
      const at = main.indexOf('id="setup-part"');
      assert.ok(at > main.indexOf('id="batch-heading"') && at < main.indexOf('id="mash-heading"'));
    });

    test('radio buttons in a fieldset with a legend; the legend is the part\'s h2', () => {
      assert.match(part, /<fieldset aria-describedby="setup-hint">\s*<legend><h2 class="card__title" id="setup-heading">[^<]+<\/h2><\/legend>\s*<p class="hint" id="setup-hint">[^<]+<\/p>/);
      assert.equal(plain(part.match(/<h2[^>]*>([^<]+)<\/h2>/)[1]), lang === 'en' ? 'How do you brew?' : 'คุณต้มเบียร์แบบไหน');
    });

    test('one radio button per setup, in the order of SETUPS: id "setup-" and the key, value the key, one name, wrapped in its visible label', () => {
      const radios = [...part.matchAll(/<label class="choice">(<input [^>]*>) ([^<]+)<\/label>/g)];
      assert.deepEqual(radios.map((m) => attr(m[1], 'id')), KEYS.map((k) => `setup-${k}`));
      assert.deepEqual(radios.map((m) => attr(m[1], 'value')), KEYS);
      for (const [, input] of radios) {
        assert.equal(attr(input, 'type'), 'radio');
        assert.equal(attr(input, 'name'), 'setup');
        assert.equal(attr(input, 'autocomplete'), 'off', 'browsers don\'t put an old choice back');
        assert.ok(!hasAttr(input, 'tabindex') && !hasAttr(input, 'disabled') && !hasAttr(input, 'required'));
      }
      assert.deepEqual(radios.map((m) => m[2]), KEYS.map((k) => LABEL[lang][k]));
      assert.equal(tags(main).filter((t) => /type="radio"/.test(t)).length, 4, 'no other radio buttons');
    });

    test('Brew in a bag is chosen as the page opens, and only it', () => {
      assert.deepEqual(tags(main).filter((t) => /\schecked\b/.test(t)).map((t) => attr(t, 'id')), ['setup-biab']);
    });

    test('keyboard order: the batch, then the choice, then the steps (page order; no tabindex anywhere)', () => {
      const fields = tags(main).filter((t) => /^<(input|textarea)\b/.test(t)).map((t) => attr(t, 'id'));
      const firstRadio = fields.indexOf('setup-biab');
      assert.ok(firstRadio > fields.indexOf('batch-size'));
      assert.ok(firstRadio < fields.indexOf(checkboxOrder(html)[0]));
      assert.doesNotMatch(html, /\stabindex=/);
    });

    test('the printout names the setup in The batch: a print-only line with the default\'s own label, word for word', () => {
      const batch = main.slice(main.indexOf('id="batch-heading"'), main.indexOf('</section>'));
      const line = batch.match(/<p class="print-only sheet__setup-name" id="setup-print">([^<]+)<span id="setup-name">([^<]+)<\/span><\/p>/);
      assert.ok(line, 'the setup line is the last thing in The batch');
      assert.equal(line[1], lang === 'en' ? 'Setup: ' : 'วิธีต้ม: ');
      assert.equal(line[2], LABEL[lang].biab, 'without JavaScript the printout says Brew in a bag');
      assert.ok(!hasAttr(byId(html, 'setup-print'), 'hidden'), 'it prints without JavaScript too');
    });
  });

  describe(`T42, ${file}: each setup's steps are on the page, and the HTML shows Brew in a bag`, () => {
    test('every step in SETUPS is a tick box on the page, each in its own row', () => {
      for (const id of SETUP_STEPS) {
        const t = byId(html, id);
        assert.match(t ?? '', /^<input type="checkbox" id="/, id);
        const at = main.indexOf(`id="${id}"`);
        assert.ok(main.lastIndexOf('<li ', at) > main.lastIndexOf('</li>', at), `${id} sits in a row`);
      }
    });

    test('every row in Mash and Steep belongs to a setup (nothing there shows for no one)', () => {
      for (const p of ['mash', 'steep']) {
        const start = main.indexOf(`aria-labelledby="${p}-heading"`);
        const section = main.slice(start, main.indexOf('</section>', start));
        const ids = tags(section).filter((t) => /type="checkbox"/.test(t)).map((t) => attr(t, 'id'));
        assert.ok(ids.length > 0);
        for (const id of ids) assert.ok(SETUP_STEPS.includes(id), `${p}: ${id}`);
      }
    });

    test('each setup\'s steps in SETUPS are in page order, which is brew-day order', () => {
      const order = checkboxOrder(html);
      for (const key of KEYS) {
        const at = SETUPS[key].map((id) => order.indexOf(id));
        assert.deepEqual(at, [...at].sort((a, b) => a - b), key);
      }
    });

    test('as the HTML stands, a setup step\'s row is hidden exactly when Brew in a bag doesn\'t have it, so a page without JavaScript shows one whole setup', () => {
      for (const id of SETUP_STEPS) {
        const at = main.indexOf(`id="${id}"`);
        const li = main.slice(main.lastIndexOf('<li ', at), at).match(/^<li [^>]*>/)[0];
        assert.equal(hasAttr(li, 'hidden'), !SETUPS.biab.includes(id), id);
      }
      // And nothing else in the sheet starts hidden but Steep, the choice and the notes copy.
      const sheet = main.slice(main.indexOf('<div class="sheet" id="sheet">'), main.indexOf('<div class="no-print sheet__actions">'));
      const hidden = tags(sheet).filter((t) => hasAttr(t, 'hidden') && !/^<li /.test(t)).map((t) => attr(t, 'id') ?? attr(t, 'aria-labelledby'));
      assert.deepEqual(hidden, ['setup-part', 'steep-heading', 'notes-print']);
    });

    test('the steps use the hidden attribute, never a style attribute or a class to hide them', () => {
      assert.doesNotMatch(html, /\sstyle=/);
      assert.doesNotMatch(SCRIPT, /\.style\b|className|setAttribute\(/);
      // T44: the one class the script sets is the notes part's run-on mark,
      // for print only (it hides nothing); no step gets a class.
      assert.deepEqual([...SCRIPT.matchAll(/classList\.\w+\([^;]*;/g)].map((m) => m[0]), ['classList.toggle(RUN_ON, notesRunOn(text, keep));']);
      assert.equal(SCRIPT.match(/classList/g).length, 2, 'the toggle, and the guard before it');
    });

    test('every box in a setup step has its own visible label, tied to it, its name starting with the label (label in name)', () => {
      for (const id of SETUP_STEPS) {
        const at = main.indexOf(`id="${id}"`);
        const row = main.slice(main.lastIndexOf('<li ', at), main.indexOf('</li>', at));
        for (const box of tags(row).filter((t) => /type="text"/.test(t))) {
          const boxId = attr(box, 'id');
          const label = row.match(new RegExp(`<label for="${boxId}">([^<]+)(?:<span class="visually-hidden">([^<]*)</span>)?</label>`));
          assert.ok(label, `#${boxId} has a label with for=`);
          assert.ok(label[1].trim().length > 1, `#${boxId}: the label shows words`);
          assert.equal(attr(box, 'inputmode'), 'decimal', `#${boxId}: figures`);
          assert.ok(Number(attr(box, 'maxlength')) <= 6, `#${boxId}: fits its printed line`);
          assert.equal(attr(box, 'autocomplete'), 'off');
          assert.ok(!hasAttr(box, 'name') && !hasAttr(box, 'value'));
        }
      }
    });

    test('in Thai, every step, label and setup name has Thai words (Latin letters only for terms kept in English)', () => {
      const part = main.slice(main.indexOf('id="setup-part"'), main.indexOf('</fieldset>'));
      const labels = [...part.matchAll(/<label class="choice"><input [^>]*> ([^<]+)<\/label>/g)].map((m) => m[1]);
      for (const id of SETUP_STEPS) labels.push(plain(mainOf(html).match(new RegExp(`<label[^>]*><input type="checkbox" id="${id}">([\\s\\S]*?)</label>`))[1]));
      for (const l of labels) assert.equal(THAI.test(l), lang === 'th', l);
    });
  });
}

describe('T42: the English and Thai pages match', () => {
  test('the same ids, in the same order', () => {
    const ids = (html) => tags(html).map((t) => attr(t, 'id')).filter(Boolean);
    assert.deepEqual(ids(PAGE.th), ids(PAGE.en));
  });

  test('the same tags, classes and attributes, hidden and checked included', () => {
    const shape = (html) => tags(html).map((t) => t.replace(/\s(lang|href|src|content|aria-label|hreflang)="[^"]*"/g, ''));
    assert.deepEqual(shape(PAGE.th), shape(PAGE.en));
  });
});

describe('T42: the English steps say what to do on brew day, in order', () => {
  const html = PAGE.en;
  const stepText = (id) => plain(html.match(new RegExp(`<label[^>]*><input type="checkbox" id="${id}">([\\s\\S]*?)</label>`))[1]);
  const EXPECTED = {
    biab: [/^Heat the full volume of water to strike temperature\.$/, /^Put the bag in, mash in and stir out any dough balls\.$/,
      /^Rest 1/, /^Rest 2/, /^Rest 3/, /^Mash out/, /^Lift the bag and let it drain into the kettle\.$/, /^Pre-boil volume and gravity taken$/],
    'all-in-one': [/^Fill with the mash water and heat it to strike temperature\.$/, /^Put the malt pipe in\. Mash in, stir, then start the pump\.$/,
      /^Rest 1/, /^Rest 2/, /^Rest 3/, /^Mash out/, /^Lift the malt pipe and sparge\.$/, /^Pre-boil/],
    'three-vessel': [/^Heat the strike and sparge water in the hot liquor tank\.$/, /^Mash in\. Stir out any dough balls\.$/,
      /^Rest 1/, /^Rest 2/, /^Rest 3/, /^Mash out/, /^Recirculate until the wort runs clear\.$/, /^Sparge into the kettle, batch or fly\.$/, /^Pre-boil/],
    extract: [/^Heat the water and steep the specialty grain\.$/, /^Lift out the grain bag and let it drain\.$/,
      /^Bring it to the boil\. Take it off the heat and stir in the extract, so it can't scorch\.$/,
      /^Top up to the batch size with clean, cold water\. Stir well before you take the OG\.$/],
  };

  for (const key of KEYS) {
    test(`${LABEL.en[key]}: ${SETUPS[key].length} steps in brew-day order`, () => {
      assert.equal(SETUPS[key].length, EXPECTED[key].length);
      SETUPS[key].forEach((id, i) => assert.match(stepText(id), EXPECTED[key][i], id));
    });
  }

  test('the boxes each step needs: water and strike temp, sparge water and its temp, pre-boil volume and gravity, steeping temp and time, top-up water', () => {
    const boxesIn = (id) => {
      const at = html.indexOf(`id="${id}"`);
      const row = html.slice(html.lastIndexOf('<li ', at), html.indexOf('</li>', at));
      return tags(row).filter((t) => /type="text"/.test(t)).map((t) => {
        const boxId = attr(t, 'id');
        const unit = row.match(new RegExp(`id="${boxId}"[^>]*>\\s*<span class="log-field__unit" aria-hidden="true">([^<]+)</span>`))?.[1] ?? '';
        return `${plain(row.match(new RegExp(`<label for="${boxId}">([^<]+)`))[1])} ${unit}`.trim();
      });
    };
    assert.deepEqual(boxesIn('biab-heat-done'), ['Water L', 'Strike temp °C']);
    assert.deepEqual(boxesIn('all-in-one-heat-done'), ['Water L', 'Strike temp °C']);
    assert.deepEqual(boxesIn('three-vessel-heat-done'), ['Water L', 'Strike temp °C']);
    assert.deepEqual(boxesIn('all-in-one-sparge-done'), ['Sparge water L', 'Temp °C']);
    assert.deepEqual(boxesIn('three-vessel-sparge-done'), ['Sparge water L', 'Temp °C']);
    assert.deepEqual(boxesIn('preboil-done'), ['Volume L', 'Gravity']);
    assert.deepEqual(boxesIn('extract-steep-done'), ['Temp °C', 'Time min']);
    assert.deepEqual(boxesIn('extract-top-up-done'), ['Water L']);
    assert.match(byId(html, 'preboil-gravity'), /class="log-field__input--gravity"/, 'a gravity box as wide as the OG\'s');
  });

  test('a screen reader hears each new box with its step and unit', () => {
    const name = (id) => plain(html.match(new RegExp(`<label for="${id}">([\\s\\S]*?)</label>`))[1]).replace(/\s+([,:])/g, '$1');
    assert.equal(name('biab-water'), 'Water in total, in litres');
    assert.equal(name('biab-strike-temp'), 'Strike temp for the full volume, in °C');
    assert.equal(name('three-vessel-sparge-temp'), 'Temp of the sparge water for the mash tun, in °C');
    assert.equal(name('preboil-gravity'), 'Gravity before the boil');
    assert.equal(name('extract-steep-time'), 'Time for steeping the grain, in minutes');
    assert.equal(name('extract-top-up-water'), 'Water added to top up, in litres');
  });

  test('a chill step for every setup, before the OG: it is shared, in Into the fermenter', () => {
    const order = checkboxOrder(html);
    assert.ok(!SETUP_STEPS.includes('step-chill'));
    assert.ok(order.indexOf('step-chill') < order.indexOf('og-done'));
    assert.ok(order.indexOf('step-chill') < order.indexOf('extract-top-up-done'), 'extract: chill, top up, then the OG');
    assert.ok(order.indexOf('extract-top-up-done') < order.indexOf('og-done'));
  });

  test('the T35 steps the setups replace are gone: clean the kit and heat the water, and sparge or lift the bag', () => {
    for (const lang of LANGS) assert.doesNotMatch(PAGE[lang], /id="step-clean"|id="step-sparge"/);
  });

  test('the hint says the choice changes the steps and stays in the address', () => {
    assert.equal(plain(html.match(/<p class="hint" id="setup-hint">([^<]+)<\/p>/)[1]),
      'The steps below change to match. Your choice goes in the address, so a reload or a bookmark keeps it.');
  });
});

// ==========================================================================
// The page script on the pages
// ==========================================================================

for (const lang of LANGS) {
  describe(`T42, ${FILE[lang]}: opening the page`, () => {
    test('without a # the sheet opens on Brew in a bag, as the HTML has it, shows the choice and leaves the address alone', () => {
      const p = openPage(lang);
      const before = p.root.querySelectorAll('li, section').map((n) => n.hidden);
      initPage(p.doc);
      assert.deepEqual(p.root.querySelectorAll('li, section').map((n) => n.hidden), before, 'the script shows what the HTML shows');
      assert.deepEqual(p.chosen(), ['biab']);
      assert.deepEqual(p.shownSteps(), expectedShown(lang, 'biab'));
      assert.equal(p.$('setup-part').hidden, false, 'the choice shows once the script runs');
      assert.equal(p.$('setup-name').textContent, LABEL[lang].biab);
      assert.deepEqual(p.calls, []);
      assert.equal(p.win.location.hash, '');
    });

    for (const key of KEYS) {
      test(`#setup=${key} opens on ${LABEL.en[key]}: its steps and the shared ones show, in order, the rest are hidden`, () => {
        const p = openPage(lang, { hash: `#setup=${key}` });
        initPage(p.doc);
        assert.deepEqual(p.chosen(), [key]);
        assert.deepEqual(p.shownSteps(), expectedShown(lang, key));
        assert.equal(p.$('setup-name').textContent, LABEL[lang][key], 'the printout names the setup');
        assert.equal(p.$('mash-heading').parent.shown, key !== 'extract', 'Mash shows for the all-grain setups');
        assert.equal(p.$('steep-heading').parent.shown, key === 'extract', 'Steep shows for extract only');
        for (const part of ['batch', 'boil', 'fermenter', 'notes']) assert.ok(p.$(`${part}-heading`).parent.shown, part);
        assert.deepEqual(p.calls, [], 'an address already right is not written again');
        assert.equal(p.langLink().hash, `setup=${key}`, 'the language switch carries the setup');
      });
    }

    test('an unknown value after the # falls back to Brew in a bag, and the address says so', () => {
      for (const hash of ['#setup=bogus', '#setup=', '#setup=Extract', '#setup=<b>x</b>', '#setup=__proto__']) {
        const p = openPage(lang, { hash });
        initPage(p.doc);
        assert.deepEqual(p.chosen(), ['biab'], hash);
        assert.deepEqual(p.shownSteps(), expectedShown(lang, 'biab'), hash);
        assert.deepEqual(p.calls.map((c) => c.url), ['#setup=biab'], hash);
        assert.deepEqual(p.calls[0].state, { kept: true }, 'the history entry keeps its state');
      }
    });

    test('a # without the setup (#main, the skip link) opens on Brew in a bag and is left as it is', () => {
      const p = openPage(lang, { hash: '#main' });
      initPage(p.doc);
      assert.deepEqual(p.chosen(), ['biab']);
      assert.deepEqual(p.calls, []);
      assert.equal(p.win.location.hash, '#main');
    });

    test('other keys next to the setup are dropped from the address; the setup stays', () => {
      const p = openPage(lang, { hash: '#setup=extract&recipe=Saison' });
      initPage(p.doc);
      assert.deepEqual(p.chosen(), ['extract']);
      assert.deepEqual(p.calls.map((c) => c.url), ['#setup=extract']);
    });
  });

  describe(`T42, ${FILE[lang]}: picking a setup`, () => {
    test('each pick shows that setup\'s steps, names it for print and puts it in the address with replaceState', () => {
      const p = openPage(lang);
      initPage(p.doc);
      for (const key of [...KEYS].reverse()) {
        p.choose(key);
        assert.deepEqual(p.shownSteps(), expectedShown(lang, key), key);
        assert.equal(p.$('setup-name').textContent, LABEL[lang][key]);
        assert.equal(p.win.location.hash, `#setup=${key}`);
        assert.equal(p.langLink().hash, `setup=${key}`);
      }
      assert.deepEqual(p.calls.map((c) => c.url), ['#setup=extract', '#setup=three-vessel', '#setup=all-in-one', '#setup=biab']);
    });

    test('boxes the setups share keep what was typed, and a hidden step keeps its figures for when the brewer switches back', () => {
      const p = openPage(lang);
      initPage(p.doc);
      p.type('recipe', 'Bangkok Saison');
      p.type('rest-1-temp', '66.5');
      p.tick('rest-1-done');
      p.type('preboil-gravity', '1.044');
      p.type('biab-strike-temp', '72');
      p.type('boil-length', '60');
      p.type('og', '1.052');
      p.choose('three-vessel');
      for (const [id, v] of [['recipe', 'Bangkok Saison'], ['rest-1-temp', '66.5'], ['preboil-gravity', '1.044'], ['boil-length', '60'], ['og', '1.052']]) {
        assert.equal(p.$(id).value, v, id);
        assert.ok(p.$(id).shown, `${id} shows`);
      }
      assert.equal(p.$('rest-1-done').checked, true);
      assert.equal(p.$('biab-strike-temp').shown, false, 'Brew in a bag\'s own box is hidden');
      assert.equal(p.$('biab-strike-temp').value, '72', 'and keeps its figure');
      p.choose('extract');
      assert.equal(p.$('rest-1-temp').shown, false, 'no mash for extract');
      assert.equal(p.$('og').value, '1.052');
      p.choose('biab');
      assert.equal(p.$('biab-strike-temp').value, '72');
      assert.equal(p.$('rest-1-temp').value, '66.5');
      assert.ok(p.$('biab-strike-temp').shown && p.$('rest-1-temp').shown);
    });

    test('nothing typed ever goes in the address or the language switch', () => {
      const p = openPage(lang);
      initPage(p.doc);
      p.type('recipe', 'Saison&setup=extract');
      p.type('notes', '#setup=extract');
      p.choose('all-in-one');
      p.type('yeast', 'setup=biab');
      assert.deepEqual(p.calls.map((c) => c.url), ['#setup=all-in-one']);
      assert.equal(p.langLink().hash, 'setup=all-in-one');
    });

    test('the same setup is not written twice', () => {
      const p = openPage(lang);
      initPage(p.doc);
      p.choose('extract');
      p.choose('extract');
      assert.deepEqual(p.calls.map((c) => c.url), ['#setup=extract']);
    });

    test('if the browser refuses to change the address, the setup still changes', () => {
      const p = openPage(lang, { replaceState() { throw new Error('SecurityError'); } });
      initPage(p.doc);
      assert.doesNotThrow(() => p.choose('extract'));
      assert.deepEqual(p.shownSteps(), expectedShown(lang, 'extract'));
      assert.equal(p.win.location.hash, '');
    });

    test('an unchecked button\'s change event changes nothing', () => {
      const p = openPage(lang);
      initPage(p.doc);
      p.$('setup-extract').dispatch('change');
      assert.deepEqual(p.chosen(), ['biab']);
      assert.deepEqual(p.calls, []);
    });
  });

  describe(`T42, ${FILE[lang]}: the address bar, Back and the skip link`, () => {
    test('a setup typed into the address bar (or Back to one) shows its steps', () => {
      const p = openPage(lang);
      initPage(p.doc);
      p.goToHash('#setup=three-vessel');
      assert.deepEqual(p.chosen(), ['three-vessel']);
      assert.deepEqual(p.shownSteps(), expectedShown(lang, 'three-vessel'));
      assert.equal(p.langLink().hash, 'setup=three-vessel');
      assert.deepEqual(p.calls, [], 'already in the address');
    });

    test('an unknown setup typed into the address bar gives Brew in a bag, and setup=biab in the address', () => {
      const p = openPage(lang, { hash: '#setup=extract' });
      initPage(p.doc);
      p.goToHash('#setup=nope');
      assert.deepEqual(p.chosen(), ['biab']);
      assert.equal(p.win.location.hash, '#setup=biab');
    });

    test('the skip link (#main) after a pick gets the setup put back, and the steps stay', () => {
      const p = openPage(lang);
      initPage(p.doc);
      p.choose('extract');
      p.goToHash('#main');
      assert.equal(p.win.location.hash, '#setup=extract');
      assert.deepEqual(p.chosen(), ['extract']);
    });

    test('the skip link on a page that never had a setup in the address leaves #main', () => {
      const p = openPage(lang);
      initPage(p.doc);
      p.goToHash('#main');
      assert.equal(p.win.location.hash, '#main');
      assert.deepEqual(p.calls, []);
    });
  });

  describe(`T42, ${FILE[lang]}: a fresh load clears what was typed but keeps the setup`, () => {
    test('a reload of #setup=extract: boxes and ticks the browser put back are cleared, the setup stays', () => {
      const p = openPage(lang, { hash: '#setup=extract' });
      initPage(p.doc);
      // The browser puts fields back without firing input events.
      p.$('recipe').value = 'Saison';
      p.$('extract-steep-temp').value = '70';
      p.$('step-extract-lift').checked = true;
      p.$('notes').value = 'old notes';
      p.win.fire('pageshow', { persisted: false });
      const filled = p.$('sheet').querySelectorAll('input, textarea').filter((f) => f.type !== 'radio' && (f.value !== '' || f.checked));
      assert.deepEqual(filled.map((f) => f.id), []);
      assert.deepEqual(p.chosen(), ['extract']);
      assert.deepEqual(p.shownSteps(), expectedShown(lang, 'extract'));
      assert.equal(p.$('setup-name').textContent, LABEL[lang].extract);
    });

    test('a button the browser put back is overruled by the address', () => {
      const p = openPage(lang);
      initPage(p.doc);
      p.$('setup-biab').checked = false;
      p.$('setup-all-in-one').checked = true;
      p.win.fire('pageshow', { persisted: false });
      assert.deepEqual(p.chosen(), ['biab']);
      assert.deepEqual(p.shownSteps(), expectedShown(lang, 'biab'));
    });

    test('the radio buttons keep their values when the sheet is cleared', () => {
      const p = openPage(lang);
      assert.equal(clearSheet(p.$('sheet')), 0);
      assert.deepEqual(KEYS.map((k) => p.$(`setup-${k}`).value), KEYS);
      assert.deepEqual(p.chosen(), ['biab']);
    });

    test('a page brought back whole from the back-forward cache keeps its setup and its figures', () => {
      const p = openPage(lang);
      initPage(p.doc);
      p.choose('all-in-one');
      p.type('all-in-one-water', '18');
      p.win.fire('pageshow', { persisted: true });
      assert.deepEqual(p.chosen(), ['all-in-one']);
      assert.equal(p.$('all-in-one-water').value, '18');
    });

    test('a page that had already loaded when the script ran clears straight away and shows the address\'s setup', () => {
      const p = openPage(lang, { hash: '#setup=three-vessel', readyState: 'complete' });
      p.$('three-vessel-water').value = '30';
      initPage(p.doc);
      assert.equal(p.$('three-vessel-water').value, '');
      assert.deepEqual(p.chosen(), ['three-vessel']);
    });
  });
}

describe('T42: a page without the choice (an older copy, or a stand-in) still works as in T35', () => {
  test('no radio buttons: no address, no hiding, the Print button and the notes as before', () => {
    const p = openPage('en');
    for (const key of KEYS) {
      const radio = p.$(`setup-${key}`);
      radio.attrs = { ...radio.attrs, id: `gone-${key}` };
    }
    const before = p.root.querySelectorAll('li, section, div').map((n) => n.hidden);
    initPage(p.doc);
    assert.deepEqual(p.calls, []);
    assert.equal(p.$(IDS.setupPart).hidden, true, 'the choice stays hidden');
    assert.equal(p.$(IDS.print).hidden, false);
    const after = p.root.querySelectorAll('li, section, div').map((n) => n.hidden);
    // Only the Print button's and the notes copy's state may change.
    assert.equal(after.filter((h, i) => h !== before[i]).length, 1, 'the notes copy turns on; nothing else changes');
  });
});

// ==========================================================================
// The script stays within the rules
// ==========================================================================

describe('T42: brew-day-page.js stays within the CSP and the privacy rules', () => {
  test('the address: read from location.hash, written with history.replaceState, nothing else', () => {
    assert.doesNotMatch(SCRIPT, /pushState|location\s*(\.\s*\w+\s*)?=(?!=)|\.(assign|reload)\(|location\??\.replace\(/);
    assert.match(SCRIPT, /history\.replaceState\(history\.state, '', `#\$\{fragment\}`\)/);
    assert.match(SCRIPT, /setupFragment\(setup\)/, 'what goes in the address is setupFragment(), a known setup only');
  });

  test('the language switch gets the setup as its fragment, and nothing else of it changes', () => {
    assert.match(SCRIPT, /querySelector\('\.site-nav__lang a\[hreflang\]'\)/);
    assert.match(SCRIPT, /langLink\.hash = fragment/);
    assert.doesNotMatch(SCRIPT, /\.href\s*=|setAttribute\(/);
  });

  test('no storage, network, innerHTML or inline code; the setup\'s printed name is set as text', () => {
    assert.doesNotMatch(SCRIPT, /localStorage|sessionStorage|indexedDB|cookie|fetch\(|XMLHttpRequest|sendBeacon|WebSocket|navigator\./);
    assert.doesNotMatch(SCRIPT, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function/);
    assert.match(SCRIPT, /el\.textContent = text/);
  });

  test('the script writes no words of its own: the printed setup name is the label on the page, so i18n.js has nothing new', () => {
    assert.doesNotMatch(read('docs/js/i18n.js'), /brew-?day|setup|BrewZilla/i);
    for (const s of [...SCRIPT.matchAll(/'([^'\n]*)'/g)].map((m) => m[1])) assert.ok(!/[A-Za-z]{3,} [A-Za-z]{3,}/.test(s), s);
  });
});

// ==========================================================================
// site.css
// ==========================================================================

function cssRules(css) {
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
        rules.push({ selectors: prelude.split(',').map((s) => s.trim().replace(/\s+/g, ' ')), decls, media });
      }
      i = j;
    }
  };
  walk(0, text.length, null);
  return rules;
}

const RULES = cssRules(CSS);
const ruleFor = (selector, media = null) => RULES.filter((r) => r.media === media && r.selectors.includes(selector));

describe('T42: site.css', () => {
  test('anything hidden in the sheet stays hidden on screen and on paper, whatever display its class gives it', () => {
    const r = ruleFor('.sheet [hidden]');
    assert.equal(r.length, 1);
    assert.deepEqual(r[0].decls, { display: 'none' });
    assert.ok(!RULES.some((x) => x.selectors.some((s) => /\[hidden\]/.test(s) && !/:not\(\[hidden\]\)/.test(s)) && x.decls.display && x.decls.display !== 'none'), 'no rule shows a hidden element');
  });

  test('the Print button stays hidden until the script shows it (button\'s display: inline-flex showed it without JavaScript)', () => {
    const r = ruleFor('.sheet__actions [hidden]');
    assert.equal(r.length, 1);
    assert.equal(r[0].decls.display, 'none');
    assert.equal(ruleFor('button')[0]?.decls.display, 'inline-flex', 'the rule it has to beat');
    for (const lang of LANGS) assert.match(mainOf(PAGE[lang]), /<div class="no-print sheet__actions">\s*<button type="button" id="print-sheet" hidden>/);
  });

  test('the choice: one setup per line, the button on the first line of a long name, no new colours', () => {
    assert.equal(ruleFor('.sheet__setup .choice')[0]?.decls.display, 'flex');
    assert.equal(ruleFor('.sheet__setup .choice')[0]?.decls['align-items'], 'flex-start');
    assert.equal(ruleFor('.sheet__setup .choice input')[0]?.decls.flex, 'none');
    for (const r of RULES.filter((x) => x.selectors.some((s) => /sheet__setup/.test(s)))) {
      for (const prop of Object.keys(r.decls)) assert.doesNotMatch(prop, /color|background|border|outline|font-family/, `${r.selectors}: ${prop}`);
      for (const [prop, v] of Object.entries(r.decls)) assert.doesNotMatch(v, /#[0-9a-f]{3,8}\b|rgb|hsl/i, `${prop}: ${v}`);
    }
  });

  test('the choice stays off the paper, the setup line prints at the foot of The batch', () => {
    assert.ok(RULES.some((r) => r.media === 'print' && r.selectors.includes('.no-print') && r.decls.display === 'none'));
    assert.equal(ruleFor('.print-only:not([hidden])', 'print')[0]?.decls.display, 'block');
    assert.equal(ruleFor('.sheet__setup-name', 'print')[0]?.decls.margin, 'var(--space-1) 0 0');
    assert.equal(ruleFor('.print-only')[0]?.decls.display, 'none', 'off the screen');
  });

  test('without JavaScript the notes print as the textarea box alone, without the ruled lines, so that sheet stays on two pages', () => {
    // Measured in Chromium: with the setups' rows, Thai on Letter without
    // JavaScript ran to a third page with the box and eight ruled lines.
    assert.equal(ruleFor('.sheet__copy[hidden] ~ .sheet__lines', 'print')[0]?.decls.display, 'none');
    assert.equal(ruleFor('.sheet__lines span', 'print')[0]?.decls.display, 'block', 'with the script, the ruled lines still print');
    for (const lang of LANGS) assert.match(PAGE[lang], /<div class="print-only sheet__copy" id="notes-print" hidden><\/div>\s*<textarea id="notes"[^>]*><\/textarea>\s*<div class="print-only sheet__lines"/);
  });

  test('the T35 print rules that keep the sheet on two pages are unchanged', () => {
    assert.equal(ruleFor('.sheet__part', 'print')[0]?.decls['break-inside'], 'avoid');
    assert.equal(ruleFor('.sheet .card__title', 'print')[0]?.decls['font-size'], '1rem');
    assert.match(CSS, /@page\s*\{\s*margin:\s*15mm;\s*\}/);
  });
});

// ==========================================================================
// THAI.md: the T42 part of the T35 section
// ==========================================================================

/** The page's text in order: title, description, then the text between tags in <main>, screen-reader words read in. */
function pieces(html) {
  const head = [html.match(/<title>([^<]*)<\/title>/)[1], html.match(/<meta name="description" content="([^"]*)">/)[1]];
  const body = mainOf(html).replace(/<!--[\s\S]*?-->/g, '').replace(/<span class="visually-hidden">([^<]*)<\/span>/g, '$1');
  return [...head, ...body.split(/<[^>]*>/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean)];
}

describe('THAI.md: the T42 part pairs every new Thai string with its English', () => {
  const t35 = THAI_MD.indexOf('\n## Added Mon 30 Nov (T35)');
  const t35End = THAI_MD.indexOf('\n## ', t35 + 1);
  const heading = '\n### T42, Tue 1 Dec: the brew day sheet asks how you brew (`docs/th/brew-day.html`)';
  const at = THAI_MD.indexOf(heading);
  const part = THAI_MD.slice(at, t35End);
  const rowsOf = (text) => text.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| English |')).map((l) => l.slice(2, -2).split(' | '));
  const rows = rowsOf(part);
  const SUFFIX = / \((the printed line|before the setup's name)\)$/;
  const T35_TABLE = THAI_MD.slice(THAI_MD.indexOf('\n### Brew day sheet (`docs/th/brew-day.html`)'), THAI_MD.indexOf('\n### Tools page, the new description'));

  test('the T42 part is dated and sits in the T35 section, after its tables', () => {
    assert.ok(at > t35 && at < t35End, 'inside the T35 section');
    assert.ok(at > THAI_MD.indexOf('\n### Tools page, the brew day sheet\'s card'));
    assert.ok(rows.length > 30);
  });

  test('every Thai piece on th/brew-day.html that isn\'t in the T35 table is in the T42 table, next to the English from the same place', () => {
    const en = pieces(PAGE.en);
    const th = pieces(PAGE.th);
    assert.equal(th.length, en.length);
    const t35 = new Set(rowsOf(T35_TABLE).map(([e, t]) => `${e.replace(/ \((before|after|between|the) [^)]*\)$/, '')}\t${t}`));
    const t42 = new Set(rows.map(([e, t]) => `${e.replace(SUFFIX, '')}\t${t}`));
    const missing = [];
    th.forEach((t, i) => {
      if (THAI.test(t) && !t35.has(`${en[i]}\t${t}`) && !t42.has(`${en[i]}\t${t}`)) missing.push(`| ${en[i]} | ${t} |`);
    });
    assert.deepEqual(missing, []);
  });

  test('the T42 table lists nothing that isn\'t on the pages: each row is a piece, or the printed setup line read whole', () => {
    const en = pieces(PAGE.en);
    const th = pieces(PAGE.th);
    const onPage = new Set(th.map((t, i) => `${en[i]}\t${t}`));
    const line = (html) => plain(html.match(/<p class="print-only sheet__setup-name" id="setup-print">([\s\S]*?)<\/p>/)[1]);
    for (const [e, t] of rows) {
      const row = `${e.replace(SUFFIX, '')}\t${t}`;
      if (e.endsWith('(the printed line)')) assert.equal(row, `${line(PAGE.en)}\t${line(PAGE.th)}`);
      else assert.ok(onPage.has(row), `| ${e} | ${t} |`);
    }
  });

  test('the T42 table follows the page from top to bottom', () => {
    const th = pieces(PAGE.th);
    const order = rows.filter(([e]) => !SUFFIX.test(e)).map(([, t]) => th.indexOf(t));
    assert.ok(order.every((i) => i >= 0));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
  });

  test('the T35 rows the setups replaced are gone from the T35 table and named in the T42 part', () => {
    for (const gone of ['Clean the kit and heat the strike water.', 'Sparge, or lift out the grain bag. Collect the wort for the boil.']) {
      assert.ok(!T35_TABLE.includes(`| ${gone} |`), gone);
      assert.ok(part.includes(`*${gone}*`), gone);
      for (const lang of LANGS) assert.ok(!PAGE[lang].includes(gone));
    }
  });

  test('the notes for the native speaker name the words kept in Latin letters and the new brewing words', () => {
    const notes = part.slice(0, part.indexOf('| English |'));
    for (const word of ['BIAB', 'all-in-one', 'BrewZilla', 'malt pipe', 'HLT', 'batch and fly', 'extract', 'specialty grain',
      'คุณต้มเบียร์แบบไหน', 'วิธีต้ม:', 'ชุดต้มแบบสามหม้อ', 'อุณหภูมิแมชอิน', 'ก่อนต้ม', 'ค่าความถ่วง', 'การแช่มอลต์', 'ที่อยู่เว็บ', 'i18n.js']) {
      assert.ok(notes.includes(word), word);
    }
  });
});
