#!/usr/bin/env node
// T40 tester: the brew day sheet before and after T40, side by side. Not
// part of npm test (no browser there); run it by hand where Playwright and
// poppler-utils (pdftoppm) are installed.
//
//   node tests/brew-day-t40-tester-screen.cjs --old DIR [--new DIR]
//   --part screen|print   one half only    --langs en   --widths 320,360
//
// DIR is a copy of docs/ (for the old one: git archive 5bd6ccd docs | tar -x
// in a scratch folder). --new defaults to this repo's docs/.
//
// 1. On screen nothing changes: brew-day.html and th/brew-day.html, every
//    setup, blank and filled in (boxes, ticks, notes), at 320, 360, 768 and
//    1280 px, with text at 100 % and 200 % (the browser's text size, CDP
//    Page.setFontSizes, and the page's root font size). Every element's box
//    and a full-page screenshot must be the same.
// 2. On paper at 100 %, a blank, a normal and a full sheet: each page drawn
//    at 96 dpi, old against new. Page 1 must be the same; on page 2 the rows
//    that differ are listed (the notes part is where the fix is).
//
// Fonts are the fallbacks (Inter, Loma): every request off the local server
// is stopped.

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
const OLD = path.resolve(opt('old', ''));
const NEW = path.resolve(opt('new', path.join(__dirname, '..', 'docs')));
const PART = opt('part', 'both');
const LANGS = opt('langs', 'en,th').split(',');
const WIDTHS = opt('widths', '320,360,768,1280').split(',').map(Number);
if (!opt('old', null)) {
  console.error('--old DIR is needed');
  process.exit(2);
}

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

const NOTES = {
  en: '1. Mash in at 67 °C, settled at 66 °C.\n2. Added 1 L of hot water.\n\n3. Next time: mill finer and mash a little longer, and check the thermometer before the mash.',
  th: '1. แมชที่ 67 °C แล้วลดลงเหลือ 66 °C\n2. เติมน้ำร้อน 1 ลิตร\n\n3. ครั้งหน้า บดมอลต์ให้ละเอียดขึ้นและแมชนานขึ้นอีกนิด และเช็กเทอร์โมมิเตอร์ก่อนแมช',
};

