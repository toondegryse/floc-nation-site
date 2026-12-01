// T35 tester checks: the printable brew day sheet (docs/brew-day.html,
// docs/th/brew-day.html, docs/js/brew-day-page.js and its print rules in
// docs/css/site.css). These add to the builder's tests in
// brew-day-page.test.js. The screen at 360 and 320 px, the keyboard, the
// fresh load and the printed PDFs were also checked in Chromium (Playwright)
// outside npm test, which has no browser; see the T35 tester reports
// (review 1, Tue 1 Dec; review 2, Tue 1 Dec, after commit 2d41580).
// Node's built-in runner only; no packages.
//
// T42 (Tue 1 Dec, builder) brought five checks up to date for the "How do
// you brew?" choice: the checkbox count, the setup radio buttons' shared
// name and their value and default, the setup kept in the address, and the
// radio buttons on a fresh load. Each change is marked T42 where it is.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

import { IDS, initPage, notesForPrint, ruledLines } from '../docs/js/brew-day-page.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const FILE = { en: 'docs/brew-day.html', th: 'docs/th/brew-day.html' };
const PAGE = { en: read(FILE.en), th: read(FILE.th) };
const SCRIPT_RAW = read('docs/js/brew-day-page.js');
const SCRIPT = SCRIPT_RAW.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const CSS = read('docs/css/site.css').replace(/\/\*[\s\S]*?\*\//g, '');
const THAI_MD = read('THAI.md');
const THAI = /[฀-๿]/;

// ---------- small HTML helpers ----------

const tags = (html) => html.match(/<[a-zA-Z][^>]*>/g) ?? [];
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;
const squash = (s) => s.replace(/\s+/g, ' ').trim();
/** Text as a screen reader reads it: tags dropped, hidden spans kept. */
const spoken = (fragment) => squash(fragment.replace(/<[^>]*>/g, ''));
/** Text as it shows on screen: visually hidden spans dropped too. */
const shown = (fragment) => spoken(fragment.replace(/<span class="visually-hidden">[^<]*<\/span>/g, ''));
const mainOf = (html) => html.match(/<main\b[\s\S]*<\/main>/)?.[0] ?? '';

/** The <label> elements, with what they are tied to. */
function labels(html) {
  return [...html.matchAll(/<label\b([^>]*)>([\s\S]*?)<\/label>/g)].map((m) => ({
    for: attr(`<label${m[1]}>`, 'for'),
    wraps: attr(m[2].match(/<input\b[^>]*>/)?.[0] ?? '', 'id'),
    hidden: /class="[^"]*\bvisually-hidden\b/.test(m[1]),
    inner: m[2],
  }));
}

/** The label tied to a field, by for= or by wrapping it. */
const labelFor = (html, id) => labels(html).filter((l) => l.for === id || l.wraps === id);

// The boxes for the fields the ticket's "done when" line names, in the
// words of that line.
const DONE_WHEN_FIELDS = {
  'recipe name': ['recipe'],
  'batch size': ['batch-size'],
  'mash steps with times and temperatures': ['rest-1-temp', 'rest-1-time', 'rest-2-temp', 'rest-2-time', 'rest-3-temp', 'rest-3-time', 'mash-out-temp', 'mash-out-time'],
  'boil steps with times': ['boil-length', ...[1, 2, 3, 4, 5].flatMap((n) => [`addition-${n}-name`, `addition-${n}-grams`, `addition-${n}-time`])],
  OG: ['og'],
  'OG temperature': ['og-temp-c'],
  yeast: ['yeast'],
  'pitch temperature': ['pitch-temp-c'],
  notes: ['notes'],
};
const ALL_FIELDS = Object.values(DONE_WHEN_FIELDS).flat();

// ==========================================================================
// Fields and labels
// ==========================================================================

