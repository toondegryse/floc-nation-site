#!/usr/bin/env node
// T44 tester: the brew day sheet's notes either side of LONG_NOTES (400
// characters), and the run-on mark while typing. Not part of npm test (no
// browser there); run it by hand where Playwright and poppler-utils
// (pdftotext, pdftoppm) are installed. It uses the T40 tester's checks
// (tests/brew-day-t40-tester-print.cjs: empty-page, heading, run-on, text,
// breaks, ruled, divider).
//
//   node tests/brew-day-t44-tester-print.cjs --edge [--docs DIR] [--json F]
//       notes just under and just at 400 characters, in one paragraph, two,
//       three or four paragraphs, and four or seven lines: every setup,
//       English and Thai, A4 and Letter, 100 to 200 %. Run it on this repo's
//       docs/ and on a copy of 5bd6ccd's (before T40), then --compare.
//   node tests/brew-day-t44-tester-print.cjs --typing
//       typed with the keyboard: long notes deleted back under 400 one key
//       at a time (the mark comes off at 399), undo, select all and delete,
//       eight lines and back to seven, spaces and blank lines at the end,
//       switching setups after typing, Back and reload. After every step the
//       mark and the ruled lines must match what the notes on the printout
//       call for; at the end of some, the printout is checked and must match
//       a fresh page with the same notes.
//   node tests/brew-day-t44-tester-print.cjs --compare BEFORE.json AFTER.json
//       page counts of two runs (this script's --edge, or the T40 tester's
//       grid or --sweep): printouts longer or shorter after, pages of only
//       ruled lines, notes that jump whole to a new page and then split
//       anyway, and the notes' first page at 100 %.
//   node tests/brew-day-t44-tester-print.cjs --no-has DIR OUT
//       a copy of DIR (a docs/) as a browser without :has() reads it: every
//       ":has(" in the CSS renamed to an unknown pseudo-class, so Chromium's
//       parser drops those rules whole. Then run the T40 tester's grid with
//       --docs OUT, or compare with --styles.
//   node tests/brew-day-t44-tester-print.cjs --styles DIR_A DIR_B
//       the brew day sheet in print, every setup, both languages, blank to
//       long notes: every element's computed style compared between two
//       copies of docs/ (the same styles print the same).
//
//   --scales 1,2  --papers A4  --langs th  --setups extract  --fills p1-399
//
// Every request off the local server is stopped, so the fonts are the
// fallbacks (Inter for Latin, Loma for Thai), as in the T40 tester's runs.

'use strict';

const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const T40 = require('./brew-day-t40-tester-print.cjs');

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const DOCS = path.resolve(opt('docs', path.join(__dirname, '..', 'docs')));
const SCALES = opt('scales', '1,1.1,1.25,1.5,1.75,2').split(',').map(Number);
const PAPERS = opt('papers', 'A4,Letter').split(',');
const LANGS = opt('langs', 'en,th').split(',');
const SETUPS = opt('setups', 'biab,all-in-one,three-vessel,extract').split(',');
const ONLY = opt('fills', null)?.split(',');
const JSON_OUT = opt('json', null);
const LONG = 400;
const RULES = 8;

// ------------------------------------------------------------------- fills

/** Exactly `n` characters of the T40 tester's sentences, starting at sentence `from`. */
function exact(lang, n, from = 1) {
  let out = '';
  for (let k = from; out.length < n + 1; k += 1) out += `${out ? ' ' : ''}${k}. ${T40.POOL[lang][(k - 1) % T40.POOL[lang].length]}`;
  out = out.slice(0, n);
  // No space at either end: the printout drops trailing spaces.
  return out.replace(/\s$/, '.').replace(/^\s/, '.');
}

/** `parts` pieces of text joined by `sep`, `total` characters in all. */
function split(lang, total, parts, sep) {
  const body = total - sep.length * (parts - 1);
  const each = Math.floor(body / parts);
  return Array.from({ length: parts }, (_, i) => exact(lang, each + (i === 0 ? body - each * parts : 0), 1 + i * 9)).join(sep);
}

