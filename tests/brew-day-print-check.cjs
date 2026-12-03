#!/usr/bin/env node
// T40: prints the brew day sheet to PDF in Chromium at several print scales
// and checks every page. Not part of npm test, which has no browser: run it
// by hand where Playwright and poppler-utils (pdftotext, pdftoppm) are
// installed.
//
//   node tests/brew-day-print-check.cjs                 every case (1216, 2 to 3 min)
//   node tests/brew-day-print-check.cjs --scales 1,2    some scales only
//   --papers A4  --langs th  --setups extract  --fills blank,notes3
//                                                       fewer cases
//   --sweep        notes of 300 to 1000 characters in 1, 2, 4 or 7 lines,
//                  25 characters apart, instead of the usual fills: the
//                  notes that are taller than a page at 200 %
//   --keep DIR     keep the PDFs with a problem in DIR (--keep-all: every PDF)
//   --docs DIR     check another copy of docs/, such as an older commit's
//   --pages        list the page count of every case
//   --no-js        the page without JavaScript: Brew in a bag, blank and
//                  filled, the textarea printing as the notes box
//
// It serves docs/ on a local port (nothing else loads: every other request
// is stopped, so the fonts are the fallbacks), opens each page with each
// setup (#setup=...), fills it in one of several ways, prints it on A4 and
// Letter at each scale, and checks:
//
//   1. no page holds only ruled lines (a page with no text at all);
//   2. the Notes heading has at least three lines under it on its page
//      (typed or ruled);
//   3. a page after the Notes heading starts with typed text, never with a
//      ruled line (T35: typed lines take the place of ruled ones);
//   4. at 100 %, a blank sheet and a filled one with short notes print on
//      two pages.
//
// A ruled line is found by drawing the page at 72 dpi (1 px = 1 pt, the
// unit pdftotext uses) and looking for a row that is dark for more than
// half the page's width: the notes lines and the part rules, never a word
// or a box to write on.

'use strict';

const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const DOCS = path.resolve(opt('docs', path.join(__dirname, '..', 'docs')));
const SCALES = opt('scales', '1,1.25,1.5,2').split(',').map(Number);
const PAPERS = opt('papers', 'A4,Letter').split(',');
const LANGS = opt('langs', 'en,th').split(',');
const SETUPS = opt('setups', 'biab,all-in-one,three-vessel,extract').split(',');
const KEEP = opt('keep', null);
const ONLY_FILLS = opt('fills', null)?.split(',');
const NO_JS = args.includes('--no-js');