for (const lang of ['en', 'th']) {
  const html = PAGE[lang];
  const file = FILE[lang];

  describe(`T35 tester, ${file}: every field the ticket names, with its label`, () => {
    test('every field the "done when" line names is on the page, as a text box or (notes) a textarea', () => {
      for (const [what, ids] of Object.entries(DONE_WHEN_FIELDS)) {
        for (const id of ids) {
          const t = tags(html).find((x) => attr(x, 'id') === id);
          assert.ok(t, `${what}: #${id} is missing`);
          assert.match(t, id === 'notes' ? /^<textarea\b/ : /^<input\b[^>]*type="text"/, `${what}: #${id}`);
        }
      }
    });

    test('every field has exactly one label tied to it, and no label points at a missing field', () => {
      const ids = new Set(tags(html).map((t) => attr(t, 'id')).filter(Boolean));
      for (const id of ALL_FIELDS) assert.equal(labelFor(html, id).length, 1, `#${id}: ${labelFor(html, id).length} labels`);
      for (const l of labels(html)) {
        const target = l.for ?? l.wraps;
        assert.ok(target && ids.has(target), `a label tied to nothing: ${spoken(l.inner)}`);
      }
    });

    test('every field the "done when" line names has a visible label tied to its own input', () => {
      // Visible: the label is not .visually-hidden and has words that show on
      // screen. Text next to a box that belongs to the row's checkbox (Rest 1,
      // OG, Yeast) or to a heading (Notes) is not tied to the box.
      const missing = [];
      for (const [what, ids] of Object.entries(DONE_WHEN_FIELDS)) {
        for (const id of ids) {
          const label = labelFor(html, id)[0];
          if (!label || label.hidden || shown(label.inner) === '') missing.push(`${what}: #${id}`);
        }
      }
      assert.deepEqual(missing, [], `${missing.length} of ${ALL_FIELDS.length} fields have no visible label tied to them`);
    });

    test('each box\'s spoken name includes the visible name of its row: Rest 1 to 3, Mash out, OG, Yeast, or the Notes heading', () => {
      // Review 1 named this "a box whose label is hidden is named with the
      // words that show next to it". Since 2d41580 no box label is hidden;
      // the check stays, as the row's name must still reach screen readers.
      // The visible words of the row: the checkbox's label for the rests, the
      // mash out, OG and yeast; the h2 for the notes.
      const rowName = (checkboxId) => shown(labelFor(html, checkboxId)[0].inner);
      const pairs = [
        ...[1, 2, 3].flatMap((n) => [[`rest-${n}-temp`, rowName(`rest-${n}-done`)], [`rest-${n}-time`, rowName(`rest-${n}-done`)]]),
        ['mash-out-temp', rowName('mash-out-done')], ['mash-out-time', rowName('mash-out-done')],
        ['og', rowName('og-done')], ['yeast', rowName('yeast-done')],
        ['notes', spoken(html.match(/<h2 class="card__title" id="notes-heading">([^<]*)<\/h2>/)[1])],
      ];
      for (const [id, visible] of pairs) {
        assert.ok(visible.length > 0, `#${id}: the row shows a name`);
        assert.ok(spoken(labelFor(html, id)[0].inner).includes(visible), `#${id}: "${spoken(labelFor(html, id)[0].inner)}" includes "${visible}"`);
      }
    });

    test('each box\'s spoken name starts with words shown next to it and holds its label\'s words in full (label in name)', () => {
      // A box's name starts with its own label's words (Temp, Time, Amount,
      // OG reading ...). The notes box is the one exception: its name starts
      // with the Notes heading just above it, then the question its label
      // shows. Checked in Chromium too (review 2): the names Chromium gives
      // match these.
      const notesHeading = spoken(html.match(/<h2 class="card__title" id="notes-heading">([^<]*)<\/h2>/)[1]);
      const wrong = [];
      for (const id of ALL_FIELDS) {
        const label = labelFor(html, id)[0];
        const name = spoken(label.inner);
        const visible = shown(label.inner);
        const startsWith = id === 'notes' ? notesHeading : visible;
        if (!name.startsWith(startsWith) || !name.includes(visible)) wrong.push(`#${id}: "${name}" (shows "${visible}")`);
      }
      assert.deepEqual(wrong, []);
    });

    test('a box\'s label holds no checkbox, and a checkbox\'s label points at no box: "OG reading" goes to the box, "OG" ticks', () => {
      // Review 1: the only visible words next to the OG box were "OG", the
      // checkbox's label, so a click on them ticked the box instead.
      for (const id of ALL_FIELDS) {
        const label = labelFor(html, id)[0];
        assert.equal(label.for, id, `#${id} is labelled by for=`);
        assert.doesNotMatch(label.inner, /<input\b/, `#${id}: its label wraps no other field`);
      }
      const checkboxIds = tags(mainOf(html)).filter((t) => /^<input\b[^>]*type="checkbox"/.test(t)).map((t) => attr(t, 'id'));
      // T42 (updated from 17): heat the water and mash in for each of the
      // three all-grain setups, rests 1 to 3, mash out, lift the bag, sparge
      // (all-in-one), recirculate and sparge (three-vessel), pre-boil, the
      // three extract steeping steps, five additions, sanitise, chill, top up
      // (extract), OG, yeast, clean up. Each setup shows its own.
      assert.equal(checkboxIds.length, 29, `${checkboxIds.length} checkboxes`);
      for (const id of checkboxIds) {
        const ls = labelFor(html, id);
        assert.equal(ls.length, 1, `#${id}: one label`);
        assert.equal(ls[0].for, null, `#${id}: its label wraps it and points nowhere else`);
        assert.equal(ls[0].wraps, id);
      }
    });

    test('on paper the column heads show over the first mash step and the first addition only: steps and additions are each one unbroken run of rows', () => {
      // site.css (print) hides the labels of a step row that follows a step
      // row, and of an addition row that follows an addition row. So the
      // heads show once if the rows sit together, and again after any gap.
      const rows = [...mainOf(html).matchAll(/<li class="([^"]*)">/g)].map((m) => m[1]);
      for (const kind of ['log-row--step', 'log-row--addition']) {
        const at = rows.map((c, i) => (c.split(' ').includes(kind) ? i : -1)).filter((i) => i >= 0);
        assert.equal(at.length, kind === 'log-row--step' ? 4 : 5, kind);
        assert.deepEqual(at, at.map((_, k) => at[0] + k), `${kind} rows sit together`);
      }
      for (const id of ['og', 'yeast']) {
        const at = mainOf(html).indexOf(`id="${id}"`);
        const li = mainOf(html).slice(mainOf(html).lastIndexOf('<li ', at), at);
        assert.match(li, /^<li class="log-row">/, `#${id}'s row keeps its labels on paper`);
      }
    });

    test('the Print button is a real button, so Enter and Space press it', () => {
      const t = tags(html).find((x) => attr(x, 'id') === IDS.print);
      assert.match(t, /^<button\b/);
      assert.equal(attr(t, 'type'), 'button');
      assert.doesNotMatch(t, /\sdisabled\b|aria-disabled|tabindex/);
      assert.match(SCRIPT, /printButton\.addEventListener\('click'/, 'the click event, which Enter and Space fire on a button');
    });

    test('the language switch and the hreflang links reach the twin page, and the twin links back', () => {
      const dir = dirname(join(ROOT, file));
      const switchHref = html.match(/<li class="site-nav__lang"><a href="([^"]+)"/)[1];
      const twin = normalize(join(dir, switchHref));
      assert.ok(existsSync(twin), `${switchHref} exists`);
      const otherLang = lang === 'en' ? 'th' : 'en';
      assert.equal(twin, join(ROOT, FILE[otherLang]));
      const back = PAGE[otherLang].match(/<li class="site-nav__lang"><a href="([^"]+)"/)[1];
      assert.equal(normalize(join(dirname(twin), back)), join(ROOT, file));
      for (const m of html.matchAll(/<link rel="alternate" hreflang="(en|th)" href="([^"]+)">/g)) {
        assert.equal(normalize(join(dir, m[2])), join(ROOT, FILE[m[1]]), `hreflang ${m[1]}`);
      }
    });

    test('every link and file the page loads exists in the site', () => {
      const dir = dirname(join(ROOT, file));
      for (const t of tags(html)) {
        const ref = attr(t, 'href') ?? attr(t, 'src');
        if (!ref || /^https?:/.test(ref) || ref.startsWith('#')) continue;
        const target = normalize(join(dir, ref.endsWith('/') ? `${ref}index.html` : ref));
        assert.ok(existsSync(target), `${t} -> ${target}`);
      }
    });

    test('nothing on the page is written inline that the CSP would block: no style attributes, inline scripts or event handlers', () => {
      assert.doesNotMatch(html, /\sstyle="/);
      assert.doesNotMatch(html, /\son[a-z]+="/);
      for (const t of tags(html).filter((x) => /^<script\b/.test(x))) assert.ok(attr(t, 'src'), `${t} has a src`);
    });
  });
}