const para = (total, parts) => (lang) => split(lang, total, parts, '\n\n');
const rows = (total, parts) => (lang) => split(lang, total, parts, '\n');

// runOn: what the page should decide (LONG_NOTES characters or more, or no
// ruled lines left). Every fill here keeps at least one ruled line.
const EDGE = [
  { name: 'p1-300', notes: para(300, 1), runOn: false },
  { name: 'p1-350', notes: para(350, 1), runOn: false },
  { name: 'p1-380', notes: para(380, 1), runOn: false },
  { name: 'p1-390', notes: para(390, 1), runOn: false },
  { name: 'p1-399', notes: para(399, 1), runOn: false },
  { name: 'p2-380', notes: para(380, 2), runOn: false },
  { name: 'p2-399', notes: para(399, 2), runOn: false },
  { name: 'p3-380', notes: para(380, 3), runOn: false },
  { name: 'p3-399', notes: para(399, 3), runOn: false },
  { name: 'p4-399', notes: para(399, 4), runOn: false },
  { name: 'l4-399', notes: rows(399, 4), runOn: false },
  { name: 'l7-399', notes: rows(399, 7), runOn: false },
  { name: 'p1-400', notes: para(400, 1), runOn: true },
  { name: 'p2-400', notes: para(400, 2), runOn: true },
  { name: 'p3-400', notes: para(400, 3), runOn: true },
  { name: 'l7-400', notes: rows(400, 7), runOn: true },
].filter((f) => !ONLY || ONLY.includes(f.name));

for (const f of EDGE) {
  for (const lang of ['en', 'th']) {
    const n = f.notes(lang);
    const want = Number(f.name.split('-')[1]);
    if (n.length !== want || T40.expectedPrint(n) !== n) throw new Error(`fill ${f.name} (${lang}) is ${n.length} characters, or not as it prints`);
  }
}

// ------------------------------------------------------------------ server

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };

