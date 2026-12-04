#!/usr/bin/env node
// T40 tester: an independent print check of the brew day sheet, scaled up in
// the print dialog. Not part of npm test (no browser there); run it by hand
// where Playwright and poppler-utils (pdftotext, pdftoppm) are installed.
//
//   node tests/brew-day-t40-tester-print.cjs              the grid (1248 PDFs)
//   --sweep        1 to 40 typed lines, and 1 to 20 lines with blank lines
//                  between, instead of the grid's fills (Brew in a bag and
//                  Extract, the fullest and the emptiest page 1)
//   --no-js        the page without JavaScript (the textarea is the notes box)
//   --docs DIR     check another copy of docs/ (an older commit's)
//   --scales 1,2  --papers A4  --langs th  --setups extract  --fills blank
//   --keep DIR     keep the PDFs with a problem
//   --json FILE    write every case's result (pages, problems, layout facts)
//
// It serves docs/ on a local port and stops every other request, so the
// fonts are the fallbacks (Inter for Latin, Loma for Thai). Each case is one
// page.pdf({ format, scale, printBackground: true }); the PDF is read back
// with pdftotext -bbox (words and where they are) and pdftoppm at 96 dpi
// (full-width lines, and their colour). For each printout it checks:
//
//   empty-page       every page has text on it: none holds only ruled lines,
//                    or nothing
//   two-pages        blank, normal and filled sheets with short notes print
//                    on 2 pages at 100 %
//   heading          the Notes heading is never the last thing on its page,
//                    and has its first lines under it (3, or all there are)
//   run-on           a page the notes run on to starts with typed text,
//                    never a ruled line
//   text             the typed notes are all there, once, in order (compared
//                    with #notes-print, spaces aside), and #notes-print is
//                    the typed notes with runs of blank lines kept to one
//   breaks           every typed line starts a new line on paper, and a blank
//                    line between two prints as a gap (same page only)
//   ruled            the ruled lines on paper are 8 less one per typed line,
//                    all after the last typed line, on one page
//   divider          no grey divider line (#D5DEE6) on paper, in the PDF or
//                    in the print styles of anything shown on the sheet
//
// Facts kept for each case (in --json): page count, whether the notes part
// moved whole to a new page and how much of the page before it was left
// empty, and how many lines start each run-on page.

'use strict';

const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { chromium } = require('playwright');

const run = promisify(execFile);
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const DOCS = path.resolve(opt('docs', path.join(__dirname, '..', 'docs')));
const NO_JS = args.includes('--no-js');
const SWEEP = args.includes('--sweep');
const SCALES = opt('scales', '1,1.1,1.25,1.5,1.75,2').split(',').map(Number);
const PAPERS = opt('papers', 'A4,Letter').split(',');
const LANGS = opt('langs', 'en,th').split(',');
const SETUPS = opt('setups', NO_JS ? 'none' : SWEEP ? 'biab,extract' : 'biab,all-in-one,three-vessel,extract').split(',');
const KEEP = opt('keep', null);
const JSON_OUT = opt('json', null);
const ONLY = opt('fills', null)?.split(',');

// ------------------------------------------------------------------ server

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };

