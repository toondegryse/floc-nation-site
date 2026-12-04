#!/usr/bin/env node
// T44 tester: nothing changes on screen. The brew day page before T44 (a
// copy of c111d59's docs/) and now, side by side, with the notes that T44
// marks: blank, short, just under 400 characters, long (marked to run on),
// ten lines (every ruled line taken, #notes-lines hidden), and long notes
// typed then deleted back under 400. Not part of npm test (no browser
// there); run it by hand where Playwright is installed.
//
//   node tests/brew-day-t44-tester-screen.cjs --old DIR [--new DIR]
//   --langs en  --widths 320,360  --setups biab
//
// DIR: git archive c111d59 docs | tar -x -C <scratch folder>, then
// <scratch folder>/docs. --new defaults to this repo's docs/.
//
// For each state, old against new: every element's box, a full-page
// screenshot and the page's accessibility tree (aria snapshot) must be the
// same, and the page no wider than the window. On the new page the run-on
// mark and #notes-lines must be as T44 sets them, so each state really
// exercises the change. Text at 100 % and at 200 % (the browser's text
// size, CDP Page.setFontSizes). Every request off the local server is
// stopped (fonts: Inter, Loma).

'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
if (!opt('old', null)) {
  console.error('--old DIR is needed');
  process.exit(2);
}
const OLD = path.resolve(opt('old', ''));
const NEW = path.resolve(opt('new', path.join(__dirname, '..', 'docs')));
const LANGS = opt('langs', 'en,th').split(',');
const WIDTHS = opt('widths', '320,360').split(',').map(Number);
const SETUPS = opt('setups', 'biab,all-in-one,three-vessel,extract').split(',');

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

const SENTENCES = {
  en: 'Mash in at 67 °C, settled at 66 °C after ten minutes. Added 1 L of hot water to bring the mash back up. Pre-boil gravity 1.044, two points under the plan. Boil-off was higher than expected: 4.5 L an hour. Chilled to 22 °C in twenty minutes with the coil. Pitched one packet of yeast, no starter this time. Next time: mill finer and mash a little longer. Whirlpool hops sat for fifteen minutes at 80 °C. ',
  th: 'แมชที่ 67 °C แล้วลดลงเหลือ 66 °C หลังสิบนาที เติมน้ำร้อน 1 ลิตรเพื่อให้อุณหภูมิแมชกลับขึ้นมา ค่าความถ่วงก่อนต้ม 1.044 ต่ำกว่าแผนสองจุด น้ำระเหยระหว่างต้มมากกว่าที่คิด 4.5 ลิตรต่อชั่วโมง ทำให้เย็นลงถึง 22 °C ภายในยี่สิบนาทีด้วยคอยล์ ใส่ยีสต์หนึ่งซอง ครั้งนี้ไม่ได้ทำสตาร์ทเตอร์ ',
};
/** Exactly n characters, no space at the end. */
const chars = (lang, n) => SENTENCES[lang].repeat(Math.ceil(n / SENTENCES[lang].length) + 1).slice(0, n).replace(/\s$/, '.');

// mark: whether T44 marks the notes part to run on; hidden: #notes-lines hidden.
const STATES = [
  { name: 'blank', notes: () => '', mark: false, hidden: false },
  { name: 'short', notes: (l) => `${chars(l, 40)}\n${chars(l, 30)}\n\n${chars(l, 50)}`, mark: false, hidden: false },
  { name: '399', notes: (l) => chars(l, 399), mark: false, hidden: false },
  { name: 'long', notes: (l) => chars(l, 700), mark: true, hidden: false },
  { name: 'ten-lines', notes: (l) => Array.from({ length: 10 }, (_, i) => `${i + 1}. ${chars(l, 20)}`).join('\n'), mark: true, hidden: true },
  { name: 'deleted-back', notes: (l) => chars(l, 450), back: 60, mark: false, hidden: false },
];