function serve(root) {
  const server = http.createServer((req, res) => {
    let file = path.normalize(path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!file.startsWith(root)) return res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    fs.readFile(file, (err, body) => {
      if (err) return res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(body);
    });
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

async function openBrowser() {
  const server = await serve(DOCS);
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const newPage = async () => {
    const context = await browser.newContext();
    await context.route('**/*', (route) => (route.request().url().startsWith(origin) ? route.continue() : route.abort()));
    return { context, page: await context.newPage() };
  };
  const load = async (page, lang, setup) => {
    await page.goto(`${origin}/${lang === 'th' ? 'th/' : ''}brew-day.html#setup=${setup}`, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('print-sheet').hidden);
  };
  const close = async () => {
    await browser.close();
    server.close();
  };
  return { origin, newPage, load, close };
}

/** The notes' state in the page, and what it should be (worked out here, not by the page's script). */
const notesState = (page) => page.evaluate(({ LONG, RULES }) => {
  const part = document.querySelector('.sheet__part--notes');
  const lines = document.getElementById('notes-lines');
  const printed = document.getElementById('notes-print').textContent;
  const value = document.getElementById('notes').value;
  const shown = [...lines.children].filter((s) => !s.hidden).length;
  const hard = printed === '' ? 0 : printed.split('\n').length;
  const ruled = Math.max(0, RULES - hard);
  return {
    value,
    printed,
    runOn: part.classList.contains('sheet__part--run-on'),
    linesHidden: lines.hidden,
    shown,
    want: { runOn: ruled === 0 || printed.length >= LONG, linesHidden: ruled === 0, shown: ruled },
  };
}, { LONG, RULES });

function mismatch(s) {
  const out = [];
  if (s.runOn !== s.want.runOn) out.push(`run-on mark ${s.runOn ? 'on' : 'off'}, ${s.want.runOn ? 'on' : 'off'} expected (${s.printed.length} characters printed, ${s.want.shown} ruled lines)`);
  if (s.linesHidden !== s.want.linesHidden) out.push(`#notes-lines ${s.linesHidden ? 'hidden' : 'shown'}, ${s.want.linesHidden ? 'hidden' : 'shown'} expected`);
  if (s.shown !== s.want.shown) out.push(`${s.shown} ruled lines shown, ${s.want.shown} expected`);
  return out;
}

/** One printout checked with the T40 tester's checks. */
async function printCheck(page, lang, typed, paper, scale, work) {
  const printed = await page.$eval('#notes-print', (el) => el.textContent);
  const { dividers, lineHeight } = await T40.printStyles(page);
  const file = path.join(work, `p${process.hrtime.bigint()}.pdf`);
  await page.pdf({ path: file, format: paper, scale, printBackground: true });
  const [pages, rules] = await Promise.all([T40.words(file), T40.lines96(file, work)]);
  fs.unlinkSync(file);
  const { problems, facts } = T40.check({ pages, rules, lang, printed, typed, fill: { name: 'typed' }, scale, noJs: false, lineHeight });
  for (const d of dividers) problems.push(`divider: ${d}`);
  return { problems, facts };
}

// -------------------------------------------------------------------- edge

async function edge() {
  const b = await openBrowser();
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 't44-edge-'));
  const marks = fs.readFileSync(path.join(DOCS, 'js', 'brew-day-page.js'), 'utf8').includes('sheet__part--run-on');
  const results = [];
  const jobs = [];
  for (const lang of LANGS) for (const setup of SETUPS) for (const f of EDGE) jobs.push({ lang, setup, f });
  const worker = async () => {
    const { context, page } = await b.newPage();
    while (jobs.length) {
      const { lang, setup, f } = jobs.shift();
      await page.goto('about:blank');
      await b.load(page, lang, setup);
      const typed = await T40.fill(page, lang, { name: f.name, boxes: 'all', notes: f.notes });
      const state = await notesState(page);
      const markProblems = marks ? mismatch(state) : [];
      if (marks && state.runOn !== f.runOn) markProblems.push(`run-on mark ${state.runOn ? 'on' : 'off'} for ${typed.length} characters`);
      for (const paper of PAPERS) {
        for (const scale of SCALES) {
          const { problems, facts } = await printCheck(page, lang, typed, paper, scale, work);
          // mark: the run-on class; facts.runOn: the pages the notes run on to.
          results.push({ lang, setup, fill: f.name, paper, scale, chars: typed.length, mark: state.runOn, ...facts, problems: [...markProblems.map((p) => `mark: ${p}`), ...problems] });
        }
      }
    }
    await context.close();
  };
  try {
    await Promise.all(Array.from({ length: 4 }, worker));
  } finally {
    await b.close();
    fs.rmSync(work, { recursive: true, force: true });
  }
  const bad = results.filter((r) => r.problems.length);
  for (const r of bad) console.log(`FAIL ${r.lang} ${r.setup} ${r.fill} ${r.paper} ${Math.round(r.scale * 100)} % (${r.pages} pages): ${r.problems.join('; ')}`);
  console.log(`edge: ${results.length} printouts, ${bad.length} with a problem, ${results.filter((r) => r.problems.some((p) => p.startsWith('empty-page'))).length} with a page of ruled lines alone or nothing${marks ? '' : ' (no run-on mark in this docs/)'}`);
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(results, null, 1));
  return bad.length;
}

// ------------------------------------------------------------------ typing