// ---------------------------------------------------------------- server

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function serve() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let file = path.normalize(path.join(DOCS, decodeURIComponent(url.pathname)));
    if (!file.startsWith(DOCS)) {
      res.writeHead(403).end();
      return;
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    fs.readFile(file, (err, body) => {
      if (err) {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(body);
    });
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

// ---------------------------------------------------------------- fills

const TEXT = {
  en: {
    recipe: 'Bangkok Saison',
    date: '3 Dec 2026',
    addition: 'Saaz pellets',
    yeast: 'Belle Saison',
    line: (n) => `Line ${n}: the mash ran 1 °C low, so I added hot water.`,
    long: 'The mash ran a degree low for the first rest, so I added a litre of hot water and stirred well. ',
  },
  th: {
    recipe: 'เซซองบางกอก',
    date: '3 ธ.ค. 2569',
    addition: 'ฮอปส์ Saaz',
    yeast: 'Belle Saison',
    line: (n) => `บรรทัด ${n}: อุณหภูมิแมชต่ำไป 1 °C เลยเติมน้ำร้อน`,
    long: 'แมชช่วงแรกอุณหภูมิต่ำไปหนึ่งองศา เลยเติมน้ำร้อนหนึ่งลิตรแล้วคนให้ทั่ว ',
  },
};

const lines = (lang, n, from = 1) => Array.from({ length: n }, (_, i) => TEXT[lang].line(from + i)).join('\n');
const longText = (lang, length = 990) => TEXT[lang].long.repeat(40).slice(0, length);
/** `total` characters (the notes box takes 1000) in `n` lines of the same length. */
const longLines = (lang, n, total) => Array.from({ length: n }, () => longText(lang, Math.floor((total - (n - 1)) / n))).join('\n');

/** Each fill: whether every box is filled and ticked, and the notes. */
const USUAL_FILLS = [
  { name: 'blank', boxes: false, notes: () => '' },
  { name: 'full', boxes: true, notes: () => '' },
  { name: 'normal', boxes: true, notes: (lang) => lines(lang, 3) },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 10, 14, 24].map((n) => ({ name: `notes${n}`, boxes: false, notes: (lang) => lines(lang, n) })),
  { name: 'full-notes7', boxes: true, notes: (lang) => lines(lang, 7) },
  { name: 'paragraph', boxes: true, notes: (lang) => longText(lang) },
  // Notes that still leave ruled lines but are taller than a page at 200 %.
  { name: 'long7', boxes: true, notes: (lang) => longLines(lang, 7, 1000) },
  { name: 'long4', boxes: true, notes: (lang) => longLines(lang, 4, 1000) },
  { name: 'mixed', boxes: true, notes: (lang) => `${lines(lang, 2)}\n\n${longText(lang, 300)}\n${lines(lang, 2, 3)}` },
];

const SWEEP_FILLS = [1, 2, 4, 7].flatMap((n) => Array.from({ length: 29 }, (_, i) => 300 + 25 * i)
  .map((total) => ({ name: `long${n}-${total}`, boxes: true, notes: (lang) => longLines(lang, n, total) })));

const FILLS = (args.includes('--sweep') ? SWEEP_FILLS : USUAL_FILLS)
  .filter((f) => !ONLY_FILLS || ONLY_FILLS.includes(f.name))
  // Without JavaScript the notes print in the textarea, cut off at its height.
  .filter((f) => !NO_JS || ['blank', 'full', 'normal'].includes(f.name));

/** Fills the visible boxes and ticks the visible checkboxes, then types the notes. */
async function fill(page, lang, f) {
  await page.evaluate(({ t, boxes, notes }) => {
    const sheet = document.getElementById('sheet');
    const shown = (el) => el.offsetParent !== null || el.getClientRects().length > 0;
    if (boxes) {
      for (const input of sheet.querySelectorAll('input[type="text"]')) {
        if (!shown(input)) continue;
        const id = input.id;
        let v = '66.5';
        if (id === 'recipe') v = t.recipe;
        else if (id === 'brew-date') v = t.date;
        else if (/-name$/.test(id)) v = t.addition;
        else if (id === 'yeast') v = t.yeast;
        else if (input.classList.contains('log-field__input--gravity')) v = '1.050';
        else if (/grams$/.test(id)) v = '25';
        else if (/time$|length$/.test(id)) v = '60';
        else if (/water|volume|size/.test(id)) v = '23.5';
        input.value = v.slice(0, Number(input.maxLength) > 0 ? input.maxLength : undefined);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      for (const box of sheet.querySelectorAll('input[type="checkbox"]')) {
        if (!shown(box)) continue;
        box.checked = true;
        box.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
    const area = document.getElementById('notes');
    area.value = notes;
    area.dispatchEvent(new Event('input', { bubbles: true }));
  }, { t: { ...TEXT[lang], line: '', long: '' }, boxes: f.boxes, notes: f.notes(lang) });
}

// ---------------------------------------------------------------- PDF checks

/** Words per page, from pdftotext -bbox, in pt from the top left. */
function wordsPerPage(pdf) {
  const html = execFileSync('pdftotext', ['-bbox', pdf, '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return [...html.matchAll(/<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g)].map((m) => ({
    width: Number(m[1]),
    height: Number(m[2]),
    words: [...m[3].matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)].map((w) => ({
      yMin: Number(w[2]),
      yMax: Number(w[4]),
      text: w[5],
    })),
  }));
}

/** The y (pt) of every full-width ruled line on each page, drawn at 72 dpi. */
function rulesPerPage(pdf, dir) {
  const prefix = path.join(dir, 'p');
  execFileSync('pdftoppm', ['-r', '72', '-gray', pdf, prefix], { stdio: 'ignore' });
  const files = fs.readdirSync(dir).filter((f) => /^p-\d+\.pgm$/.test(f)).sort((a, b) => parseInt(a.slice(2), 10) - parseInt(b.slice(2), 10));
  const out = files.map((f) => {
    const buf = fs.readFileSync(path.join(dir, f));
    // P5 header: magic, width, height, maxval, each separated by whitespace.
    const head = buf.toString('latin1', 0, 64).match(/^P5\s+(\d+)\s+(\d+)\s+(\d+)\s/);
    const [w, h] = [Number(head[1]), Number(head[2])];
    const start = head[0].length;
    const rows = [];
    for (let y = 0; y < h; y += 1) {
      let run = 0;
      let best = 0;
      for (let x = 0; x < w; x += 1) {
        if (buf[start + y * w + x] < 220) {
          run += 1;
          if (run > best) best = run;
        } else run = 0;
      }
      if (best > w * 0.5) rows.push(y);
    }
    // Rows next to each other are one line (a 2 px rule, or anti-aliasing).
    const ys = [];
    for (const y of rows) if (!ys.length || y - ys.at(-1).last > 1) ys.push({ y, last: y });
    else ys.at(-1).last = y;
    fs.unlinkSync(path.join(dir, f));
    return ys.map((r) => r.y);
  });
  return out;
}

const HEADING = { en: /^Notes$/, th: /^บันทึกเพิ่มเติม$/ };

function check(pdf, lang, dir) {
  // Without JavaScript the textarea is the notes box: its top and bottom
  // edges are the two lines under the heading.
  const under = NO_JS ? 2 : 3;
  const pages = wordsPerPage(pdf);
  const rules = rulesPerPage(pdf, dir);
  const problems = [];
  let headingPage = -1;
  let headingY = 0;
  pages.forEach((p, i) => {
    const r = rules[i] ?? [];
    if (p.words.length === 0) problems.push(`page ${i + 1}: ${r.length ? `only ${r.length} ruled line(s)` : 'blank'}`);
    const h = p.words.find((w) => HEADING[lang].test(w.text));
    if (h) {
      headingPage = i;
      headingY = h.yMax;
    }
  });
  if (headingPage < 0) problems.push('no Notes heading found');
  else {
    const p = pages[headingPage];
    // A word is under the heading when its middle is; word boxes can overlap
    // the line above by a point or two.
    const textLines = new Set(p.words.filter((w) => (w.yMin + w.yMax) / 2 > headingY).map((w) => Math.round(w.yMin)));
    const ruled = (rules[headingPage] ?? []).filter((y) => y > headingY);
    if (textLines.size + ruled.length < under) problems.push(`page ${headingPage + 1}: the Notes heading has ${textLines.size} typed and ${ruled.length} ruled line(s) under it`);
    for (let i = headingPage + 1; i < pages.length; i += 1) {
      const top = Math.min(...pages[i].words.map((w) => w.yMin));
      const firstRule = Math.min(...(rules[i] ?? []));
      if (firstRule < top) problems.push(`page ${i + 1}: starts with a ruled line`);
    }
  }
  return { pages: pages.length, problems };
}

// ---------------------------------------------------------------- run

async function main() {
  const server = await serve();
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'brew-day-print-'));
  if (KEEP) fs.mkdirSync(KEEP, { recursive: true });

  const results = [];
  const jobs = [];
  for (const lang of LANGS) for (const setup of NO_JS ? ['biab'] : SETUPS) jobs.push({ lang, setup });

  const runJob = async ({ lang, setup }) => {
    const context = await browser.newContext({ javaScriptEnabled: !NO_JS });
    await context.route('**/*', (route) => (route.request().url().startsWith(origin) ? route.continue() : route.abort()));
    const page = await context.newPage();
    const dir = fs.mkdtempSync(path.join(work, `${lang}-${setup}-`));
    for (const f of FILLS) {
      await page.goto('about:blank');
      await page.goto(`${origin}/${lang === 'th' ? 'th/' : ''}brew-day.html${NO_JS ? '' : `#setup=${setup}`}`, { waitUntil: 'load' });
      if (!NO_JS) await page.waitForFunction(() => document.getElementById('print-sheet') && !document.getElementById('print-sheet').hidden);
      await fill(page, lang, f);
      for (const paper of PAPERS) {
        for (const scale of SCALES) {
          const file = path.join(dir, `${lang}-${setup}-${f.name}-${paper}-${scale}.pdf`);
          await page.pdf({ path: file, format: paper, scale, printBackground: true });
          const { pages, problems } = check(file, lang, dir);
          results.push({ lang, setup, fill: f.name, paper, scale, pages, problems });
          if (KEEP && (problems.length || args.includes('--keep-all'))) fs.copyFileSync(file, path.join(KEEP, path.basename(file)));
          fs.unlinkSync(file);
        }
      }
    }
    await context.close();
  };

  const queue = [...jobs];
  try {
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (queue.length) await runJob(queue.shift());
    }));
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(work, { recursive: true, force: true });
  }

  // Two pages at 100 % for a blank sheet and a filled one with short notes.
  for (const r of results) {
    if (r.scale === 1 && ['blank', 'full', 'normal'].includes(r.fill) && r.pages !== 2) r.problems.push(`${r.pages} pages at 100 %, not 2`);
  }

  const bad = results.filter((r) => r.problems.length);
  const rulesOnly = results.filter((r) => r.problems.some((p) => /only \d+ ruled|blank$/.test(p)));
  for (const r of bad) console.log(`FAIL ${r.lang} ${r.setup} ${r.fill} ${r.paper} ${Math.round(r.scale * 100)} %: ${r.problems.join('; ')}`);
  console.log('');
  for (const scale of SCALES) {
    const at = results.filter((r) => r.scale === scale);
    const pagesSeen = [...new Set(at.map((r) => r.pages))].sort().join('/');
    console.log(`${String(Math.round(scale * 100)).padStart(3)} %: ${at.length} cases, ${at.filter((r) => rulesOnly.includes(r)).length} with a page of ruled lines alone, ${at.filter((r) => r.problems.length).length} with any problem (pages: ${pagesSeen})`);
  }
  console.log(`total: ${results.length} cases, ${rulesOnly.length} with a page of ruled lines alone, ${bad.length} with any problem`);
  if (process.argv.includes('--pages')) {
    for (const r of results) console.log(`${r.lang} ${r.setup} ${r.fill} ${r.paper} ${r.scale}: ${r.pages}`);
  }
  process.exitCode = bad.length ? 1 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 2;
});