async function main() {
  const servers = { old: await serve(OLD), new: await serve(NEW) };
  const origin = (k) => `http://127.0.0.1:${servers[k].address().port}`;
  const browser = await chromium.launch();
  const problems = [];
  let compared = 0;

  const open = async (which, width, text) => {
    const context = await browser.newContext({ viewport: { width, height: 800 } });
    await context.route('**/*', (route) => (route.request().url().startsWith(origin(which)) ? route.continue() : route.abort()));
    const page = await context.newPage();
    if (text === '200') {
      const cdp = await context.newCDPSession(page);
      await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
    }
    return { context, page };
  };

  for (const lang of LANGS) {
    for (const width of WIDTHS) {
      for (const text of ['100', '200']) {
        const pair = { old: await open('old', width, text), new: await open('new', width, text) };
        for (const setup of SETUPS) {
          for (const s of STATES) {
            const got = {};
            for (const which of ['old', 'new']) {
              const { page } = pair[which];
              await page.goto('about:blank');
              await page.goto(`${origin(which)}/${lang === 'th' ? 'th/' : ''}brew-day.html#setup=${setup}`, { waitUntil: 'load' });
              await page.waitForFunction(() => !document.getElementById('print-sheet').hidden);
              const notes = s.notes(lang);
              if (s.back) {
                await page.click('#notes');
                await page.keyboard.insertText(notes);
                for (let k = 0; k < s.back; k += 1) await page.keyboard.press('Backspace');
              } else {
                await page.fill('#notes', notes);
              }
              await page.evaluate(() => document.activeElement?.blur());
              got[which] = {
                boxes: await page.evaluate(() => [...document.querySelectorAll('body *')].map((el, i) => {
                  const r = el.getBoundingClientRect();
                  return `${i} ${el.tagName}#${el.id} ${r.x.toFixed(2)},${r.y.toFixed(2)} ${r.width.toFixed(2)}x${r.height.toFixed(2)} ${el.getClientRects().length > 0}`;
                })),
                shot: await page.screenshot({ fullPage: true }),
                // The language link carries the server's address, which differs.
                aria: (await page.locator('body').ariaSnapshot()).replaceAll(origin(which), ''),
                wide: await page.evaluate(() => document.documentElement.scrollWidth),
                mark: await page.evaluate(() => ({ on: document.querySelector('.sheet__part--notes').classList.contains('sheet__part--run-on'), hidden: document.getElementById('notes-lines').hidden, printed: document.getElementById('notes-print').textContent.length })),
              };
            }
            compared += 1;
            const where = `${lang} ${width} px, text ${text} %, ${setup}, ${s.name}`;
            const diff = got.old.boxes.findIndex((b, i) => b !== got.new.boxes[i]);
            if (diff >= 0 || got.old.boxes.length !== got.new.boxes.length) problems.push(`${where}: element box differs: ${got.old.boxes[diff]} -> ${got.new.boxes[diff]}`);
            if (!got.old.shot.equals(got.new.shot)) problems.push(`${where}: screenshot differs`);
            if (got.old.aria !== got.new.aria) problems.push(`${where}: accessibility tree differs`);
            if (got.new.wide > width) problems.push(`${where}: page ${got.new.wide} px wide`);
            if (got.new.mark.on !== s.mark || got.new.mark.hidden !== s.hidden) problems.push(`${where}: new page has mark ${got.new.mark.on}, #notes-lines hidden ${got.new.mark.hidden} (${got.new.mark.printed} characters); expected ${s.mark}, ${s.hidden}`);
            if (got.old.mark.on) problems.push(`${where}: the old page has the mark (wrong --old?)`);
          }
        }
        await pair.old.context.close();
        await pair.new.context.close();
      }
    }
  }
  await browser.close();
  servers.old.close();
  servers.new.close();
  for (const p of problems) console.log(`FAIL ${p}`);
  console.log(`screen: ${compared} states compared old against new (boxes, screenshots, accessibility tree, width); ${problems.length} problem(s)`);
  process.exitCode = problems.length ? 1 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 2;
});