async function typing() {
  const b = await openBrowser();
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 't44-typing-'));
  const problems = [];
  let steps = 0;
  const note = (where, s) => {
    steps += 1;
    for (const m of mismatch(s)) problems.push(`${where}: ${m}`);
  };
  // The printout after typing must be the printout of a fresh page with the same notes.
  const samePrint = async (where, page, lang, setup, cases) => {
    const value = await page.$eval('#notes', (el) => el.value);
    const boxes = await page.$$eval('#sheet input[type="text"], #sheet input[type="checkbox"]', (els) => els.map((el) => [el.id, el.value, el.checked]));
    const fresh = await b.newPage();
    await b.load(fresh.page, lang, setup);
    // The same boxes as the typed page, then the same notes.
    await fresh.page.evaluate((all) => {
      for (const [id, value, checked] of all) {
        const el = document.getElementById(id);
        if (el.type === 'checkbox') el.checked = checked;
        else el.value = value;
        el.dispatchEvent(new Event(el.type === 'checkbox' ? 'change' : 'input', { bubbles: true }));
      }
    }, boxes);
    await fresh.page.fill('#notes', value);
    for (const [paper, scale] of cases) {
      const a = await printCheck(page, lang, value, paper, scale, work);
      const c = await printCheck(fresh.page, lang, value, paper, scale, work);
      steps += 1;
      for (const p of a.problems) problems.push(`${where}, ${paper} ${scale * 100} %: ${p}`);
      if (a.facts.pages !== c.facts.pages) problems.push(`${where}, ${paper} ${scale * 100} %: ${a.facts.pages} pages, ${c.facts.pages} on a fresh page with the same notes`);
    }
    await fresh.context.close();
  };
  const PRINTS = [['Letter', 2], ['A4', 1.75], ['A4', 1]];

  try {
    for (const lang of LANGS) {
      const { context, page } = await b.newPage();
      const notes = page.locator('#notes');
      const fillAll = async () => T40.fill(page, lang, { name: 'boxes', boxes: 'all', notes: () => '' });

      // 1. Long notes deleted back under 400, one key at a time.
      await b.load(page, lang, 'biab');
      await fillAll();
      await notes.click();
      await page.keyboard.insertText(exact(lang, 450));
      note(`${lang} 450 typed`, await notesState(page));
      if (!(await notesState(page)).runOn) problems.push(`${lang} 450 typed: no run-on mark`);
      let flip = null;
      for (let k = 0; k < 60; k += 1) {
        const before = (await notesState(page)).runOn;
        await page.keyboard.press('Backspace');
        const s = await notesState(page);
        note(`${lang} deleting, ${s.printed.length} characters`, s);
        if (before && !s.runOn) flip = s.printed.length;
      }
      // Every step above was checked against the notes; this only makes sure
      // the keys crossed 400 (Backspace may take a Thai mark or a cluster).
      if (flip === null || flip >= LONG) problems.push(`${lang} deleting: the mark never came off (${flip})`);
      else console.log(`${lang}: the mark came off at ${flip} characters`);
      await samePrint(`${lang} deleted back to ${(await notesState(page)).printed.length}`, page, lang, 'biab', PRINTS);

      // 2. Typed back over 400, then undo.
      await page.keyboard.insertText(exact(lang, 30, 40));
      note(`${lang} typed back over`, await notesState(page));
      if (!(await notesState(page)).runOn) problems.push(`${lang} typed back over 400: no run-on mark`);
      await page.keyboard.press('Control+z');
      note(`${lang} undo`, await notesState(page));
      await page.keyboard.press('Control+Shift+z');
      note(`${lang} redo`, await notesState(page));

      // 3. Select all and delete.
      await page.keyboard.press('Control+a');
      await page.keyboard.press('Delete');
      const empty = await notesState(page);
      note(`${lang} select all, delete`, empty);
      if (empty.runOn || empty.shown !== 8 || empty.linesHidden) problems.push(`${lang} select all, delete: mark ${empty.runOn}, ${empty.shown} ruled lines, box hidden ${empty.linesHidden}`);

      // 4. Eight short lines (no ruled line left), then back to seven.
      for (let i = 1; i <= 8; i += 1) {
        await page.keyboard.type(`${i}. ${T40.SHORT[lang][i % 5]}`);
        if (i < 8) await page.keyboard.press('Enter');
        note(`${lang} ${i} short lines`, await notesState(page));
      }
      const eight = await notesState(page);
      if (!eight.runOn || !eight.linesHidden) problems.push(`${lang} 8 lines: mark ${eight.runOn}, box hidden ${eight.linesHidden}`);
      await samePrint(`${lang} 8 short lines`, page, lang, 'biab', PRINTS);
      // The last line selected and deleted, then the line break before it.
      await notes.press('Control+End');
      await page.keyboard.press('Shift+Home');
      await page.keyboard.press('Backspace');
      await page.keyboard.press('Backspace');
      const seven = await notesState(page);
      note(`${lang} back to 7 lines`, seven);
      if (seven.runOn || seven.linesHidden || seven.shown !== 1) problems.push(`${lang} back to 7 lines: mark ${seven.runOn}, box hidden ${seven.linesHidden}, ${seven.shown} ruled`);
      await samePrint(`${lang} back to 7 short lines`, page, lang, 'biab', PRINTS);

      // 5. Spaces and blank lines at the end don't count.
      await page.keyboard.press('Control+a');
      await page.keyboard.press('Delete');
      await page.keyboard.insertText(`${exact(lang, 396)}          \n\n\n\n   `);
      const tail = await notesState(page);
      note(`${lang} 396 + spaces and blank lines`, tail);
      if (tail.runOn) problems.push(`${lang} 396 characters with spaces and blank lines after: marked to run on (${tail.value.length} typed, ${tail.printed.length} printed)`);
      await samePrint(`${lang} 396 + spaces`, page, lang, 'biab', PRINTS);

      // 6. Switching setups after typing.
      for (const [label, n] of [['long', 450], ['short', 390]]) {
        await page.keyboard.press('Control+a');
        await page.keyboard.press('Delete');
        await page.keyboard.insertText(exact(lang, n));
        const typed = await notesState(page);
        for (const setup of ['all-in-one', 'three-vessel', 'extract', 'biab']) {
          await page.check(`#setup-${setup}`);
          await page.waitForFunction((s) => location.hash.includes(`setup=${s}`), setup);
          const s = await notesState(page);
          note(`${lang} ${label} notes, setup switched to ${setup}`, s);
          if (s.printed !== typed.printed || s.runOn !== typed.runOn) problems.push(`${lang} ${label} notes, switched to ${setup}: notes or mark changed`);
          if (setup === 'extract' || setup === 'three-vessel') {
            await notes.click();
            await samePrint(`${lang} ${label} notes, switched to ${setup}`, page, lang, setup, PRINTS);
          }
        }
        await notes.click();
      }

      // 7. Back, and reload: the mark goes with the notes.
      await page.keyboard.press('Control+a');
      await page.keyboard.press('Delete');
      await page.keyboard.insertText(exact(lang, 450));
      await page.goto(`${b.origin}/${lang === 'th' ? 'th/' : ''}index.html`, { waitUntil: 'load' });
      await page.goBack({ waitUntil: 'load' });
      await page.waitForFunction(() => !document.getElementById('print-sheet').hidden);
      const back = await notesState(page);
      note(`${lang} Back (${back.value.length} characters kept)`, back);
      console.log(`${lang}: after Back, ${back.value.length} characters kept, mark ${back.runOn ? 'on' : 'off'}`);
      await page.reload({ waitUntil: 'load' });
      await page.waitForFunction(() => !document.getElementById('print-sheet').hidden);
      const reloaded = await notesState(page);
      note(`${lang} reload`, reloaded);
      if (reloaded.value !== '' || reloaded.runOn) problems.push(`${lang} reload: ${reloaded.value.length} characters kept, mark ${reloaded.runOn}`);
      await context.close();
    }
  } finally {
    await b.close();
    fs.rmSync(work, { recursive: true, force: true });
  }
  for (const p of problems) console.log(`FAIL ${p}`);
  console.log(`typing: ${steps} states and printouts checked, ${problems.length} problem(s)`);
  return problems.length;
}