describe('T35 tester: the Thai page in Thai', () => {
  test('every piece of text in the main part of th/brew-day.html is Thai, or a term that stays in Latin letters (OG, ABV, °C, figures)', () => {
    const pieces = mainOf(PAGE.th).replace(/<!--[\s\S]*?-->/g, '').split(/<[^>]*>/).map(squash).filter(Boolean);
    const latin = pieces.filter((p) => !THAI.test(p));
    for (const p of latin) assert.match(p, /^(°C|OG|ABV|[\d.,:\s]+)$/, `English left on the Thai page: "${p}"`);
  });
});

// ==========================================================================
// THAI.md: every Thai string next to its English
// ==========================================================================

describe('T35 tester: THAI.md pairs every Thai string on th/brew-day.html with its English', () => {
  // Every row of every table in THAI.md, English column without a trailing
  // note in brackets such as "(the link)".
  const rows = new Set(THAI_MD.split('\n')
    .filter((l) => /^\| .* \| .* \|$/.test(l))
    .map((l) => l.slice(2, -2).split(' | '))
    .filter((c) => c.length === 2)
    .map(([en, th]) => `${en.replace(/\s\((?:before|after|between|the) [^)]*\)$/, '').trim()}\t${th.trim()}`));

  /** The text blocks of a page, in order: title, description, ARIA names, then elements with words. */
  function blocks(html) {
    const out = [];
    out.push(html.match(/<title>([^<]*)<\/title>/)[1]);
    out.push(html.match(/<meta name="description" content="([^"]*)">/)[1]);
    for (const m of html.matchAll(/\saria-label="([^"]*)"/g)) out.push(m[1]);
    const body = html.slice(html.indexOf('<body>')).replace(/<!--[\s\S]*?-->/g, '');
    for (const m of body.matchAll(/<(h1|h2|p|label|button|a)\b[^>]*>([\s\S]*?)<\/\1>|<span class="log-field__unit"[^>]*>([^<]*)<\/span>/g)) {
      const inner = m[2] ?? m[3];
      // A line with links is listed as it shows, without the screen-reader words.
      out.push(/<a\b/.test(inner) ? shown(inner) : spoken(inner));
    }
    // The links inside those lines, as a screen reader reads them.
    for (const m of body.matchAll(/<p\b[^>]*>[\s\S]*?<\/p>/g)) {
      for (const a of m[0].matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)) out.push(spoken(a[1]));
    }
    return out.filter(Boolean);
  }

  test('the English and Thai pages have the same text blocks, in the same order', () => {
    assert.equal(blocks(PAGE.th).length, blocks(PAGE.en).length);
  });

  test('every block with Thai in it has a THAI.md row with the English from the same place on the English page', () => {
    const en = blocks(PAGE.en);
    const th = blocks(PAGE.th);
    const missing = [];
    th.forEach((t, i) => {
      if (THAI.test(t) && !rows.has(`${en[i]}\t${t}`)) missing.push(`${en[i]} | ${t}`);
    });
    assert.deepEqual(missing, []);
  });
});