function serve() {
  const server = http.createServer((req, res) => {
    let file = path.normalize(path.join(DOCS, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!file.startsWith(DOCS)) return res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    fs.readFile(file, (err, body) => {
      if (err) return res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(body);
    });
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

// ------------------------------------------------------------------- fills

// Numbered so the order on paper can be checked. No line holds the word
// "Notes" (or the Thai heading), which marks where the notes start.
const POOL = {
  en: [
    'Mash in at 67 °C, settled at 66 °C after ten minutes.',
    'Added 1 L of hot water to bring the mash back up.',
    'Pre-boil gravity 1.044, two points under the plan.',
    'Boil-off was higher than expected: 4.5 L an hour.',
    'Chilled to 22 °C in twenty minutes with the coil.',
    'Pitched one packet of yeast, no starter this time.',
    'Next time: mill finer and mash a little longer.',
    'Whirlpool hops sat for fifteen minutes at 80 °C.',
  ],
  th: [
    'แมชที่ 67 °C แล้วลดลงเหลือ 66 °C หลังสิบนาที',
    'เติมน้ำร้อน 1 ลิตรเพื่อให้อุณหภูมิแมชกลับขึ้นมา',
    'ค่าความถ่วงก่อนต้ม 1.044 ต่ำกว่าแผนสองจุด',
    'น้ำระเหยระหว่างต้มมากกว่าที่คิด 4.5 ลิตรต่อชั่วโมง',
    'ทำให้เย็นลงถึง 22 °C ภายในยี่สิบนาทีด้วยคอยล์',
    'ใส่ยีสต์หนึ่งซอง ครั้งนี้ไม่ได้ทำสตาร์ทเตอร์',
    'ครั้งหน้า บดมอลต์ให้ละเอียดขึ้นและแมชนานขึ้นอีกนิด',
    'แช่ฮอปส์ในวังน้ำวนสิบห้านาทีที่ 80 °C',
  ],
};
const SHORT = { en: ['Mash 66 °C', 'Boil 60 min', 'OG 1.050', 'Yeast in', 'Lid on'], th: ['แมช 66 °C', 'ต้ม 60 นาที', 'OG 1.050', 'ใส่ยีสต์', 'ปิดฝา'] };

const line = (lang, n) => `${n}. ${POOL[lang][(n - 1) % POOL[lang].length]}`;
const lines = (lang, n, from = 1) => Array.from({ length: n }, (_, i) => line(lang, from + i)).join('\n');
/** Short numbered lines, `width` characters or fewer. */
const shortLines = (lang, n, sep = '\n') => Array.from({ length: n }, (_, i) => `${i + 1}. ${SHORT[lang][i % 5]}`).join(sep);
/** One paragraph of about `chars` characters, sentences numbered. */
const paragraph = (lang, chars, from = 1) => {
  let out = '';
  for (let n = from; out.length < chars; n += 1) out += `${out ? ' ' : ''}${line(lang, n)}`;
  return out.slice(0, chars).replace(/\s+$/, '');
};

const GRID = [
  { name: 'blank', boxes: 'none', notes: () => '', twoPages: true },
  { name: 'normal', boxes: 'some', notes: (l) => lines(l, 3), twoPages: true },
  { name: 'full', boxes: 'all', notes: () => '', twoPages: true },
  { name: 'longname', boxes: 'max', notes: (l) => lines(l, 3), twoPages: true },
  { name: 'lines7', boxes: 'all', notes: (l) => lines(l, 7) },
  { name: 'lines8', boxes: 'all', notes: (l) => lines(l, 8) },
  { name: 'page3', boxes: 'all', notes: (l) => lines(l, 18) },
  { name: 'spaced12', boxes: 'all', notes: (l) => shortLines(l, 12, '\n\n') },
  { name: 'spaced4', boxes: 'all', notes: (l) => shortLines(l, 4, '\n\n') },
  { name: 'para1', boxes: 'all', notes: (l) => paragraph(l, 1000) },
  { name: 'para3', boxes: 'all', notes: (l) => [paragraph(l, 330, 1), paragraph(l, 330, 11), paragraph(l, 330, 21)].join('\n\n') },
  { name: 'verylong', boxes: 'all', notes: (l) => Array.from({ length: 40 }, (_, i) => `${i + 1}. ${SHORT[l][i % 5]} ${POOL[l][i % 8]}`.slice(0, 24).trim()).join('\n') },
  { name: 'mixed', boxes: 'none', notes: (l) => `${lines(l, 2)}\n\n${paragraph(l, 500, 3)}\n${lines(l, 2, 20)}` },
];

const SWEEP_FILLS = [
  ...Array.from({ length: 40 }, (_, i) => ({ name: `n${i + 1}`, boxes: 'all', notes: (l) => Array.from({ length: i + 1 }, (_, k) => `${k + 1}. ${POOL[l][k % 8]}`.slice(0, 23).trim()).join('\n') })),
  ...Array.from({ length: 20 }, (_, i) => ({ name: `s${i + 1}`, boxes: 'all', notes: (l) => shortLines(l, i + 1, '\n\n') })),
];

const NO_JS_FILLS = [
  { name: 'blank', boxes: 'none', notes: () => '', twoPages: true },
  { name: 'normal', boxes: 'some', notes: (l) => lines(l, 3), twoPages: true },
  { name: 'full', boxes: 'all', notes: (l) => lines(l, 6), twoPages: true },
];

const FILLS = (NO_JS ? NO_JS_FILLS : SWEEP ? SWEEP_FILLS : GRID).filter((f) => !ONLY || ONLY.includes(f.name));

const BOX = {
  en: { recipe: 'Bangkok Saison', recipeMax: 'Bangkok Saison with lemongrass, galangal and lime', addition: 'Saaz', additionMax: 'Saaz and Hallertau Mittelfrueh pellets', yeast: 'Belle Saison', yeastMax: 'Belle Saison dry yeast, 11 g' },
  th: { recipe: 'เซซองบางกอก', recipeMax: 'เซซองบางกอกใส่ตะไคร้ ข่า และมะนาว สูตรปรับปรุงครั้งที่สามของปีนี้', addition: 'ซาซ', additionMax: 'ฮอปส์ซาซและฮาลเลอร์เทาแบบเม็ด สำหรับต้ม', yeast: 'เบลล์เซซอง', yeastMax: 'ยีสต์แห้งเบลล์เซซอง 11 กรัม ซองเดียว' },
};

async function fill(page, lang, f) {
  await page.evaluate(({ t, boxes }) => {
    const sheet = document.getElementById('sheet');
    const shown = (el) => el.getClientRects().length > 0;
    const inputs = [...sheet.querySelectorAll('input[type="text"]')].filter(shown);
    const ticks = [...sheet.querySelectorAll('input[type="checkbox"]')].filter(shown);
    const max = boxes === 'max';
    const value = (id) => {
      if (id === 'recipe') return max ? t.recipeMax : t.recipe;
      if (id === 'brew-date') return '3 Dec 2026';
      if (/-name$/.test(id)) return max ? t.additionMax : t.addition;
      if (id === 'yeast') return max ? t.yeastMax : t.yeast;
      if (/gravity$|^og$/.test(id)) return '1.050';
      if (/grams$/.test(id)) return '25';
      if (/time$|length$/.test(id)) return '60';
      if (/temp/.test(id)) return '66.5';
      return '23.5';
    };
    const some = new Set(['recipe', 'brew-date', 'batch-size', 'boil-length', 'addition-1-name', 'addition-1-grams', 'addition-1-time', 'og', 'yeast']);
    if (boxes !== 'none') {
      let firstTemp = true;
      for (const input of inputs) {
        const take = boxes !== 'some' || some.has(input.id) || (firstTemp && /temp/.test(input.id));
        if (/temp/.test(input.id)) firstTemp = false;
        if (!take) continue;
        const v = value(input.id);
        input.value = input.maxLength > 0 ? v.slice(0, input.maxLength) : v;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      for (const [i, box] of ticks.entries()) {
        if (boxes === 'some' && i >= 4) break;
        box.checked = true;
        box.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  }, { t: BOX[lang], boxes: f.boxes });
  const notes = f.notes(lang);
  if (notes.length > 1000) throw new Error(`${f.name}: ${notes.length} characters, more than the box takes`);
  // fill() types the whole value and fires input, as typing does.
  await page.fill('#notes', notes);
  return notes;
}

// ------------------------------------------------------------- PDF reading

async function words(pdf) {
  const { stdout } = await run('pdftotext', ['-bbox', pdf, '-'], { maxBuffer: 64 << 20 });
  return [...stdout.matchAll(/<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g)].map((m) => ({
    width: Number(m[1]),
    height: Number(m[2]),
    words: [...m[3].matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)].map((w) => ({
      x: Number(w[1]), yMin: Number(w[2]), yMax: Number(w[4]), text: w[5].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'"),
    })),
  }));
}

const DPI = 96;
const PT = 72 / DPI;
const near = (c, r, g, b, tol) => Math.abs(c[0] - r) <= tol && Math.abs(c[1] - g) <= tol && Math.abs(c[2] - b) <= tol;

/** Full-width lines on each page: { y (pt), kind: 'rule' | 'divider' }. */
async function lines96(pdf, dir) {
  const prefix = path.join(dir, `r${process.hrtime.bigint()}`);
  await run('pdftoppm', ['-r', String(DPI), pdf, prefix]);
  const base = path.basename(prefix);
  const files = fs.readdirSync(dir).filter((f) => f.startsWith(`${base}-`) && f.endsWith('.ppm'))
    .sort((a, b) => Number(a.match(/-(\d+)\.ppm$/)[1]) - Number(b.match(/-(\d+)\.ppm$/)[1]));
  return files.map((f) => {
    const buf = fs.readFileSync(path.join(dir, f));
    fs.unlinkSync(path.join(dir, f));
    const head = buf.toString('latin1', 0, 40).match(/^P6\s+(\d+)\s+(\d+)\s+(\d+)\s/);
    const [w, h] = [Number(head[1]), Number(head[2])];
    const at = head[0].length;
    const rows = [];
    for (let y = 0; y < h; y += 1) {
      let run = 0;
      let grey = 0;
      let best = 0;
      let bestGrey = 0;
      for (let x = 0; x < w; x += 1) {
        const o = at + (y * w + x) * 3;
        const c = [buf[o], buf[o + 1], buf[o + 2]];
        if ((c[0] + c[1] + c[2]) / 3 < 240) {
          run += 1;
          // #D5DEE6, the --line colour, and not the edge of a teal rule.
          if (near(c, 213, 222, 230, 8) && Math.abs(c[1] - c[0] - 9) <= 5) grey += 1;
          if (run > best) { best = run; bestGrey = grey; }
        } else {
          run = 0;
          grey = 0;
        }
      }
      if (best > w * 0.5) rows.push({ y, divider: bestGrey > best * 0.5 });
    }
    const out = [];
    for (const r of rows) {
      const last = out.at(-1);
      if (last && r.y - last.last <= 1) {
        last.last = r.y;
        last.divider ||= r.divider;
      } else out.push({ first: r.y, last: r.y, divider: r.divider });
    }
    return out.map((r) => ({ y: ((r.first + r.last + 1) / 2) * PT, kind: r.divider ? 'divider' : 'rule' }));
  });
}

/** Words grouped into lines on paper: { top, bottom, text }. */
function toLines(ws) {
  const sorted = [...ws].sort((a, b) => (a.yMin + a.yMax) / 2 - (b.yMin + b.yMax) / 2 || a.x - b.x);
  const out = [];
  for (const w of sorted) {
    const mid = (w.yMin + w.yMax) / 2;
    const last = out.at(-1);
    if (last && Math.abs(mid - last.mid) < (w.yMax - w.yMin) * 0.4) last.words.push(w);
    else out.push({ mid, words: [w] });
  }
  return out.map((l) => {
    l.words.sort((a, b) => a.x - b.x);
    return { top: Math.min(...l.words.map((w) => w.yMin)), bottom: Math.max(...l.words.map((w) => w.yMax)), text: l.words.map((w) => w.text).join(' ') };
  });
}

const squash = (s) => s.normalize('NFC').replace(/\s+/g, '');
const HEADING = { en: 'Notes', th: 'บันทึกเพิ่มเติม' };

// --------------------------------------------------------------- checking

/** What the page script should put in #notes-print (brew-day-page.js, T35). */
function expectedPrint(typed) {
  return typed.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
}

function check({ pages, rules, lang, printed, typed, fill: f, scale, noJs, lineHeight }) {
  const problems = [];
  const facts = { pages: pages.length };
  const add = (kind, text) => problems.push(`${kind}: ${text}`);

  // empty-page
  pages.forEach((p, i) => {
    if (p.words.length === 0) {
      const n = (rules[i] ?? []).filter((r) => r.kind === 'rule').length;
      add('empty-page', `page ${i + 1} holds ${n ? `only ${n} ruled line(s)` : 'nothing'}`);
    }
  });

  // two-pages
  if (scale === 1 && f.twoPages && pages.length !== 2) add('two-pages', `${pages.length} pages at 100 %`);

  // divider (the PDF)
  rules.forEach((r, i) => r.filter((x) => x.kind === 'divider').forEach((x) => add('divider', `page ${i + 1}: a grey line at ${x.y.toFixed(1)} pt`)));

  // heading
  const hp = pages.findIndex((p) => p.words.some((w) => w.text === HEADING[lang]));
  if (hp < 0) {
    add('heading', 'no Notes heading on paper');
    return { problems, facts };
  }
  const head = pages[hp].words.find((w) => w.text === HEADING[lang]);
  facts.headingPage = hp + 1;
  const under = (ws) => ws.filter((w) => (w.yMin + w.yMax) / 2 > head.yMax);
  const notePages = pages.slice(hp).map((p, k) => ({
    index: hp + k,
    lines: toLines(k === 0 ? under(p.words) : p.words),
    rules: (rules[hp + k] ?? []).filter((r) => r.kind === 'rule' && (k > 0 || r.y > head.yMax)),
  }));

  // Did the notes part move whole to a new page, and how much of the page
  // before it is empty? (The part's teal rule is the first thing on the page.)
  const headAtTop = !pages[hp].words.some((w) => w.yMax < head.yMin - 1);
  if (headAtTop && hp > 0) {
    const prev = pages[hp - 1];
    const bottom = Math.max(...prev.words.map((w) => w.yMax), ...(rules[hp - 1] ?? []).map((r) => r.y));
    const contentBottom = prev.height - (15 / 25.4) * 72; // @page margin 15mm
    facts.movedWhole = true;
    facts.emptyBefore = Math.max(0, (contentBottom - bottom) / (contentBottom - (15 / 25.4) * 72));
  }

  if (noJs) {
    // The textarea is the notes box: its edges are the lines under the heading.
    const first = notePages[0];
    if (first.lines.length + first.rules.length < 2) add('heading', `page ${hp + 1}: nothing under the heading`);
    for (const p of notePages.slice(1)) if (p.lines.length === 0) add('run-on', `page ${p.index + 1}: no text`);
    return { problems, facts };
  }

  const typedLines = notePages.flatMap((p) => p.lines.map((l) => ({ ...l, page: p.index })));
  const allRules = notePages.flatMap((p) => p.rules.map((r) => ({ ...r, page: p.index })));

  // One line of notes on paper: the print line-height, CSS px to pt, scaled.
  const pitch = lineHeight * 0.75 * scale;
  // Lines as orphans and widows count them: a blank line between typed
  // lines is a line too (pre-wrap keeps it).
  const boxes = (ls) => (ls.length ? Math.max(ls.length, Math.round((ls.at(-1).top - ls[0].top) / pitch) + 1) : 0);
  const blank = printed ? printed.split('\n').filter((l) => !l.trim()).length : 0;

  // heading: never last, with its first lines under it
  const first = notePages[0];
  const typedBoxes = typedLines.length + blank;
  if (first.lines.length + first.rules.length === 0) add('heading', `page ${hp + 1}: the heading is the last thing on the page`);
  else if (boxes(first.lines) < Math.min(3, typedBoxes) || boxes(first.lines) + first.rules.length < Math.min(3, typedBoxes + allRules.length)) {
    add('heading', `page ${hp + 1}: ${first.lines.length} typed (${boxes(first.lines)} lines with blank ones) and ${first.rules.length} ruled line(s) under the heading`);
  }

  // run-on
  for (const p of notePages.slice(1)) {
    const top = p.lines.length ? p.lines[0].top : Infinity;
    const rule = p.rules.length ? p.rules[0].y : Infinity;
    if (rule < top) add('run-on', `page ${p.index + 1} starts with a ruled line`);
  }
  facts.runOn = notePages.slice(1).map((p) => ({ typed: p.lines.length, lines: boxes(p.lines), ruled: p.rules.length }));

  // text
  const want = expectedPrint(typed);
  if (printed !== want) add('text', `#notes-print is not the typed notes tidied (${JSON.stringify(printed.slice(0, 60))}...)`);
  const got = squash(typedLines.map((l) => l.text).join(''));
  if (got !== squash(printed)) {
    let i = 0;
    const exp = squash(printed);
    while (i < got.length && got[i] === exp[i]) i += 1;
    add('text', `typed notes differ on paper from character ${i}: paper "${got.slice(i, i + 30)}", typed "${exp.slice(i, i + 30)}" (${got.length} vs ${exp.length} characters)`);
  }

  // breaks: walk the typed lines over the lines on paper.
  if (printed && got === squash(printed)) {
    const hard = printed.split('\n');
    let at = 0;
    let blankBefore = false;
    for (const [h, text] of hard.entries()) {
      const want2 = squash(text);
      if (!want2) {
        blankBefore = true;
        continue;
      }
      const start = at;
      let acc = '';
      while (at < typedLines.length && acc.length < want2.length) acc += squash(typedLines[at++].text);
      if (acc !== want2) {
        add('breaks', `typed line ${h + 1} doesn't start or end a line on paper`);
        break;
      }
      if (start > 0 && pitch) {
        const a = typedLines[start - 1];
        const b = typedLines[start];
        if (a.page === b.page) {
          const gap = b.top - a.top;
          if (blankBefore && gap < pitch * 1.6) add('breaks', `the blank line before typed line ${h + 1} is gone (gap ${gap.toFixed(1)} pt, line ${pitch.toFixed(1)} pt)`);
          if (!blankBefore && gap > pitch * 1.4) add('breaks', `an extra gap before typed line ${h + 1} (${gap.toFixed(1)} pt, line ${pitch.toFixed(1)} pt)`);
        }
      }
      blankBefore = false;
    }
  }

  // ruled
  const hardCount = printed === '' ? 0 : printed.split('\n').length;
  const wantRules = Math.max(0, 8 - hardCount);
  if (allRules.length !== wantRules) add('ruled', `${allRules.length} ruled lines on paper, ${wantRules} expected`);
  const rulePages = [...new Set(allRules.map((r) => r.page))];
  if (rulePages.length > 1) add('ruled', `ruled lines split over pages ${rulePages.map((p) => p + 1).join(' and ')}`);
  if (allRules.length && typedLines.length) {
    const lastTyped = typedLines.at(-1);
    const firstRule = allRules[0];
    if (firstRule.page < lastTyped.page || (firstRule.page === lastTyped.page && firstRule.y < lastTyped.bottom - 1)) add('ruled', 'a ruled line comes before the last typed line');
  }
  facts.rulesPage = rulePages.map((p) => p + 1);
  return { problems, facts };
}

/**
 * In the print styles: elements shown on the sheet with a #D5DEE6 border
 * (none should have one), and the notes' line height in CSS px.
 */
async function printStyles(page) {
  await page.emulateMedia({ media: 'print' });
  const found = await page.evaluate(() => {
    const out = [];
    const lineHeight = parseFloat(getComputedStyle(document.querySelector('.sheet__part--notes')).lineHeight);
    for (const el of document.querySelectorAll('#sheet *')) {
      if (!el.getClientRects().length) continue;
      const s = getComputedStyle(el);
      for (const side of ['top', 'right', 'bottom', 'left']) {
        if (s[`border-${side}-style`] !== 'none' && parseFloat(s[`border-${side}-width`]) > 0 && s[`border-${side}-color`] === 'rgb(213, 222, 230)') {
          out.push(`${el.tagName.toLowerCase()}#${el.id || ''}.${[...el.classList].join('.')} border-${side}`);
        }
      }
    }
    return { dividers: out, lineHeight };
  });
  await page.emulateMedia({ media: null });
  return found;
}

// --------------------------------------------------------------------- run

async function main() {
  const server = await serve();
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 't40-tester-'));
  if (KEEP) fs.mkdirSync(KEEP, { recursive: true });
  const results = [];
  const jobs = [];
  for (const lang of LANGS) for (const setup of SETUPS) for (const f of FILLS) jobs.push({ lang, setup, f });

  const worker = async () => {
    const context = await browser.newContext({ javaScriptEnabled: !NO_JS });
    await context.route('**/*', (route) => (route.request().url().startsWith(origin) ? route.continue() : route.abort()));
    const page = await context.newPage();
    while (jobs.length) {
      const { lang, setup, f } = jobs.shift();
      await page.goto('about:blank');
      await page.goto(`${origin}/${lang === 'th' ? 'th/' : ''}brew-day.html${NO_JS ? '' : `#setup=${setup}`}`, { waitUntil: 'load' });
      if (!NO_JS) await page.waitForFunction(() => !document.getElementById('print-sheet').hidden);
      const typed = await fill(page, lang, f);
      const printed = NO_JS ? '' : await page.$eval('#notes-print', (el) => el.textContent);
      const { dividers, lineHeight } = await printStyles(page);
      for (const paper of PAPERS) {
        for (const scale of SCALES) {
          const file = path.join(work, `${lang}-${setup}-${f.name}-${paper}-${Math.round(scale * 100)}.pdf`);
          await page.pdf({ path: file, format: paper, scale, printBackground: true });
          const [pages, rules] = await Promise.all([words(file), lines96(file, work)]);
          const { problems, facts } = check({ pages, rules, lang, printed, typed, fill: f, scale, noJs: NO_JS, lineHeight });
          for (const d of dividers) problems.push(`divider: ${d} prints in the line colour`);
          results.push({ lang, setup, fill: f.name, paper, scale, ...facts, problems });
          if (KEEP && problems.length) fs.copyFileSync(file, path.join(KEEP, path.basename(file)));
          fs.unlinkSync(file);
        }
      }
    }
    await context.close();
  };

  try {
    await Promise.all(Array.from({ length: 4 }, worker));
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(work, { recursive: true, force: true });
  }

  const bad = results.filter((r) => r.problems.length);
  for (const r of bad) console.log(`FAIL ${r.lang} ${r.setup} ${r.fill} ${r.paper} ${Math.round(r.scale * 100)} % (${r.pages} pages): ${r.problems.join('; ')}`);
  console.log('');
  for (const scale of SCALES) {
    const at = results.filter((r) => r.scale === scale);
    const kinds = {};
    for (const r of at) for (const p of r.problems) kinds[p.split(':')[0]] = (kinds[p.split(':')[0]] ?? 0) + 1;
    console.log(`${String(Math.round(scale * 100)).padStart(3)} %: ${at.length} printouts, ${at.filter((r) => r.problems.length).length} with a problem ${JSON.stringify(kinds)}`);
  }
  console.log(`total: ${results.length} printouts, ${bad.length} with a problem, ${results.filter((r) => r.problems.some((p) => p.startsWith('empty-page'))).length} with a page of ruled lines alone or nothing`);
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(results, null, 1));
  process.exitCode = bad.length ? 1 : 0;
}

// T44 tester: run by hand as before; required (brew-day-t44-tester-print.cjs),
// it only hands over its fills and checks.
if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 2;
  });
}

module.exports = { POOL, SHORT, BOX, HEADING, fill, words, lines96, toLines, check, printStyles, expectedPrint };