// ----------------------------------------------------------------- compare

function compare(beforeFile, afterFile) {
  const load = (f) => new Map(JSON.parse(fs.readFileSync(f, 'utf8')).map((r) => [`${r.lang} ${r.setup} ${r.fill} ${r.paper} ${Math.round(r.scale * 100)}`, r]));
  const before = load(beforeFile);
  const after = load(afterFile);
  const longer = [];
  const shorter = [];
  let missing = 0;
  for (const [k, a] of after) {
    const b = before.get(k);
    if (!b) {
      missing += 1;
      continue;
    }
    if (a.pages > b.pages) longer.push(`${k} %: ${b.pages} -> ${a.pages} pages`);
    if (a.pages < b.pages) shorter.push(`${k} %: ${b.pages} -> ${a.pages} pages`);
  }
  const empty = (m) => [...m.values()].filter((r) => r.problems.some((p) => p.startsWith('empty-page'))).length;
  const otherProblems = (m) => [...m.values()].filter((r) => r.problems.some((p) => !p.startsWith('empty-page'))).length;
  // The T40 bug: the notes jump whole to a new page and then split anyway.
  const jumpSplit = (m) => [...m.values()].filter((r) => r.movedWhole && (r.runOn?.length ?? 0) > 0);
  const jumpEmpty = (m, x) => [...m.values()].filter((r) => r.movedWhole && r.emptyBefore > x).length;
  const notPage2 = (m) => [...m.values()].filter((r) => r.scale === 1 && r.headingPage !== 2).length;
  const runOnStarts = (m) => [...m.values()].flatMap((r) => (Array.isArray(r.runOn) ? r.runOn : [])).filter((p) => p.typed === 0).length;
  for (const l of longer) console.log(`LONGER ${l}`);
  for (const s of shorter) console.log(`shorter ${s}`);
  for (const [name, m] of [['before', before], ['after', after]]) {
    console.log(`${name}: ${m.size} printouts, ${empty(m)} with a page of only ruled lines or nothing, ${otherProblems(m)} with another problem, ${jumpSplit(m).length} jump whole then split, ${jumpEmpty(m, 0.25)} jump whole leaving > 25 % of the page before empty, ${notPage2(m)} at 100 % with the notes not starting on page 2, ${runOnStarts(m)} run-on pages with no typed text`);
  }
  console.log(`after against before: ${longer.length} longer, ${shorter.length} shorter, ${after.size - longer.length - shorter.length - missing} the same${missing ? `, ${missing} not in before` : ''}`);
  return longer.length;
}

