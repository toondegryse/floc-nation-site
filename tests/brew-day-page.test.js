// Tests for T35: the printable brew day sheet (docs/brew-day.html and
// docs/th/brew-day.html), its page script (docs/js/brew-day-page.js), its
// print styles (docs/css/site.css), its card and the new wording on the Tools
// page, and the words in COPY.md and THAI.md.
//
// The shared page checks in pages.test.js (head, CSP, labels, unique ids,
// the Thai twin's shape) and the menu checks in tools.test.js reach these
// pages too. The screen at 360 and 320 px and the printed PDFs (A4 and
// Letter, empty and filled in, both languages) were checked in Chromium
// outside npm test, which has no browser (see the T35 builder report).
// Node's built-in runner only; no packages.
//
// T42 (Tue 1 Dec) added the "How do you brew?" choice and each setup's
// steps. The checks here that listed the T35 fields, parts and steps, or
// said the script never touches the address, are brought up to date and
// marked T42; the new behaviour is tested in brew-day-t42.test.js.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { IDS, clearSheet, initPage, notesForPrint, ruledLines } from '../docs/js/brew-day-page.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = join(ROOT, 'docs');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const LANGS = ['en', 'th'];
const FILE = { en: 'brew-day.html', th: 'th/brew-day.html' };
const PAGE = { en: read('docs/brew-day.html'), th: read('docs/th/brew-day.html') };
const SCRIPT = read('docs/js/brew-day-page.js');
const CSS = read('docs/css/site.css').replace(/\/\*[\s\S]*?\*\//g, '');
const COPY_MD = read('COPY.md');
const THAI_MD = read('THAI.md');
const THAI = /[฀-๿]/;

// ---------- small HTML helpers (the pages are hand-written) ----------

const tags = (html) => html.match(/<[a-zA-Z][^>]*>/g) ?? [];
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;
const hasAttr = (tag, name) => new RegExp(`\\s${name}(\\s|=|>)`).test(tag);
const plain = (fragment) => fragment.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const mainOf = (html) => html.match(/<main\b[\s\S]*<\/main>/)?.[0] ?? '';
const navOf = (html) => html.match(/<nav class="site-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? '';
const cspTag = (html) => html.match(/<meta http-equiv="Content-Security-Policy"[^>]*>/)?.[0];
const byId = (html, id) => tags(html).find((t) => attr(t, 'id') === id);

/** An element from its start tag through its matching closing tag. */
function elementHtml(html, startTag) {
  const start = html.indexOf(startTag);
  if (start < 0) return '';
  const name = startTag.match(/^<([a-z]+)/i)[1];
  const re = new RegExp(`<${name}\\b|</${name}>`, 'gi');
  re.lastIndex = start;
  let depth = 0;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return html.slice(start, re.lastIndex);
  }
  return html.slice(start);
}

/** The text a screen reader reads for a label: hidden spans included. */
const labelText = (html, id) => {
  const forLabel = html.match(new RegExp(`<label\\b[^>]*\\sfor="${id}"[^>]*>([\\s\\S]*?)</label>`))?.[1];
  if (forLabel !== undefined) return plain(forLabel);
  // A checkbox wrapped in its label.
  const wrapped = [...html.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/g)].find((m) => m[1].includes(`id="${id}"`));
  return wrapped ? plain(wrapped[1]) : null;
};

// The sheet's fields, in page order, the same on both pages. T42 added the
// boxes and steps of the four setups (each setup shows its own; see
// brew-day-t42.test.js) and took out step-clean and step-sparge.
const TEXT_IDS = [
  'recipe', 'brew-date', 'batch-size',
  'biab-water', 'biab-strike-temp', 'all-in-one-water', 'all-in-one-strike-temp', 'three-vessel-water', 'three-vessel-strike-temp',
  'rest-1-temp', 'rest-1-time', 'rest-2-temp', 'rest-2-time', 'rest-3-temp', 'rest-3-time', 'mash-out-temp', 'mash-out-time',
  'all-in-one-sparge-water', 'all-in-one-sparge-temp', 'three-vessel-sparge-water', 'three-vessel-sparge-temp',
  'preboil-volume', 'preboil-gravity',
  'extract-steep-temp', 'extract-steep-time',
  'boil-length',
  ...[1, 2, 3, 4, 5].flatMap((n) => [`addition-${n}-name`, `addition-${n}-grams`, `addition-${n}-time`]),
  'extract-top-up-water', 'og', 'og-temp-c', 'yeast', 'pitch-temp-c',
];
const CHECKBOX_IDS = [
  'biab-heat-done', 'step-biab-mash-in', 'all-in-one-heat-done', 'step-all-in-one-mash-in', 'three-vessel-heat-done', 'step-mash-in',
  'rest-1-done', 'rest-2-done', 'rest-3-done', 'mash-out-done',
  'step-biab-lift', 'all-in-one-sparge-done', 'step-recirculate', 'three-vessel-sparge-done', 'preboil-done',
  'extract-steep-done', 'step-extract-lift', 'step-extract-add',
  ...[1, 2, 3, 4, 5].map((n) => `addition-${n}-done`), 'step-sanitise',
  'step-chill', 'extract-top-up-done', 'og-done', 'yeast-done', 'step-clean-up',
];
// The "How do you brew?" radio buttons (T42).
const RADIO_IDS = ['setup-biab', 'setup-all-in-one', 'setup-three-vessel', 'setup-extract'];
// Boxes for figures: a number keypad on a phone.
const FIGURE_IDS = TEXT_IDS.filter((id) => !['recipe', 'brew-date', 'yeast'].includes(id) && !/-name$/.test(id));
// T42: Steep, the extract part, after Mash. Only one of the two shows.
const PARTS = ['batch', 'mash', 'steep', 'boil', 'fermenter', 'notes'];

// ==========================================================================
// The pages
// ==========================================================================