// ==========================================================================
// Nothing stored or sent
// ==========================================================================

describe('T35 tester: nothing typed is stored or sent', () => {
  test('the pages have no form, nothing to submit and no field named for sending', () => {
    for (const html of Object.values(PAGE)) {
      assert.doesNotMatch(html, /<form\b|\saction=|\smethod=|formaction|type="submit"|type="image"/i);
      // T42: the only names are the four setup radio buttons', which make
      // them one group. Without a form a name sends nothing.
      const named = tags(mainOf(html)).filter((t) => /\sname="/.test(t));
      assert.equal(named.length, 4);
      for (const t of named) assert.match(t, /^<input type="radio" name="setup" /, t);
    }
  });

  test('the CSP stops form posts and limits connections to the site itself', () => {
    for (const html of Object.values(PAGE)) {
      const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/)[1];
      assert.match(csp, /form-action 'none'/);
      assert.match(csp, /default-src 'self'/);
      assert.doesNotMatch(csp, /connect-src/, 'connections fall back to default-src: the site only');
    }
  });

  test('the script makes no request by any route: no image or link beacons, window.open, postMessage or clipboard', () => {
    assert.doesNotMatch(SCRIPT, /\bnew Image\b|createElement\(|\.src\s*=|\.href\s*=|setAttribute\(|window\.open|\.open\(|postMessage|clipboard|serviceWorker|Worker\(|import\(/);
  });

  test('the script keeps nothing between page loads: no storage of any kind', () => {
    assert.doesNotMatch(SCRIPT, /localStorage|sessionStorage|indexedDB|cookie|caches\b|window\.name|win\.name|opener/);
    // T42: the address keeps the setup, and only that. The script reads
    // location.hash and writes it with history.replaceState, nothing else.
    const uses = new Set([...SCRIPT.matchAll(/\b(history|location)\??\.(\w+)/g)].map((m) => `${m[1]}.${m[2]}`));
    assert.deepEqual([...uses].sort(), ['history.replaceState', 'history.state', 'location.hash']);
  });

  test('no field starts filled in or ticked in the HTML', () => {
    for (const html of Object.values(PAGE)) {
      // T42: the setup radio buttons carry their values, and Brew in a bag
      // is chosen as the page opens.
      const inputs = tags(mainOf(html)).filter((x) => /^<input\b/.test(x));
      for (const t of inputs.filter((x) => !/type="radio"/.test(x))) assert.doesNotMatch(t, /\svalue=|\schecked\b/, t);
      assert.deepEqual(inputs.filter((x) => /\schecked\b/.test(x)).map((x) => attr(x, 'id')), ['setup-biab']);
      assert.match(html, /<textarea [^>]*><\/textarea>/);
    }
  });
});

// ==========================================================================
// The page script: a fresh load, run the way the browser runs it
// ==========================================================================

/** A stand-in page with every field on the English page. */
function standIn({ readyState }) {
  const ids = tags(mainOf(PAGE.en)).filter((t) => /^<(input|textarea)\b/.test(t)).map((t) => ({ id: attr(t, 'id'), type: attr(t, 'type') ?? 'textarea' }));
  const listeners = new Map();
  const on = (target) => (type, fn) => listeners.set(`${target}:${type}`, [...(listeners.get(`${target}:${type}`) ?? []), fn]);
  const fire = (target, type, event = {}) => (listeners.get(`${target}:${type}`) ?? []).forEach((fn) => fn(event));
  const fields = ids.map(({ id, type }) => ({ id, type, value: '', checked: false, addEventListener: on(id) }));
  const el = (id, props) => ({ id, hidden: true, textContent: '', addEventListener: on(id), ...props });
  const sheet = el('sheet', { querySelectorAll: () => fields });
  const notesPrint = el('notes-print');
  const print = el('print-sheet');
  // The ruled lines, as many as the English page has.
  const ruleCount = PAGE.en.match(/<div class="print-only sheet__lines" id="notes-lines"[^>]*>((?:<span><\/span>)*)<\/div>/)[1].match(/<span>/g).length;
  const rules = Array.from({ length: ruleCount }, () => ({ hidden: false }));
  const notesLines = el('notes-lines', { hidden: false, children: rules });
  const win = { printed: 0, print() { this.printed += 1; }, addEventListener: on('window') };
  const byId = { sheet, 'notes-print': notesPrint, 'print-sheet': print, 'notes-lines': notesLines };
  const doc = { readyState, defaultView: win, getElementById: (id) => byId[id] ?? fields.find((f) => f.id === id) ?? null };
  const field = (id) => fields.find((f) => f.id === id);
  /** The brewer types in the notes: the value changes, then input fires. */
  const typeNotes = (value) => {
    field('notes').value = value;
    fire('notes', 'input');
    fire('sheet', 'input');
  };
  const shownRules = () => rules.filter((r) => !r.hidden).length;
  return { doc, win, fields, field, notesPrint, print, fire, rules, shownRules, typeNotes };
}

describe('T35 tester: brew-day-page.js on a fresh load', () => {
  test('a fresh load clears the boxes and ticks the browser put back after the script ran, and the notes copy with them', () => {
    // A module script runs once the page is parsed (readyState "interactive");
    // the browser may put fields back before "load", then fires pageshow.
    const p = standIn({ readyState: 'interactive' });
    initPage(p.doc);
    p.field('recipe').value = 'Saison';
    p.field('og-done').checked = true;
    p.field('notes').value = 'old notes';
    p.fire('notes', 'input');
    assert.equal(p.notesPrint.textContent, 'old notes');
    p.fire('window', 'pageshow', { persisted: false });
    // T42: the setup radio buttons aren't cleared; the setup is the one in
    // the address, Brew in a bag here.
    assert.deepEqual(p.fields.filter((f) => f.type !== 'radio' && (f.value !== '' || f.checked)).map((f) => f.id), []);
    assert.deepEqual(p.fields.filter((f) => f.type === 'radio' && f.checked).map((f) => f.id), ['setup-biab']);
    assert.equal(p.notesPrint.textContent, '');
  });

  test('a second pageshow after the brewer has typed leaves what they typed', () => {
    const p = standIn({ readyState: 'interactive' });
    initPage(p.doc);
    p.fire('window', 'pageshow', { persisted: false });
    p.field('yeast').value = 'US-05';
    p.fire('sheet', 'input');
    p.fire('window', 'pageshow', { persisted: false });
    assert.equal(p.field('yeast').value, 'US-05');
  });

  test('ticking a box counts as touching the sheet: a later pageshow leaves the tick', () => {
    // T42: step-clean is gone; step-chill shows for every setup.
    const p = standIn({ readyState: 'interactive' });
    initPage(p.doc);
    p.field('step-chill').checked = true;
    p.fire('sheet', 'change');
    p.fire('window', 'pageshow', { persisted: false });
    assert.equal(p.field('step-chill').checked, true);
  });

  test('the Print button prints once per press and never before it is pressed', () => {
    const p = standIn({ readyState: 'interactive' });
    initPage(p.doc);
    assert.equal(p.win.printed, 0);
    assert.equal(p.print.hidden, false);
    p.fire('print-sheet', 'click');
    p.fire('print-sheet', 'click');
    assert.equal(p.win.printed, 2);
  });

  test('the notes copy turns on when the script runs, so the printout uses it and not the textarea', () => {
    const p = standIn({ readyState: 'interactive' });
    assert.equal(p.notesPrint.hidden, true);
    initPage(p.doc);
    assert.equal(p.notesPrint.hidden, false);
  });
});

describe('T35 tester: notesForPrint()', () => {
  test('a line of spaces between notes counts as a blank line', () => {
    assert.equal(notesForPrint('Mash 66 °C\n   \n \t \n\nBoil 60 min'), 'Mash 66 °C\n\nBoil 60 min');
  });

  test('spaces at the start of a line are kept, so an indented list prints as typed', () => {
    assert.equal(notesForPrint('Hops:\n  Saaz 30 g\n  Saaz 20 g'), 'Hops:\n  Saaz 30 g\n  Saaz 20 g');
  });

  test('Thai notes with Windows line ends print as typed', () => {
    assert.equal(notesForPrint('แมชที่ 66 °C\r\n\r\n\r\nต้ม 60 นาที\r\n'), 'แมชที่ 66 °C\n\nต้ม 60 นาที');
  });

  test('never longer than what was typed', () => {
    for (const s of ['a\n\n\n\nb', '  x  \n', '\n\n', 'plain']) assert.ok(notesForPrint(s).length <= s.length, JSON.stringify(s));
  });
});

// ==========================================================================
// Review 2: typed lines take the place of ruled lines (ruledLines, 2d41580)
// ==========================================================================

describe('T35 tester, review 2: ruledLines()', () => {
  const lines = (n) => Array.from({ length: n }, (_, i) => `Line ${i + 1}`).join('\n');

  test('seven typed lines leave one ruled line', () => {
    assert.equal(ruledLines(lines(7), 8), 1);
  });

  test('exactly eight typed lines leave no ruled line', () => {
    assert.equal(ruledLines(lines(8), 8), 0);
  });

  test('more than eight typed lines leave no ruled line, up to the 1000-character limit in one-letter lines', () => {
    assert.equal(ruledLines(lines(9), 8), 0);
    const longest = notesForPrint(Array(600).fill('a').join('\n').slice(0, 1000));
    assert.equal(longest.split('\n').length, 500);
    assert.equal(ruledLines(longest, 8), 0);
  });

  test('never fewer than none, even with no ruled lines to give or a count below zero', () => {
    for (const total of [0, -1, -8]) {
      assert.equal(ruledLines('', total), 0, `empty notes, total ${total}`);
      assert.equal(ruledLines(lines(3), total), 0, `three lines, total ${total}`);
    }
  });

  test('for anything typed, the ruled lines left are eight less the printed lines, from 0 to 8, in whole lines', () => {
    // The page passes ruledLines() what notesForPrint() makes of the
    // textarea, so only its output needs to count right.
    const typed = [
      '', ' ', '\n\n\n', 'one', 'one\n', 'one\n\n\n\n', '\n\none', 'one\r\ntwo\r\n', 'one\rtwo', 'one\n\n\n\n\ntwo',
      'one\n \n\t\ntwo', 'แมช 66 °C\r\n\r\nต้ม 60 นาที', lines(5), `${lines(7)}\n\n\n`, lines(8), lines(40), 'x'.repeat(1000),
    ];
    for (const t of typed) {
      const printed = notesForPrint(t);
      const left = ruledLines(printed, 8);
      const printedLines = printed === '' ? 0 : printed.split('\n').length;
      assert.equal(left, Math.max(0, 8 - printedLines), JSON.stringify(t));
      assert.ok(Number.isInteger(left) && left >= 0 && left <= 8, `${JSON.stringify(t)} -> ${left}`);
    }
  });

  test('presses of Enter at the end of the notes take no ruled line away', () => {
    assert.equal(ruledLines(notesForPrint('Pitched at 24 °C.\n\n\n\n'), 8), ruledLines(notesForPrint('Pitched at 24 °C.'), 8));
  });
});

describe('T35 tester, review 2: the page script hides one ruled line per typed line', () => {
  test('the stand-in has the eight ruled lines of the page', () => {
    assert.equal(standIn({ readyState: 'interactive' }).rules.length, 8);
  });

  test('each typed line hides one ruled line, from the bottom, and deleting lines brings them back', () => {
    const p = standIn({ readyState: 'interactive' });
    initPage(p.doc);
    assert.equal(p.shownRules(), 8);
    for (let n = 1; n <= 10; n += 1) {
      p.typeNotes(Array.from({ length: n }, (_, i) => `Line ${i + 1}`).join('\n'));
      assert.equal(p.shownRules(), Math.max(0, 8 - n), `${n} lines`);
      assert.deepEqual(p.rules.map((r) => r.hidden), p.rules.map((_, i) => i >= Math.max(0, 8 - n)), `${n} lines: the top ones stay`);
    }
    p.typeNotes('One line');
    assert.equal(p.shownRules(), 7);
  });

  test('notes typed with Windows line ends and spare blank lines hide as many ruled lines as they print', () => {
    const p = standIn({ readyState: 'interactive' });
    initPage(p.doc);
    p.typeNotes('Mash 66 °C\r\n\r\n\r\n\r\nBoil 60 min\r\n\r\n');
    assert.equal(p.notesPrint.textContent, 'Mash 66 °C\n\nBoil 60 min');
    assert.equal(p.shownRules(), 5);
  });

  test('a fresh load that clears notes the browser put back brings every ruled line back', () => {
    const p = standIn({ readyState: 'interactive' });
    initPage(p.doc);
    p.field('notes').value = Array(12).fill('old').join('\n');
    p.fire('notes', 'input');
    assert.equal(p.shownRules(), 0);
    p.fire('window', 'pageshow', { persisted: false });
    assert.equal(p.field('notes').value, '');
    assert.equal(p.shownRules(), 8);
  });

  test('a page brought back from the back-forward cache keeps its notes and the ruled lines that match them', () => {
    // The page no longer says that leaving it clears the sheet (review 1).
    const p = standIn({ readyState: 'interactive' });
    initPage(p.doc);
    p.fire('window', 'pageshow', { persisted: false });
    p.typeNotes('One\nTwo\nThree');
    p.fire('window', 'pageshow', { persisted: true });
    assert.equal(p.field('notes').value, 'One\nTwo\nThree');
    assert.equal(p.notesPrint.textContent, 'One\nTwo\nThree');
    assert.equal(p.shownRules(), 5);
  });
});

// ==========================================================================
// Print and phone styles (site.css)
// ==========================================================================

/** Style rules as { selectors, decls, media }. */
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
      else {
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
const SHEET_SEL = /\.sheet|\.log-|\.checklist|site-main--sheet/;
const SHEET_RULES = RULES.filter((r) => r.selectors.some((s) => SHEET_SEL.test(s)));
const PRINT_RULES = RULES.filter((r) => r.media === 'print');
const COLOUR_PROPS = /^(color|background|background-color|border|border-(top|right|bottom|left)(-color)?|border-color|outline(-color)?|accent-color|text-decoration-color|fill|stroke)$/;

const ROOT_VARS = Object.fromEntries(Object.entries(RULES.find((r) => r.selectors.includes(':root') && r.decls['--navy']).decls).filter(([k]) => k.startsWith('--')));
const hex = (name) => ROOT_VARS[`--${name}`];
const lum = (h) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [lum(hex(a)), lum(hex(b))].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

describe('T35 tester: site.css for the sheet', () => {
  test('the sheet rules use brand colours only, by their names', () => {
    const brand = new Set(['navy', 'teal', 'teal-deep', 'sky', 'white', 'pale', 'line', 'muted']);
    for (const r of SHEET_RULES) {
      for (const [prop, value] of Object.entries(r.decls)) {
        if (!COLOUR_PROPS.test(prop)) continue;
        assert.doesNotMatch(value, /#[0-9a-f]{3,8}\b|rgb|hsl|\b(black|grey|gray|red|blue)\b/i, `${r.selectors.join(', ')} { ${prop}: ${value} }`);
        for (const m of value.matchAll(/var\(--([a-z-]+)\)/g)) assert.ok(brand.has(m[1]), `${prop}: ${value}`);
      }
    }
  });

  test('the sheet never sets text in hop teal or sky, which are too light for small text on white', () => {
    for (const r of SHEET_RULES) assert.doesNotMatch(r.decls.color ?? '', /--teal\)|--sky\)/, r.selectors.join(', '));
  });

  test('the text colours the sheet uses meet WCAG AA on the white page and the pale cards', () => {
    const textColours = new Set(SHEET_RULES.map((r) => r.decls.color?.match(/var\(--([a-z-]+)\)/)?.[1]).filter(Boolean));
    textColours.add('navy'); // body text, labels and headings
    for (const fg of textColours) {
      for (const bg of ['white', 'pale']) assert.ok(contrast(fg, bg) >= 4.5, `${fg} on ${bg}: ${contrast(fg, bg).toFixed(2)}:1`);
    }
  });

  test('no print rule forces a page break, and no paper size is fixed', () => {
    for (const r of PRINT_RULES) {
      for (const p of ['break-before', 'break-after', 'page-break-before', 'page-break-after']) {
        assert.doesNotMatch(r.decls[p] ?? '', /page|always|left|right/, `${r.selectors.join(', ')} { ${p} }`);
      }
    }
    assert.doesNotMatch(CSS, /@page\s*\{[^}]*\bsize\s*:/);
  });

  test('no fixed height in the sheet\'s print rules is taller than a few lines (the notes box is 10.5rem at most)', () => {
    for (const r of PRINT_RULES.filter((x) => SHEET_RULES.includes(x))) {
      for (const p of ['height', 'min-height']) {
        const v = r.decls[p];
        if (!v || v === '0') continue;
        const rem = Number(v.match(/^([\d.]+)rem$/)?.[1]);
        assert.ok(rem <= 10.5, `${r.selectors.join(', ')} { ${p}: ${v} }`);
      }
    }
  });

  test('the badge is printed as drawn: no rule sizes, filters or hides it in print, and it keeps width: auto', () => {
    for (const r of PRINT_RULES.filter((x) => x.selectors.some((s) => /\.logo|site-header|img/.test(s)))) {
      for (const p of ['width', 'height', 'filter', 'opacity', 'transform', 'object-fit', 'display', 'visibility']) {
        if (p === 'display' && r.selectors.every((s) => !/\.logo/.test(s))) continue;
        assert.equal(r.decls[p], undefined, `${r.selectors.join(', ')} { ${p} }`);
      }
    }
    const img = RULES.find((r) => r.media === null && r.selectors.includes('.logo img'));
    assert.equal(img.decls.width, 'auto');
    assert.equal(img.decls.height, 'var(--badge-height)');
  });

  test('no fixed width in the sheet\'s phone rules is wider than a card on a 320 px phone (246 px)', () => {
    // 320 px less the page gutters (2 x 1.25rem), the card padding (2 x 1rem)
    // and its borders: 246 px, 15.375rem.
    for (const r of SHEET_RULES.filter((x) => x.media === null)) {
      for (const p of ['width', 'min-width', '--box-short']) {
        const rem = Number(r.decls[p]?.match(/^([\d.]+)rem$/)?.[1]);
        if (Number.isFinite(rem)) assert.ok(rem <= 15.375, `${r.selectors.join(', ')} { ${p}: ${r.decls[p]} }`);
      }
    }
  });
});