// ------------------------------------------------------------ without :has()

/**
 * A copy of docs/ as a browser without :has() reads it: in every .css file
 * ":has(" becomes an unknown pseudo-class, so Chromium's own parser drops
 * each rule that used it, with every other selector in its list, as a
 * browser that doesn't know :has() does. Nothing else changes.
 */
function noHas(from, to) {
  fs.cpSync(from, to, { recursive: true });
  let renamed = 0;
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (p.endsWith('.css')) {
        const css = fs.readFileSync(p, 'utf8');
        const out = css.replace(/:has\(/g, () => {
          renamed += 1;
          return ':-t44-no-has(';
        });
        fs.writeFileSync(p, out);
      }
    }
  };
  walk(to);
  console.log(`${to}: ${renamed} ":has(" renamed (comments included)`);
  return 0;
}

/**
 * Two copies of docs/ side by side: the brew day page in print, every setup,
 * both languages, blank to long notes. Every element's computed style on the
 * sheet must be the same, so the printouts are too. Also lists, for each copy,
 * the rules Chromium kept that mention :has.
 */
async function styles(dirA, dirB) {
  const servers = [await serve(path.resolve(dirA)), await serve(path.resolve(dirB))];
  const origins = servers.map((s) => `http://127.0.0.1:${s.address().port}`);
  const browser = await chromium.launch();
  const fills = { blank: () => '', normal: (l) => T40.POOL[l].slice(0, 3).join('\n'), p1_399: para(399, 1), p1_450: para(450, 1), para3: para(990, 3), lines8: (l) => T40.POOL[l].join('\n'), lines12: (l) => [...T40.POOL[l], ...T40.POOL[l].slice(0, 4)].join('\n') };
  // url() values carry the server's address, which differs between the two;
  // custom properties come in no set order; focus is left out (blurred).
  const dump = (page) => page.evaluate(() => {
    document.activeElement?.blur();
    const out = [];
    for (const el of [document.documentElement, ...document.querySelectorAll('body, main, #sheet, #sheet *')]) {
      const s = getComputedStyle(el);
      out.push(`${el.tagName}#${el.id}.${el.className} ${[...s].sort().map((p) => `${p}:${s.getPropertyValue(p).replaceAll(location.origin, '')}`).join(';')}`);
    }
    return out;
  });
  const firstDiff = (a, b) => {
    const pa = a.split(';');
    const pb = b.split(';');
    const k = pa.findIndex((x, j) => x !== pb[j]);
    return `${pa[k]} -> ${pb[k]}`;
  };
  const kept = (page) => page.evaluate(() => {
    const out = [];
    const walk = (rules) => {
      for (const r of rules) {
        if (r.cssRules) walk(r.cssRules);
        if (r.selectorText && /has/.test(r.selectorText)) out.push(r.selectorText);
      }
    };
    for (const sheet of document.styleSheets) walk(sheet.cssRules);
    return out;
  });
  let compared = 0;
  const problems = [];
  try {
    const ctx = await Promise.all(origins.map(async (origin) => {
      const context = await browser.newContext();
      await context.route('**/*', (route) => (route.request().url().startsWith(origin) ? route.continue() : route.abort()));
      return { origin, page: await context.newPage() };
    }));
    for (const lang of LANGS) {
      for (const setup of SETUPS) {
        for (const [name, notes] of Object.entries(fills)) {
          const got = [];
          for (const { origin, page } of ctx) {
            await page.goto(`${origin}/${lang === 'th' ? 'th/' : ''}brew-day.html#setup=${setup}`, { waitUntil: 'load' });
            await page.waitForFunction(() => !document.getElementById('print-sheet').hidden);
            await T40.fill(page, lang, { name, boxes: 'all', notes });
            await page.emulateMedia({ media: 'print' });
            got.push(await dump(page));
            await page.emulateMedia({ media: null });
          }
          compared += 1;
          const i = got[0].findIndex((x, k) => x !== got[1][k]);
          if (i >= 0 || got[0].length !== got[1].length) problems.push(`${lang} ${setup} ${name}: ${(got[0][i] ?? '').split(' ')[0]} differs (${i >= 0 ? firstDiff(got[0][i], got[1][i]) : 'element count'})`);
        }
      }
    }
    for (const [k, { page }] of ctx.entries()) console.log(`${[dirA, dirB][k]}: rules kept that mention :has: ${JSON.stringify(await kept(page))}`);
  } finally {
    await browser.close();
    for (const s of servers) s.close();
  }
  for (const p of problems) console.log(`DIFFERS ${p}`);
  console.log(`styles: ${compared} sheets in print compared element by element, ${problems.length} differ`);
  return problems.length;
}

// --------------------------------------------------------------------- run

async function main() {
  const i = args.indexOf('--compare');
  if (i >= 0) return compare(args[i + 1], args[i + 2]);
  const n = args.indexOf('--no-has');
  if (n >= 0) return noHas(path.resolve(args[n + 1]), path.resolve(args[n + 2]));
  const s = args.indexOf('--styles');
  if (s >= 0) return styles(args[s + 1], args[s + 2]);
  if (args.includes('--typing')) return typing();
  return edge();
}

main().then((bad) => {
  process.exitCode = bad ? 1 : 0;
}).catch((err) => {
  console.error(err);
  process.exitCode = 2;
});