for (const lang of LANGS) {
  const html = PAGE[lang];
  const file = FILE[lang];
  const main = mainOf(html);
  const other = lang === 'en' ? 'th' : 'en';
  const dir = lang === 'en' ? '' : 'th/';

  describe(`${file}: the page (T35)`, () => {
    test(`sets lang="${lang}", keeps noindex and has the calculator page's CSP word for word`, () => {
      assert.match(html, new RegExp(`^<!doctype html>\\s*<html lang="${lang}">`));
      assert.deepEqual(html.match(/<meta name="robots"[^>]*>/g), ['<meta name="robots" content="noindex">']);
      assert.ok(cspTag(html));
      assert.equal(cspTag(html), cspTag(read(`docs/${dir}calculator.html`)));
      assert.match(cspTag(html), /form-action 'none'/);
    });

    test('the title and the heading name the sheet', () => {
      const name = lang === 'en' ? 'Brew day sheet' : 'ใบบันทึกวันต้ม';
      assert.equal(html.match(/<title>([^<]*)<\/title>/)[1], `${name} · Floc Nation`);
      assert.equal(plain(html.match(/<h1>([\s\S]*?)<\/h1>/)[1]), name);
    });

    test('loads brew-day-page.js as an ES module, and no other script', () => {
      const scripts = tags(html).filter((t) => /^<script\b/.test(t));
      assert.deepEqual(scripts.map((t) => attr(t, 'src')), [lang === 'en' ? 'js/brew-day-page.js' : '../js/brew-day-page.js']);
      assert.equal(attr(scripts[0], 'type'), 'module');
      assert.ok(existsSync(join(DOCS, 'js', 'brew-day-page.js')));
    });

    test('the menu is the other tool pages\' menu, with Tools as the current section and the switch to its twin', () => {
      const nav = (h) => navOf(h).replace(/href="[^"]*" hreflang/, 'hreflang');
      assert.equal(nav(html), nav(read(`docs/${dir}units.html`)));
      assert.deepEqual(html.match(/aria-current="[^"]*"/g), ['aria-current="true"']);
      assert.match(navOf(html), /<a href="tools\.html" aria-current="true">/);
      const twin = lang === 'en' ? 'th/brew-day\\.html' : '\\.\\./brew-day\\.html';
      assert.match(navOf(html), new RegExp(`<li class="site-nav__lang"><a href="${twin}" hreflang="${other}" lang="${other}">${lang === 'en' ? 'ไทย' : 'English'}</a></li>`));
      assert.equal(html.match(/<link rel="alternate" hreflang="en" href="([^"]+)">/)?.[1], lang === 'en' ? 'brew-day.html' : '../brew-day.html');
      assert.equal(html.match(/<link rel="alternate" hreflang="th" href="([^"]+)">/)?.[1], lang === 'en' ? 'th/brew-day.html' : 'brew-day.html');
    });

    test('has the skip link, header and footer of the unit converter page', () => {
      const same = (h) => h.replace(/<li class="site-nav__lang"><a href="[^"]*"/, '');
      const head = (h) => same(h.match(/<a class="skip-link"[\s\S]*?<\/header>/)?.[0] ?? '');
      const units = read(`docs/${dir}units.html`);
      assert.ok(head(html).length > 0);
      assert.equal(head(html), head(units));
      assert.equal(html.match(/<footer[\s\S]*?<\/footer>/)?.[0], units.match(/<footer[\s\S]*?<\/footer>/)?.[0]);
    });

    test('the parts come in brew day order, each a card with its h2: the batch, mash, boil, into the fermenter, notes', () => {
      // T42: Steep (extract) sits after Mash and starts hidden, as Brew in a
      // bag is the setup the page opens with; the "How do you brew?" part,
      // after The batch, has its h2 in its legend (brew-day-t42.test.js).
      const parts = [...main.matchAll(/<section class="card card--accent sheet__part( sheet__part--notes)?" aria-labelledby="(\w+)-heading"( hidden)?>/g)]
        .map((m) => [m[2], Boolean(m[1])]);
      assert.deepEqual(parts.map(([p]) => p), PARTS);
      assert.deepEqual(parts.filter(([, notes]) => notes).map(([p]) => p), ['notes'], 'only the notes part may run on to another page in print');
      for (const p of PARTS) assert.match(main, new RegExp(`<h2 class="card__title" id="${p}-heading">[^<]+</h2>`));
      const headings = [...html.matchAll(/<(h[1-6])\b[^>]*>/g)].map((m) => m[1]);
      assert.deepEqual(headings, ['h1', ...PARTS.map(() => 'h2'), 'h2'], 'one h1, then one h2 per part and one for the setup choice');
    });

    test('has every field the ticket asks for: recipe, batch size, mash and boil steps with times and temperatures, OG and its temperature, yeast and pitch temperature, notes', () => {
      const ids = tags(main).filter((t) => /^<(input|textarea)\b/.test(t)).map((t) => attr(t, 'id'));
      assert.deepEqual([...ids].sort(), [...RADIO_IDS, ...CHECKBOX_IDS, ...TEXT_IDS, 'notes'].sort(), 'no field missing or extra (T42: the setup radios and steps too)');
      assert.deepEqual(ids.filter((id) => RADIO_IDS.includes(id)), RADIO_IDS, 'radio buttons in page order');
      assert.deepEqual(ids.filter((id) => TEXT_IDS.includes(id)), TEXT_IDS, 'boxes in page order');
      assert.deepEqual(ids.filter((id) => CHECKBOX_IDS.includes(id)), CHECKBOX_IDS, 'checkboxes in page order');
      assert.equal(ids.at(-1), 'notes', 'notes last');
      // Three mash rests and the mash out, each with a temperature and a time;
      // five additions, each with a name, grams and a time.
      assert.equal(ids.filter((id) => /^(rest-\d|mash-out)-temp$/.test(id)).length, 4);
      assert.equal(ids.filter((id) => /^addition-\d-name$/.test(id)).length, 5);
    });

    test('the units after the boxes are metric: litres, °C, minutes and grams', () => {
      const unitAfter = (id) => html.match(new RegExp(`id="${id}"[^>]*>\\s*<span class="log-field__unit" aria-hidden="true">([^<]+)</span>`))?.[1];
      const U = lang === 'en' ? { L: 'L', min: 'min', g: 'g' } : { L: 'ลิตร', min: 'นาที', g: 'กรัม' };
      assert.equal(unitAfter('batch-size'), U.L);
      for (const id of ['rest-1-temp', 'rest-2-temp', 'rest-3-temp', 'mash-out-temp', 'og-temp-c', 'pitch-temp-c']) assert.equal(unitAfter(id), '°C', id);
      for (const id of ['rest-1-time', 'rest-2-time', 'rest-3-time', 'mash-out-time', 'boil-length', 'addition-1-time', 'addition-5-time']) assert.equal(unitAfter(id), U.min, id);
      for (const n of [1, 2, 3, 4, 5]) assert.equal(unitAfter(`addition-${n}-grams`), U.g);
      assert.doesNotMatch(plain(main), /°F|gallon|ounce|\boz\b|\blb\b|psi|แกลลอน|ออนซ์|ปอนด์/, 'no US units on the sheet');
    });

    test('every box is a plain text box with a label, autocomplete="off", a length limit and nothing filled in', () => {
      for (const id of TEXT_IDS) {
        const t = byId(html, id);
        assert.match(t ?? '', /^<input\b/, `#${id}`);
        assert.equal(attr(t, 'type'), 'text', `#${id} type`);
        assert.equal(attr(t, 'autocomplete'), 'off', `#${id} autocomplete`);
        assert.equal(attr(t, 'spellcheck'), 'false', `#${id} spellcheck`);
        assert.ok(Number(attr(t, 'maxlength')) > 0, `#${id} maxlength`);
        for (const a of ['value', 'name', 'placeholder', 'required', 'pattern', 'form', 'tabindex', 'autofocus']) assert.ok(!hasAttr(t, a), `#${id} has ${a}`);
        assert.ok(labelText(html, id), `#${id} has a label`);
        assert.equal(attr(t, 'inputmode'), FIGURE_IDS.includes(id) ? 'decimal' : null, `#${id} inputmode`);
      }
      const notes = byId(html, 'notes');
      assert.match(notes, /^<textarea\b/);
      assert.equal(attr(notes, 'autocomplete'), 'off');
      assert.ok(Number(attr(notes, 'maxlength')) > 0);
      assert.ok(!hasAttr(notes, 'name'));
      assert.match(html, /<textarea [^>]*><\/textarea>/, 'the notes start empty');
      assert.ok(labelText(html, 'notes'));
    });

    test('the length limits keep what is typed within its printed line (measured in Chromium on A4 and Letter)', () => {
      const max = (id) => Number(attr(byId(html, id), 'maxlength'));
      assert.ok(max('recipe') <= 50, 'recipe');
      assert.ok(max('brew-date') <= 16, 'brew date');
      assert.ok(max('yeast') <= 28, 'yeast');
      for (let n = 1; n <= 5; n += 1) assert.ok(max(`addition-${n}-name`) <= 36, `addition ${n}`);
      for (const id of FIGURE_IDS) assert.ok(max(id) <= 6, `${id}: six characters at most, like 1.0525`);
      assert.match(byId(html, 'brew-date'), /class="log-field__input--date"/);
      assert.match(byId(html, 'og'), /class="log-field__input--gravity"/);
    });

    test('every checkbox has a label that says what it ticks, and starts unticked', () => {
      for (const id of CHECKBOX_IDS) {
        const t = byId(html, id);
        assert.equal(attr(t, 'type'), 'checkbox', `#${id}`);
        for (const a of ['checked', 'name', 'value', 'tabindex', 'autofocus']) assert.ok(!hasAttr(t, a), `#${id} has ${a}`);
        const label = labelText(html, id);
        assert.ok(label && label.length > 1, `#${id} label: ${label}`);
      }
      const labels = CHECKBOX_IDS.map((id) => labelText(html, id));
      assert.equal(new Set(labels).size, labels.length, 'every checkbox has its own name');
      const boxLabels = TEXT_IDS.map((id) => labelText(html, id));
      assert.equal(new Set(boxLabels).size, boxLabels.length, 'every box has its own name');
    });

    test('every box and the notes show their own label, tied to them, and the name a screen reader hears starts with it', () => {
      // T35 review 1: the rests, mash out, additions, OG, yeast and notes had
      // only a visually hidden label. Now each shows a short one (Temp, Time,
      // Amount, OG reading, ...); its hidden words add the row and the unit.
      for (const id of [...TEXT_IDS, 'notes']) {
        const m = html.match(new RegExp(`<label\\b([^>]*)\\sfor="${id}"[^>]*>([\\s\\S]*?)</label>`));
        assert.ok(m, `#${id} has a label with for=`);
        assert.doesNotMatch(m[1], /visually-hidden/, `#${id}: the label shows`);
        const shownText = plain(m[2].replace(/<span class="visually-hidden">[^<]*<\/span>/g, ''));
        assert.ok(shownText.length > 1, `#${id}: the label has words that show`);
        const heard = labelText(html, id).replace(/\s+/g, '');
        if (id === 'notes') assert.ok(heard.includes(shownText.replace(/\s+/g, '')), `#${id}: "${heard}" holds "${shownText}"`);
        else assert.ok(heard.startsWith(shownText.replace(/\s+/g, '')), `#${id}: "${heard}" starts with "${shownText}"`);
      }
    });

    test('screen readers hear each box with its row and unit, and each checkbox with what it ticks', () => {
      // labelText() puts a space where a tag was; a browser joins the words.
      const name = (id) => labelText(html, id).replace(/\s+([,:])/g, '$1');
      if (lang === 'en') {
        assert.equal(name('rest-1-temp'), 'Temp for Rest 1, in °C');
        assert.equal(name('mash-out-time'), 'Time for Mash out, in minutes');
        assert.equal(name('addition-3-name'), 'Addition 3: hop or other addition');
        assert.equal(name('addition-3-grams'), 'Amount for Addition 3, in grams');
        assert.equal(name('addition-3-time'), 'Time for Addition 3, in minutes left in the boil');
        assert.equal(name('og'), 'OG reading, the starting gravity');
        assert.equal(name('og-temp-c'), 'Sample temperature in °C');
        assert.equal(name('yeast'), 'Yeast name');
        assert.equal(name('notes'), 'Notes: What went well, and what to change next time');
        assert.equal(name('rest-2-done'), 'Rest 2 done');
      }
      for (const id of [...TEXT_IDS, ...CHECKBOX_IDS, 'notes']) assert.equal(THAI.test(name(id)), lang === 'th', `#${id}: ${name(id)}`);
    });

    test('a row that repeats the boxes of the row above is marked, for the printed column heads', () => {
      // T42: a setup's own rows may start hidden (<li class="log-row" hidden>).
      const rowOf = (id) => {
        const at = main.indexOf(`id="${id}"`);
        return main.slice(main.lastIndexOf('<li ', at), at).match(/^<li class="([^"]*)"(?: hidden)?>/)[1];
      };
      for (const id of ['rest-1-done', 'rest-2-done', 'rest-3-done', 'mash-out-done']) assert.equal(rowOf(id), 'log-row log-row--step', id);
      for (const n of [1, 2, 3, 4, 5]) assert.equal(rowOf(`addition-${n}-done`), 'log-row log-row--addition');
      // T42's rows with boxes have boxes of their own, so they keep their labels on paper.
      const own = ['biab-heat-done', 'all-in-one-heat-done', 'three-vessel-heat-done', 'all-in-one-sparge-done', 'three-vessel-sparge-done', 'preboil-done', 'extract-steep-done', 'extract-top-up-done'];
      for (const id of ['og-done', 'yeast-done', 'step-mash-in', 'step-biab-lift', ...own]) assert.equal(rowOf(id), 'log-row', id);
    });

    test('no form, no submit, nothing named for sending: nothing typed is stored or sent', () => {
      assert.doesNotMatch(html, /<form\b|type="submit"|formaction|\saction=|\smethod=/i);
      // T42: the four setup radio buttons share a name, so they work as one
      // group (one Tab stop, arrow keys). With no form, nothing is sent.
      assert.deepEqual(main.match(/\sname="[^"]*"/g), RADIO_IDS.map(() => ' name="setup"'));
      for (const id of RADIO_IDS) assert.equal(attr(byId(html, id), 'name'), 'setup', id);
      assert.equal(tags(html).filter((t) => /^<button\b/.test(t)).length, 1, 'one button');
      assert.equal(byId(html, IDS.print), '<button type="button" id="print-sheet" hidden>');
    });

    test('the Print button starts hidden (the script shows it) and sits outside the sheet, in a no-print block', () => {
      const actions = elementHtml(html, '<div class="no-print sheet__actions">');
      assert.ok(actions.includes(`id="${IDS.print}"`));
      assert.ok(main.indexOf('id="print-sheet"') > main.indexOf('id="notes"'), 'after the notes');
      assert.equal(plain(actions), lang === 'en' ? 'Print the sheet' : 'พิมพ์ใบบันทึก');
    });

    test('the notes have a print copy that starts hidden and empty, then the ruled lines', () => {
      const notesPart = elementHtml(html, '<section class="card card--accent sheet__part sheet__part--notes" aria-labelledby="notes-heading">');
      assert.match(notesPart, /<\/h2>\s*<label class="hint sheet__prompt" for="notes">/, 'the notes label comes straight after the heading');
      assert.match(notesPart, /<div class="print-only sheet__copy" id="notes-print" hidden><\/div>\s*<textarea id="notes" class="sheet__textarea"/, 'the copy sits just before the textarea');
      assert.doesNotMatch(byId(html, 'notes'), /aria-describedby/, 'the question is the label now, not a hint');
      const lines = notesPart.match(/<div class="print-only sheet__lines" id="notes-lines" aria-hidden="true">((?:<span><\/span>)+)<\/div>/);
      assert.ok(lines, 'ruled lines for notes written by hand');
      assert.ok(lines[1].match(/<span>/g).length >= 6, 'at least six lines');
    });

    test('the intro, the lead and the links are kept off the paper; the parts of the sheet print', () => {
      const intro = main.slice(main.indexOf('</h1>'), main.indexOf('<div class="sheet"'));
      const paragraphs = tags(intro).filter((t) => /^<p\b/.test(t));
      assert.ok(paragraphs.length >= 3);
      for (const p of paragraphs) assert.match(p, /\bno-print\b/, p);
      assert.match(main, /<main id="main" class="site-main site-main--sheet">|<div class="container">/);
      assert.match(html, /<main id="main" class="site-main site-main--sheet">/, 'the main area marks the sheet page, for the print footer rule');
      const sheet = elementHtml(html, '<div class="sheet" id="sheet">');
      // T42: but the setup choice, which prints as the setup line in The batch.
      assert.deepEqual(tags(sheet).filter((t) => /no-print/.test(t)), ['<div class="card card--accent sheet__part sheet__setup no-print" id="setup-part" hidden>'], 'nothing else in the sheet itself is no-print');
      // The OG hint with its links is a .hint, which print hides.
      assert.match(byId(html, 'og-hint'), /class="hint log-row__hint"/);
      for (const a of tags(sheet).filter((t) => /^<a\b/.test(t))) {
        const at = sheet.indexOf(a);
        assert.ok(sheet.lastIndexOf('<p class="hint', at) > sheet.lastIndexOf('</p>', at), `${a} sits in a hint`);
      }
    });

    test('the links help with the OG and US recipes, stay in this language and open in a new tab, which a screen reader hears', () => {
      const links = [...main.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ tag: `<a${m[1]}>`, text: m[2] }));
      assert.deepEqual(links.map((l) => attr(l.tag, 'href')), ['units.html', 'abv.html', 'refractometer.html']);
      for (const l of links) {
        assert.equal(attr(l.tag, 'target'), '_blank');
        assert.equal(attr(l.tag, 'rel'), 'noopener noreferrer');
        assert.ok(existsSync(join(DOCS, dir, attr(l.tag, 'href'))));
        assert.match(l.text, lang === 'en' ? /<span class="visually-hidden">, opens in a new tab<\/span>$/ : /<span class="visually-hidden"> เปิดในแท็บใหม่<\/span>$/);
      }
      assert.match(plain(main), lang === 'en' ? /Links to the other tools open in a new tab/ : /ลิงก์ไปยังเครื่องมืออื่นจะเปิดในแท็บใหม่/);
    });

    test('the page says plainly that nothing typed is saved or sent, and that reloading or closing the page clears the sheet', () => {
      // Not "leaving": a browser that keeps the page in its back-forward
      // cache shows the sheet still filled in after Back (T35 review 1).
      const text = plain(main);
      if (lang === 'en') {
        assert.match(text, /Nothing you type is saved or sent\./);
        assert.match(text, /Reloading or closing the page clears the sheet, so print it first\./);
        assert.match(text, /Boxes you leave empty print as lines to write on\./);
        assert.doesNotMatch(text, /leaving the page/);
      } else {
        assert.match(text, /สิ่งที่คุณพิมพ์จะไม่ถูกบันทึกหรือส่งไปที่ไหน/);
        assert.match(text, /ถ้าโหลดหน้าใหม่หรือปิดหน้านี้ ทุกอย่างในใบบันทึกจะหายไป จึงควรพิมพ์ออกมาก่อน/);
        assert.doesNotMatch(text, /ออกจากหน้านี้/);
      }
    });

    test('no tabindex or autofocus: the keyboard follows the page order', () => {
      assert.doesNotMatch(html, /\stabindex=|\sautofocus\b/);
    });
  });
}