async function fillIn(page, lang, how) {
  if (how === 'blank') return;
  await page.evaluate((all) => {
    const sheet = document.getElementById('sheet');
    const shown = (el) => el.getClientRects().length > 0;
    for (const input of [...sheet.querySelectorAll('input[type="text"]')].filter(shown)) {
      if (!all && !['recipe', 'og', 'yeast'].includes(input.id)) continue;
      input.value = input.id === 'recipe' ? 'Bangkok Saison' : '66.5';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    for (const [i, box] of [...sheet.querySelectorAll('input[type="checkbox"]')].filter(shown).entries()) {
      if (!all && i > 3) break;
      box.checked = true;
      box.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }, how === 'full');
  await page.fill('#notes', how === 'blank' ? '' : NOTES[lang]);
}

/** Every element's box, and whether it shows. */
const boxes = (page) => page.evaluate(() => [...document.querySelectorAll('body *')].map((el, i) => {
  const r = el.getBoundingClientRect();
  return `${i} ${el.tagName}#${el.id}.${el.className} ${r.x.toFixed(2)},${r.y.toFixed(2)} ${r.width.toFixed(2)}x${r.height.toFixed(2)} ${el.getClientRects().length > 0}`;
}));

function ppmPages(pdf, dir, tag) {
  const prefix = path.join(dir, tag);
  execFileSync('pdftoppm', ['-r', '96', pdf, prefix]);
  return fs.readdirSync(dir).filter((f) => f.startsWith(`${tag}-`) && f.endsWith('.ppm')).sort()
    .map((f) => {
      const buf = fs.readFileSync(path.join(dir, f));
      fs.unlinkSync(path.join(dir, f));
      const head = buf.toString('latin1', 0, 40).match(/^P6\s+(\d+)\s+(\d+)\s+(\d+)\s/);
      return { w: Number(head[1]), h: Number(head[2]), px: buf.subarray(head[0].length) };
    });
}

/** Rows (in CSS px at 100 %) where two drawn pages differ, as ranges. */
function rowDiff(a, b) {
  if (!a || !b) return ['a page is missing'];
  const rows = [];
  for (let y = 0; y < Math.min(a.h, b.h); y += 1) {
    const s = y * a.w * 3;
    if (Buffer.compare(a.px.subarray(s, s + a.w * 3), b.px.subarray(s, s + b.w * 3)) !== 0) rows.push(y);
  }
  const ranges = [];
  for (const y of rows) {
    const last = ranges.at(-1);
    if (last && y - last[1] <= 2) last[1] = y;
    else ranges.push([y, y]);
  }
  return ranges.map(([p, q]) => `${p}-${q}`);
}

async function main() {
  const servers = { old: await serve(OLD), new: await serve(NEW) };
  const origin = (k) => `http://127.0.0.1:${servers[k].address().port}`;
  const browser = await chromium.launch();
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 't40-screen-'));
  const problems = [];
  let compared = 0;

  const open = async (which, opts = {}) => {
    const context = await browser.newContext({ viewport: { width: opts.width ?? 1280, height: 800 } });
    await context.route('**/*', (route) => (route.request().url().startsWith(origin(which)) ? route.continue() : route.abort()));
    const page = await context.newPage();
    if (opts.text === 'browser') {
      const cdp = await context.newCDPSession(page);
      await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
    }
    return { context, page };
  };
  const load = async (page, which, lang, setup) => {
    await page.goto(`${origin(which)}/${lang === 'th' ? 'th/' : ''}brew-day.html#setup=${setup}`, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('print-sheet').hidden);
  };

  // 1. Screen.
  for (const lang of PART === 'print' ? [] : LANGS) {
    for (const width of WIDTHS) {
      for (const text of ['100', 'browser', 'root']) {
        const pair = { old: await open('old', { width, text }), new: await open('new', { width, text }) };
        for (const setup of ['biab', 'all-in-one', 'three-vessel', 'extract']) {
          for (const how of ['blank', 'full']) {
            const got = {};
            for (const which of ['old', 'new']) {
              const { page } = pair[which];
              await load(page, which, lang, setup);
              // The page's CSP stops a style tag; the CSSOM is allowed.
              if (text === 'root') await page.evaluate(() => document.documentElement.style.setProperty('font-size', '200%', 'important'));
              await fillIn(page, lang, how);
              await page.evaluate(() => document.activeElement?.blur());
              got[which] = { boxes: await boxes(page), shot: await page.screenshot({ fullPage: true }), wide: await page.evaluate(() => document.documentElement.scrollWidth) };
            }
            compared += 1;
            const where = `screen ${lang} ${width} px, text ${text === '100' ? '100 %' : `200 % (${text})`}, ${setup}, ${how}`;
            const diff = got.old.boxes.findIndex((b, i) => b !== got.new.boxes[i]);
            if (diff >= 0 || got.old.boxes.length !== got.new.boxes.length) problems.push(`${where}: element box differs: ${got.old.boxes[diff]} -> ${got.new.boxes[diff]}`);
            if (!got.old.shot.equals(got.new.shot)) problems.push(`${where}: screenshot differs`);
            if (got.new.wide > width) problems.push(`${where}: page ${got.new.wide} px wide`);
          }
        }
        await pair.old.context.close();
        await pair.new.context.close();
      }
    }
  }
  console.log(`screen: ${compared} states compared (boxes and screenshots)`);

  // 2. Paper at 100 %.
  let printed = 0;
  const notes = [];
  for (const lang of PART === 'screen' ? [] : LANGS) {
    const pair = { old: await open('old'), new: await open('new') };
    for (const setup of ['biab', 'all-in-one', 'three-vessel', 'extract']) {
      for (const how of ['blank', 'normal', 'full']) {
        for (const paper of ['A4', 'Letter']) {
          const pages = {};
          for (const which of ['old', 'new']) {
            const { page } = pair[which];
            await load(page, which, lang, setup);
            await fillIn(page, lang, how === 'normal' ? 'some' : how);
            const file = path.join(work, `${which}.pdf`);
            await page.pdf({ path: file, format: paper, scale: 1, printBackground: true });
            pages[which] = ppmPages(file, work, which);
          }
          printed += 1;
          const where = `print ${lang} ${setup} ${how} ${paper} 100 %`;
          if (pages.old.length !== pages.new.length) problems.push(`${where}: ${pages.old.length} pages before, ${pages.new.length} after`);
          const first = rowDiff(pages.old[0], pages.new[0]);
          if (first.length) problems.push(`${where}: page 1 differs at rows ${first.join(', ')}`);
          for (let i = 1; i < Math.max(pages.old.length, pages.new.length); i += 1) {
            const d = rowDiff(pages.old[i], pages.new[i]);
            if (d.length) notes.push(`${where}: page ${i + 1} differs at rows ${d.join(', ')} (96 dpi)`);
          }
        }
      }
    }
    await pair.old.context.close();
    await pair.new.context.close();
  }
  console.log(`print: ${printed} sheets at 100 % compared page by page`);
  for (const n of notes) console.log(`  ${n}`);

  await browser.close();
  servers.old.close();
  servers.new.close();
  fs.rmSync(work, { recursive: true, force: true });
  for (const p of problems) console.log(`FAIL ${p}`);
  console.log(problems.length ? `${problems.length} problem(s)` : 'no differences on screen, and page 1 the same on paper');
  process.exitCode = problems.length ? 1 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 2;
});