describe('th/brew-day.html has the same elements and ids as brew-day.html', () => {
  test('the same ids, in the same order', () => {
    const ids = (html) => tags(html).map((t) => attr(t, 'id')).filter(Boolean);
    assert.deepEqual(ids(PAGE.th), ids(PAGE.en));
  });

  test('the same classes, labels and ARIA wiring, tag for tag', () => {
    const shape = (html) => tags(html).map((t) => t.replace(/\s(lang|href|src|content|aria-label|hreflang)="[^"]*"/g, ''));
    assert.deepEqual(shape(PAGE.th), shape(PAGE.en));
  });
});

describe('brew-day.html: the English words', () => {
  const html = PAGE.en;
  const main = mainOf(html);

  test('the opening line and the description', () => {
    assert.equal(html.match(/<p class="lead no-print">([^<]*)<\/p>/)[1], 'A checklist and log for brew day. Print it blank, or fill it in here first.');
    assert.equal(html.match(/<meta name="description" content="([^"]*)">/)[1], 'A printable checklist and log for brew day: mash steps, boil and hop additions, OG, yeast and notes.');
  });

  test('the checklist covers a brew day in order: clean, mash in, rests, mash out, sparge, boil and additions, sanitise, chill, OG, pitch, clean up', () => {
    // T42: as the page opens, with Brew in a bag: heat the water, bag in and
    // mash in, rests, mash out, lift the bag, pre-boil. Each setup's order is
    // checked in brew-day-t42.test.js.
    const labels = CHECKBOX_IDS.map((id) => labelText(html, id));
    const order = [/^Heat the full volume/, /^Put the bag in, mash in/, /^Rest 1/, /^Mash out/, /^Lift the bag/, /^Pre-boil/, /^Addition 1/, /sanitise the fermenter/, /^Chill the wort/, /^OG/, /^Yeast/, /^Clean up/];
    let at = -1;
    for (const re of order) {
      const i = labels.findIndex((l, k) => k > at && re.test(l));
      assert.ok(i > at, `${re} after the step before it`);
      at = i;
    }
  });

  test('the additions line says how the times count', () => {
    assert.equal(plain(byId(html, 'additions-note') ? html.match(/<p class="sheet__caption" id="additions-note">([^<]*)<\/p>/)[1] : ''), 'Hops and other additions. The time is minutes left in the boil: 60 at the start of a 60-minute boil, 0 at flame-out.');
    for (let n = 1; n <= 5; n += 1) assert.equal(attr(byId(html, `addition-${n}-name`), 'aria-describedby'), 'additions-note');
  });

  test('brand voice: short sentences, no exclamation marks, no hype or selling words', () => {
    // Sentences as they show on the page; the screen-reader-only words are
    // checked with the hype words below.
    const visible = main.replace(/<span class="visually-hidden">[^<]*<\/span>/g, '');
    const blocks = [...visible.matchAll(/<(h[1-6]|p|label|button)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => plain(m[2])).filter(Boolean);
    blocks.push(...[...main.matchAll(/<span class="visually-hidden">([^<]*)<\/span>/g)].map((m) => m[1].trim()));
    blocks.push(html.match(/<meta name="description" content="([^"]*)">/)[1]);
    const all = blocks.join(' ');
    assert.doesNotMatch(all, /!/);
    assert.doesNotMatch(all, /\b(amazing|awesome|ultimate|best|powerful|easy|simple|free|buy|sell|price|prices|shop|order|perfect)\b/i);
    for (const s of blocks.flatMap((b) => b.split(/(?<=[.?])\s+/))) assert.ok(s.split(/\s+/).length <= 20, `${s.split(/\s+/).length} words: ${s}`);
  });

  test('every piece of text is English, and Floc Nation is spelled without a K', () => {
    const pieces = main.replace(/<!--[\s\S]*?-->/g, '').split(/<[^>]*>/).map((s) => s.trim()).filter(Boolean);
    for (const p of pieces) assert.ok(!THAI.test(p), p);
    assert.doesNotMatch(html, /flock/i);
  });
});

// ==========================================================================
// The page script
// ==========================================================================

describe('brew-day-page.js: nothing is stored or sent', () => {
  const code = SCRIPT.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

  test('uses no storage, cookies, network, address or history', () => {
    assert.doesNotMatch(code, /localStorage|sessionStorage|indexedDB|caches\b|document\.cookie|cookieStore/);
    assert.doesNotMatch(code, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|navigator\./);
    // T42: the setup is kept in the address after the #. The script reads
    // location.hash and changes it with history.replaceState only: no new
    // history entry, no page load, no other part of the address.
    assert.doesNotMatch(code, /pushState|location\s*(\.\s*\w+\s*)?=(?!=)|\.(assign|reload)\(|location\??\.replace\(/);
    assert.deepEqual([...new Set([...code.matchAll(/\b(location|history)\??\.(\w+)/g)].map((m) => `${m[1]}.${m[2]}`))].sort(), ['history.replaceState', 'history.state', 'location.hash']);
  });

  test('writes text only as text: no innerHTML, no eval, no import of other code', () => {
    assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function|setTimeout\(\s*['"`]/);
    assert.doesNotMatch(code, /^\s*import\b/m);
    assert.match(code, /notesPrint\.textContent = text/);
  });

  test('writes no words of its own, so i18n.js has nothing for it', () => {
    const strings = [...code.matchAll(/'([^'\n]*)'/g)].map((m) => m[1]);
    for (const s of strings) assert.ok(!/[A-Za-z]{3,} [A-Za-z]{3,}/.test(s), `a sentence in the script: ${s}`);
    assert.doesNotMatch(read('docs/js/i18n.js'), /brew-?day/i);
  });
});

describe('brew-day-page.js: notesForPrint()', () => {
  test('keeps the words as typed', () => {
    assert.equal(notesForPrint('Mash pH 5.3.\nBoil-over at 10 min.'), 'Mash pH 5.3.\nBoil-over at 10 min.');
    assert.equal(notesForPrint('ค่า pH 5.3\nล้นหม้อ'), 'ค่า pH 5.3\nล้นหม้อ');
    assert.equal(notesForPrint('<b>not html</b> & 1 < 2'), '<b>not html</b> & 1 < 2');
  });

  test('drops blank lines at the start and end, and keeps any run of blank lines to one', () => {
    assert.equal(notesForPrint('\n\nFirst\n\n\n\n\nSecond\n\n\n'), 'First\n\nSecond');
    assert.equal(notesForPrint('First  \n \t\n\n\nSecond'), 'First\n\nSecond');
    assert.equal(notesForPrint('a\r\nb\rc'), 'a\nb\nc');
  });

  test('empty, blank or missing notes give an empty string, so only the ruled lines print', () => {
    for (const v of ['', '   ', '\n\n\n', undefined, null]) assert.equal(notesForPrint(v), '');
  });
});

describe('brew-day-page.js: ruledLines()', () => {
  test('empty notes keep every ruled line', () => {
    assert.equal(ruledLines('', 8), 8);
  });

  test('each typed line takes the place of one ruled line, the blank line between paragraphs too', () => {
    assert.equal(ruledLines('Mash pH 5.3.', 8), 7);
    assert.equal(ruledLines(notesForPrint('Chilled to 24 °C.\n\n\n\nPitched at 24 °C.\n'), 8), 5);
    assert.equal(ruledLines('ค่า pH 5.3\nล้นหม้อ', 8), 6);
  });

  test('notes as long as the area or longer print no ruled lines, never fewer than none', () => {
    assert.equal(ruledLines(Array(8).fill('x').join('\n'), 8), 0);
    assert.equal(ruledLines(Array(40).fill('x').join('\n'), 8), 0);
    assert.equal(ruledLines('x', 0), 0);
  });
});

// A stand-in DOM, just enough for brew-day-page.js.
class FakeElement {
  constructor(id, props = {}) {
    Object.assign(this, { id, hidden: false, value: '', checked: false, type: 'text', textContent: '', listeners: {} }, props);
  }
  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }
  dispatch(type, event = {}) {
    for (const fn of this.listeners[type] ?? []) fn(event);
  }
}

function fakePage({ readyState = 'interactive' } = {}) {
  const boxes = TEXT_IDS.map((id) => new FakeElement(id));
  const checks = CHECKBOX_IDS.map((id) => new FakeElement(id, { type: 'checkbox' }));
  const notes = new FakeElement('notes', { type: 'textarea' });
  const fields = [...checks, ...boxes, notes];
  const sheet = new FakeElement('sheet');
  sheet.querySelectorAll = (sel) => {
    assert.equal(sel, 'input, textarea');
    return fields;
  };
  const notesPrint = new FakeElement('notes-print', { hidden: true });
  const rules = Array.from({ length: 8 }, (_, i) => new FakeElement(`rule-${i}`));
  const notesLines = new FakeElement('notes-lines', { children: rules });
  const print = new FakeElement('print-sheet', { hidden: true });
  const win = new FakeElement('window');
  win.printed = 0;
  win.print = () => {
    win.printed += 1;
  };
  const all = { sheet, notes, 'notes-print': notesPrint, 'notes-lines': notesLines, 'print-sheet': print };
  const doc = { readyState, defaultView: win, getElementById: (id) => all[id] ?? fields.find((f) => f.id === id) ?? null };
  /** The brewer types in a field: the field changes, then input bubbles to the sheet. */
  const type = (field, value) => {
    if (field.type === 'checkbox') field.checked = value;
    else field.value = value;
    field.dispatch('input');
    sheet.dispatch('input');
  };
  return { doc, win, sheet, fields, boxes, checks, notes, notesPrint, rules, print, type };
}

describe('brew-day-page.js: initPage() on a stand-in page', () => {
  test('the ids are the ones on both pages', () => {
    for (const lang of LANGS) for (const id of Object.values(IDS)) assert.ok(byId(PAGE[lang], id), `${FILE[lang]} #${id}`);
  });

  test('shows the Print button, and a click prints the page once', () => {
    const p = fakePage();
    initPage(p.doc);
    assert.equal(p.print.hidden, false);
    p.print.dispatch('click');
    assert.equal(p.win.printed, 1);
  });

  test('keeps the Print button hidden when the browser can\'t print', () => {
    const p = fakePage();
    p.win.print = undefined;
    initPage(p.doc);
    assert.equal(p.print.hidden, true);
  });

  test('copies the notes into the print copy as they are typed, and turns the copy on', () => {
    const p = fakePage();
    initPage(p.doc);
    assert.equal(p.notesPrint.hidden, false);
    assert.equal(p.notesPrint.textContent, '');
    p.type(p.notes, 'Chilled to 24 °C.\n\n\n\nPitched at 24 °C.\n');
    assert.equal(p.notesPrint.textContent, 'Chilled to 24 °C.\n\nPitched at 24 °C.');
    p.type(p.notes, '');
    assert.equal(p.notesPrint.textContent, '');
  });

  test('typed lines take the place of ruled lines on the printout, and come back as the notes get shorter', () => {
    const p = fakePage();
    const shown = () => p.rules.filter((r) => !r.hidden).length;
    initPage(p.doc);
    assert.equal(shown(), 8, 'all eight under empty notes');
    p.type(p.notes, 'Mash pH 5.3.\nBoil-over at 10 min.\n\nNext time: less heat.');
    assert.equal(shown(), 4);
    assert.deepEqual(p.rules.map((r) => r.hidden), [false, false, false, false, true, true, true, true], 'the first ones stay');
    p.type(p.notes, Array(30).fill('A line.').join('\n'));
    assert.equal(shown(), 0, 'long notes: no ruled lines left to spill on to a page of their own');
    p.type(p.notes, '');
    assert.equal(shown(), 8);
  });

  test('the ruled lines come back on a fresh load, with the notes cleared', () => {
    const p = fakePage();
    initPage(p.doc);
    p.notes.value = Array(10).fill('old').join('\n');
    p.notes.dispatch('input');
    assert.equal(p.rules.filter((r) => !r.hidden).length, 0);
    p.win.dispatch('pageshow', { persisted: false });
    assert.equal(p.rules.filter((r) => !r.hidden).length, 8);
  });

  test('a fresh load clears whatever the browser put back: every box, checkbox and the notes', () => {
    const p = fakePage();
    initPage(p.doc);
    // The browser restores fields without firing input events.
    p.boxes[0].value = 'Saison';
    p.checks[3].checked = true;
    p.notes.value = 'old notes';
    p.win.dispatch('pageshow', { persisted: false });
    assert.deepEqual(p.fields.filter((f) => f.checked || f.value !== ''), []);
    assert.equal(p.notesPrint.textContent, '');
  });

  test('what the brewer typed before the page finished loading stays', () => {
    const p = fakePage();
    initPage(p.doc);
    p.type(p.boxes[0], 'Saison');
    p.type(p.checks[0], true);
    p.win.dispatch('pageshow', { persisted: false });
    assert.equal(p.boxes[0].value, 'Saison');
    assert.equal(p.checks[0].checked, true);
  });

  test('a page brought back whole from the back-forward cache keeps what it had', () => {
    const p = fakePage();
    initPage(p.doc);
    p.boxes[1].value = '6 Dec';
    p.win.dispatch('pageshow', { persisted: true });
    assert.equal(p.boxes[1].value, '6 Dec');
  });

  test('if the page had already loaded when the script ran, it clears straight away', () => {
    const p = fakePage({ readyState: 'complete' });
    p.checks[0].checked = true;
    initPage(p.doc);
    assert.equal(p.checks[0].checked, false);
  });

  test('clearSheet() says how many fields it changed', () => {
    const p = fakePage();
    p.boxes[2].value = '20';
    p.checks[1].checked = true;
    assert.equal(clearSheet(p.sheet), 2);
    assert.equal(clearSheet(p.sheet), 0);
  });

  test('a page without the sheet is left alone', () => {
    const doc = { readyState: 'interactive', defaultView: { addEventListener() { throw new Error('should not listen'); } }, getElementById: () => null };
    assert.doesNotThrow(() => initPage(doc));
  });
});

// ==========================================================================
// Print styles (site.css)
// ==========================================================================

/** Every style rule: { selectors, decls, media }. */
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
const PRINT = RULES.filter((r) => r.media === 'print');
const SCREEN = RULES.filter((r) => r.media !== 'print');
const printDecl = (selector, prop) => PRINT.filter((r) => r.selectors.includes(selector) && r.decls[prop] !== undefined).at(-1)?.decls[prop];
const hiddenInPrint = new Set(PRINT.filter((r) => r.decls.display === 'none').flatMap((r) => r.selectors));

describe('site.css: the brew day sheet in print (T35)', () => {
  test('the menu, the skip link, the intro (.no-print), the hints and the footer stay off the paper', () => {
    for (const s of ['.site-nav', '.skip-link', '.no-print', '.hint', '.site-main--sheet ~ .site-footer']) assert.ok(hiddenInPrint.has(s), `${s} is display: none in print`);
  });

  test('the footer rule reaches only the sheet page: the other pages keep their printed tagline', () => {
    const marked = ['index.html', 'tools.html', 'calculator.html', 'abv.html', 'keg.html', 'refractometer.html', 'units.html', 'brew-day.html']
      .flatMap((f) => [f, `th/${f}`])
      .filter((f) => read(`docs/${f}`).includes('site-main--sheet'));
    assert.deepEqual(marked, ['brew-day.html', 'th/brew-day.html']);
  });

  test('the badge prints: nothing hides the header or the badge, and the sheet rules don\'t touch it', () => {
    for (const s of ['.site-header', '.logo', '.logo img', 'h1', '.site-main', '.sheet', '.sheet__part', '.checklist', '.log-row', '.log-field']) {
      assert.ok(!hiddenInPrint.has(s), `${s} prints`);
    }
    for (const r of PRINT.filter((x) => x.selectors.some((s) => /sheet|log-|checklist/.test(s)))) {
      assert.ok(!r.selectors.some((s) => /logo|img|site-header/.test(s)), r.selectors.join(', '));
    }
    assert.equal(printDecl(':root', '--badge-height'), '5rem', 'the badge prints at the bottling card\'s size');
  });

  test('each part but the notes stays whole on a page, under a teal rule like the bottling card', () => {
    assert.equal(printDecl('.sheet__part', 'break-inside'), 'avoid');
    assert.equal(printDecl('.sheet__part', 'page-break-inside'), 'avoid');
    assert.equal(printDecl('.sheet__part', 'border-top'), '2px solid var(--teal)');
    assert.equal(printDecl('.sheet__part', 'background'), 'none');
    for (const h of ['h1', 'h2', 'h3']) assert.equal(printDecl(h, 'break-after'), 'avoid', `${h} stays with what follows`);
  });

  test('long notes run on to the next page with their heading and at least three lines, and leave no blank page after them', () => {
    // T35 review 1: 25 or more lines of notes jumped whole to page 3 and
    // left page 2 short. Measured in Chromium: 0 to 46 typed lines print
    // on two pages, or three once the typed lines need it, in both
    // languages on A4 and Letter; page 3 always has typed lines on it.
    // T44: the script marks the notes that may run on (long notes, or no
    // ruled lines left); short notes with ruled lines stay whole (T40).
    const RUN_ON = '.sheet__part--notes.sheet__part--run-on';
    assert.equal(printDecl(RUN_ON, 'break-inside'), 'auto');
    assert.equal(printDecl(RUN_ON, 'page-break-inside'), 'auto');
    const at = (sel) => PRINT.findIndex((r) => r.selectors.includes(sel));
    assert.ok(at(RUN_ON) > at('.sheet__part'), 'the run-on rule comes after the one for every part');
    // T40: the copy prints inline, so its lines are the notes part's lines
    // (with the ruled lines after them); orphans and widows moved there.
    assert.equal(printDecl('.sheet__part--notes', 'orphans'), '3');
    assert.equal(printDecl('.sheet__part--notes', 'widows'), '3');
    assert.ok(hiddenInPrint.has('.sheet__lines span[hidden]'), 'a typed line takes the place of a ruled one');
    assert.equal(printDecl('.site-main--sheet', 'padding-bottom'), '0');
    assert.equal(printDecl('.sheet__part:last-child', 'margin-bottom'), '0');
  });

  test('the labels over the boxes show on screen, and print as column heads over the first mash step and the first addition', () => {
    const hidesLabels = (r) => r.decls.display === 'none' && r.selectors.some((x) => /label/.test(x) && /log-/.test(x));
    assert.deepEqual(SCREEN.filter(hidesLabels), [], 'no screen rule hides a box label');
    const hidden = PRINT.filter(hidesLabels).flatMap((r) => r.selectors);
    assert.deepEqual(hidden.sort(), [
      '.log-row--addition + .log-row--addition .log-row__fields label',
      '.log-row--step + .log-row--step .log-row__fields label',
    ]);
    const label = SCREEN.find((r) => r.media === null && r.selectors.includes('.log-row__fields > .log-field > label'));
    assert.equal(label?.decls.color, 'var(--muted)');
    assert.equal(label?.decls['grid-column'], '1 / -1', 'the label sits above its box and unit');
  });

  test('a box prints as a teal line to write on, with what was typed on it in navy', () => {
    const s = '.sheet input[type="text"]';
    assert.equal(printDecl(s, 'border'), '0');
    assert.equal(printDecl(s, 'border-bottom'), '1px solid var(--teal)');
    assert.equal(printDecl(s, 'background'), 'none');
    assert.equal(printDecl(s, 'color'), 'var(--navy)');
    assert.ok(!hiddenInPrint.has('.sheet input[type="text"]') && !hiddenInPrint.has('.sheet input'));
  });

  test('checkboxes print as boxes: nothing hides them or takes their look away', () => {
    for (const r of PRINT.filter((x) => x.selectors.some((s) => /checkbox/.test(s)))) {
      assert.notEqual(r.decls.display, 'none');
      assert.equal(r.decls.appearance, undefined);
      assert.equal(r.decls.visibility, undefined);
    }
  });

  test('the notes print from the copy, whole, and the textarea gives way to it; empty notes print as ruled lines', () => {
    assert.ok(hiddenInPrint.has('.sheet__copy:not([hidden]) + .sheet__textarea'), 'the textarea is hidden once the copy is on');
    assert.ok(hiddenInPrint.has('.sheet__copy:empty'), 'an empty copy takes no room');
    assert.equal(printDecl('.sheet__copy', 'white-space'), 'pre-wrap', 'line breaks print as typed');
    assert.equal(printDecl('.sheet__copy', 'max-height'), undefined, 'long notes are never cut off');
    assert.equal(printDecl('.sheet__copy', 'overflow'), undefined);
    assert.equal(printDecl('.print-only:not([hidden])', 'display'), 'block');
    assert.equal(printDecl('.sheet__lines span', 'border-bottom'), '1px solid var(--teal)');
    assert.equal(printDecl('.sheet__lines span', 'display'), 'block');
  });

  test('on screen the print copy and the ruled lines are hidden, and the boxes fit a 320 px phone', () => {
    assert.equal(SCREEN.find((r) => r.selectors.includes('.print-only'))?.decls.display, 'none');
    const root = SCREEN.find((r) => r.media === null && r.selectors.includes('.sheet'));
    assert.equal(root?.decls['--box-short'], '3.75rem');
    const wide = SCREEN.find((r) => /min-width:\s*40em/.test(r.media ?? '') && r.selectors.includes('.sheet'));
    assert.equal(wide?.decls['--box-short'], '4.5rem');
    assert.equal(printDecl('.sheet', '--box-short'), '4.5rem');
    assert.equal(SCREEN.find((r) => r.selectors.includes('.log-field input[type="text"]'))?.decls.width, 'var(--box-short)');
  });

  test('the page has margins on paper, for A4 and Letter alike', () => {
    assert.match(CSS, /@page\s*\{\s*margin:\s*15mm;\s*\}/);
    assert.doesNotMatch(CSS, /@page\s*\{[^}]*size:/, 'no fixed paper size');
  });
});

// ==========================================================================
// The Tools page: the sixth card and the wider wording
// ==========================================================================

describe('Tools page: the brew day sheet\'s card and wording that covers all six tools (T35)', () => {
  const TOOLS = { en: read('docs/tools.html'), th: read('docs/th/tools.html') };

  for (const lang of LANGS) {
    const html = TOOLS[lang];
    const file = lang === 'en' ? 'tools.html' : 'th/tools.html';

    test(`${file}: the last card is the brew day sheet: its heading as the link and its opening line under it`, () => {
      const cards = [...html.matchAll(/<li class="card card--accent">([\s\S]*?)<\/li>/g)].map((m) => m[1]);
      assert.equal(cards.length, 6);
      const sheet = PAGE[lang];
      assert.equal(
        plain(cards.at(-1)),
        `${plain(sheet.match(/<h1>([\s\S]*?)<\/h1>/)[1])} ${sheet.match(/<p class="lead no-print">([^<]*)<\/p>/)[1]}`,
      );
      assert.match(cards.at(-1), /<h2 class="card__title"><a href="brew-day\.html">/);
    });

    test(`${file}: the opening line and the description no longer start with "calculators"`, () => {
      const lead = html.match(/<p class="lead">([^<]*)<\/p>/)[1];
      const desc = html.match(/<meta name="description" content="([^"]*)">/)[1];
      const word = lang === 'en' ? 'Tools for ' : 'เครื่องมือสำหรับ';
      assert.ok(lead.startsWith(word), lead);
      assert.ok(desc.startsWith(word), desc);
    });

    test(`${file}: the description names all six tools`, () => {
      const desc = html.match(/<meta name="description" content="([^"]*)">/)[1];
      const names = lang === 'en'
        ? ['priming sugar', 'ABV', 'keg carbonation', 'refractometer', 'unit converter', 'brew day sheet']
        : ['น้ำตาลไพรมิ่ง', 'ABV', 'แรงดันอัดแก๊สถังเคก', 'รีแฟรกโตมิเตอร์', 'ตัวแปลงหน่วย', 'ใบบันทึกวันต้ม'];
      for (const n of names) assert.ok(desc.includes(n), n);
    });

    test(`${file}: the opening line covers the step every tool is for, from the recipe to kegging`, () => {
      const lead = html.match(/<p class="lead">([^<]*)<\/p>/)[1];
      const steps = lang === 'en'
        ? ['the recipe', 'brew day', 'fermentation', 'bottling', 'kegging']
        : ['ตอนอ่านสูตร', 'วันต้ม', 'ช่วงหมัก', 'ตอนบรรจุขวด', 'ตอนใส่ถังเคก'];
      for (const s of steps) assert.ok(lead.includes(s), s);
    });
  }
});

// ==========================================================================
// COPY.md: the new English, for gate G4
// ==========================================================================

describe('COPY.md: the Tools page\'s new English, marked new in T35 and not signed off', () => {
  const lines = COPY_MD.split('\n');
  const from = lines.indexOf('### Tools page');
  const to = lines.indexOf('### Home page', from);
  const part = lines.slice(from, to);
  const TOOLS_EN = read('docs/tools.html');
  const noteAfter = (line) => {
    const at = part.indexOf(line);
    assert.ok(at >= 0, `COPY.md's Tools page section has: ${line}`);
    return part.slice(at + 1).find((l) => l.trim() !== '');
  };
  const T35_NOTE = /^\*New in T35 \(Mon 30 Nov\), not signed off yet\..*\*$/;

  test('the section is the Tools page one, in "New in T31"', () => {
    assert.ok(from > lines.indexOf('## New in T31 (Mon 30 Nov): the Tools page and a shorter menu'));
    assert.ok(to > from);
  });

  test('the new description, word for word, with a note that it is new in T35 and not signed off', () => {
    const desc = TOOLS_EN.match(/<meta name="description" content="([^"]*)">/)[1];
    assert.match(noteAfter(`*Description (search results and link previews):* **${desc}**`), T35_NOTE);
  });

  test('the new opening line, word for word, with a note that it is new in T35 and not signed off', () => {
    const lead = TOOLS_EN.match(/<p class="lead">([^<]*)<\/p>/)[1];
    assert.match(noteAfter(lead), T35_NOTE);
  });

  test('the brew day sheet\'s card, as on the page, with a note that it goes to Toon with gate G4', () => {
    const note = noteAfter('**Brew day sheet** A checklist and log for brew day. Print it blank, or fill it in here first.');
    assert.match(note, T35_NOTE);
    assert.match(note, /gate G4/);
  });

  test('the notes that said the sheet was still to come are gone', () => {
    assert.doesNotMatch(COPY_MD, /joins the list in its own ticket/);
    assert.doesNotMatch(COPY_MD, /still names the first four tools only/);
  });
});

// ==========================================================================
// THAI.md: every new Thai string next to its English one
// ==========================================================================

/**
 * The text of a page in document order: the title, the description, then the
 * text between tags in <main>, with screen-reader-only spans read together
 * with the text around them, as a screen reader says them.
 */
function pieces(html) {
  const head = [html.match(/<title>([^<]*)<\/title>/)[1], html.match(/<meta name="description" content="([^"]*)">/)[1]];
  const body = mainOf(html)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<span class="visually-hidden">([^<]*)<\/span>/g, '$1');
  return [...head, ...body.split(/<[^>]*>/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean)];
}

describe('THAI.md: the T35 section pairs every new Thai string with its English', () => {
  const at = THAI_MD.indexOf('\n## Added Mon 30 Nov (T35)');
  const next = THAI_MD.indexOf('\n## ', at + 1);
  const section = THAI_MD.slice(at, next < 0 ? undefined : next);
  const table = (heading) => {
    const start = section.indexOf(`\n### ${heading}`);
    assert.ok(start >= 0, `T35 section has "### ${heading}"`);
    const end = section.indexOf('\n#', start + 1);
    return section.slice(start, end < 0 ? undefined : end).split('\n')
      .filter((l) => l.startsWith('| ') && !l.startsWith('| English |'))
      .map((l) => l.slice(2, -2).split(' | '));
  };
  const LINK_PART = / \((before the link|the link|after the link|before the first link|the first link|between the links|the second link|after the second link)\)$/;
  const SHEET_TABLE = 'Brew day sheet (`docs/th/brew-day.html`)';

  test('THAI.md has the T35 section, after the T34 one', () => {
    assert.ok(at > THAI_MD.indexOf('\n## Added Mon 30 Nov (T34)'));
  });

  test('the "Where it lives" line at the top names the converter and the brew day sheet pages', () => {
    const where = THAI_MD.split('\n').find((l) => l.startsWith('**Where it lives:**'));
    assert.ok(where.includes('`docs/th/units.html`'));
    assert.ok(where.includes('`docs/th/brew-day.html`'));
  });

  test('th/brew-day.html: every piece of Thai sits on a row next to the English from brew-day.html, in the same place', () => {
    const en = pieces(PAGE.en);
    const th = pieces(PAGE.th);
    assert.equal(th.length, en.length, 'the same pieces of text, in the same order');
    // T42: the setup choice and the setups' steps are in the T42 part of the
    // T35 section (its own rows are checked in brew-day-t42.test.js).
    const T42_TABLE = 'T42, Tue 1 Dec: the brew day sheet asks how you brew (`docs/th/brew-day.html`)';
    const T42_PART = / \((the printed line|before the setup's name)\)$/;
    const rows = [...table(SHEET_TABLE), ...table(T42_TABLE)].map(([e, t]) => [e.replace(LINK_PART, '').replace(T42_PART, ''), t]);
    const unpaired = [];
    th.forEach((t, i) => {
      if (THAI.test(t) && !rows.some(([e, x]) => x === t && e === en[i])) unpaired.push(`| ${en[i]} | ${t} |`);
    });
    assert.deepEqual(unpaired, []);
  });

  test('the sheet table lists nothing that isn\'t on the page: each row is a piece, or a line with links read whole', () => {
    const en = pieces(PAGE.en);
    const th = pieces(PAGE.th);
    const onPage = new Set(th.map((t, i) => `${en[i]} | ${t}`));
    const linkLines = (html) => [...mainOf(html).matchAll(/<p\b[^>]*>([^<]*<a\b[\s\S]*?)<\/p>/g)]
      .map((m) => plain(m[1].replace(/<span class="visually-hidden">[^<]*<\/span>/g, '')));
    const whole = new Set(linkLines(PAGE.en).map((e, i) => `${e} | ${linkLines(PAGE.th)[i]}`));
    assert.equal(whole.size, 2, 'two lines with links: the unit converter line and the OG hint');
    for (const [e, t] of table(SHEET_TABLE)) {
      const row = `${e.replace(LINK_PART, '')} | ${t}`;
      assert.ok(onPage.has(row) || whole.has(row), `| ${e} | ${t} |`);
    }
    for (const w of whole) assert.ok(table(SHEET_TABLE).some(([e, t]) => `${e} | ${t}` === w), `the whole line: ${w}`);
  });

  test('the sheet table starts with the title and the description, then follows the page from top to bottom', () => {
    const th = pieces(PAGE.th);
    const listed = table(SHEET_TABLE).filter(([e]) => !LINK_PART.test(e));
    assert.equal(listed[0][1], th[0]);
    assert.equal(listed[1][1], th[1]);
    const order = listed.slice(2).map(([, t]) => th.indexOf(t)).filter((i) => i >= 0);
    assert.deepEqual(order, [...order].sort((a, b) => a - b), 'page order');
  });

  test('the notes for the native speaker cover the choices: the name, the brewing words, the hidden labels and the Tools page wording', () => {
    const notes = section.slice(0, section.indexOf('\n### '));
    for (const word of ['ใบบันทึกวันต้ม', 'เช็กลิสต์', 'แมชอิน', 'สปาร์จ', 'ช่วงพัก', 'ตอนปิดไฟ', 'ใส่ยีสต์', 'อุณหภูมิตอนวัด', 'เปิดในแท็บใหม่', 'เสร็จแล้ว', 'ตอนอ่านสูตร']) {
      assert.ok(notes.includes(word), word);
    }
  });
});
