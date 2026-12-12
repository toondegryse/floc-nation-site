#!/usr/bin/env node
// T45 tester: the brew day sheet's cards stay inside the page's content edge
// on 280 to 288 px screens and zoomed phones, and nothing else moves. An
// independent check in Chromium (Playwright). Not part of npm test (no
// browser there); run it by hand where Playwright is installed. It serves
// each docs/ copy on a local port and stops every other request, so the
// fonts are the fallbacks (Inter for Latin, Loma for Thai).
//
// Fonts: fallback (as served); wider (--font swapped for DejaVu Sans, wider
// than Manrope; no Thai letters, so Thai stays on Loma); stress (DejaVu Sans
// and 0.1em letter-spacing on the root: a font far wider than any real one).
//
//   node tests/large-text-t45-tester.cjs --mode MODE --docs DIR [--base DIR] [--json F]
//
//   --mode band     the done-when's sizes: brew day sheet, English and Thai,
//                   280 to 320 px (1 px), the root at 100 to 101 % (0.05 %),
//                   every setup, boxes blank and filled, three fonts
//   --mode zoom     page zoom at 100 % text, two ways: CSS zoom on the root
//                   of a 360, 390, 412 or 430 px screen, leaving 280.0 to
//                   290.0 CSS px (0.1 px); and 280 to 290 CSS px at device
//                   pixel ratios 1.5, 2, 2.625, 3 and 4.5
//   --mode normal   100 % text, all 16 pages, --docs against --base: every
//                   element's box and every line of text, 280 to 1280 px
//                   (1 px); brew day pages in every setup, blank and filled;
//                   fallback and wider fonts. Lists what differs at 280 to
//                   288 px element by element.
//   --mode large    the large-text layout: root at 150 and 200 %, and the
//                   browser's own text size at 24 and 32 px; 280 to 480 px
//                   (1 px), every setup and fill, three fonts; each label on
//                   its own line where the layout is on, nothing past its
//                   card or the screen, and #sheet against --base
//   --mode print    --docs against --base on paper: page.pdf (A4, Letter;
//                   root 100, 150, 200 %; every setup and fill; English and
//                   Thai): page count and the PDF bytes (dates and ids
//                   taken out); and in print media every element's box and
//                   every computed style
//   --mode where    a browser that can't read :where(): site.css served with
//                   both ":where(" made unreadable (CSSOM: both rules gone)
//                   and laid out against --base; and with only the label
//                   rule's made unreadable, to show why they go together
//   --mode grid     every text size 100 to 200 % (1 %), 280 to 480 px (2 px),
//                   two setups, English and Thai, two fonts: #sheet of
//                   --docs, of the :where() variant and of a second load of
//                   --base, each against --base (the last shows run-to-run
//                   noise in Chromium, so it can be told from a change)
//   --mode labels   a click on each label in the sheet focuses its box, Tab
//                   goes Recipe, Brew date, Batch size; computed flex values
//
// The run recorded in large-text-t45-tester.test.js (12 Dec 2026): --docs
// the T45 checkout (3cc6e8d), --base a "git archive 588c93c docs" copy:
//   mkdir -p /tmp/t45-base && git archive 588c93c docs | tar -x -C /tmp/t45-base
//   B=/tmp/t45-base/docs
//   node tests/large-text-t45-tester.cjs --mode band --docs docs       (and --docs $B: before)
//   node tests/large-text-t45-tester.cjs --mode zoom --docs docs       (and --docs $B: before)
//   node tests/large-text-t45-tester.cjs --mode normal --base $B --jobs 6
//   node tests/large-text-t45-tester.cjs --mode normal --base $B --from 280 --to 290
//   node tests/large-text-t45-tester.cjs --mode large  --base $B
//   node tests/large-text-t45-tester.cjs --mode print  --base $B
//   node tests/large-text-t45-tester.cjs --mode where  --base $B
//   node tests/large-text-t45-tester.cjs --mode grid   --base $B --jobs 2
//   node tests/large-text-t45-tester.cjs --mode labels
// On 2 CPUs: normal about 21 min, large 24 min, grid 102 min, the rest a
// few minutes each.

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
const MODE = opt('mode', 'band');
const DOCS = path.resolve(opt('docs', path.join(__dirname, '..', 'docs')));
const BASE = opt('base', null) && path.resolve(opt('base', ''));
const JSON_OUT = opt('json', null);
const JOBS = Number(opt('jobs', '4'));
const range = (a, b, step) => Array.from({ length: Math.floor((b - a) / step + 1e-9) + 1 }, (_, i) => Math.round((a + i * step) * 10000) / 10000);
const LANGS = ['en', 'th'];
const SETUPS = ['biab', 'all-in-one', 'three-vessel', 'extract'];
const FILLS = ['blank', 'filled'];
const STATES = SETUPS.flatMap((s) => FILLS.map((f) => [s, f]));
const PAGES = ['index', 'calculator', 'abv', 'keg', 'refractometer', 'units', 'tools', 'brew-day']
  .flatMap((p) => [`${p}.html`, `th/${p}.html`]);

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };
/** Serve root; cssEdit(text) may change css/site.css on the way out. */
function serve(root, cssEdit) {
  const server = http.createServer((req, res) => {
    let file = path.normalize(path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!file.startsWith(root)) return res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    fs.readFile(file, (err, body) => {
      if (err) return res.writeHead(404).end();
      if (cssEdit && file.endsWith(`${path.sep}css${path.sep}site.css`)) body = Buffer.from(cssEdit(body.toString('utf8')));
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(body);
    });
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ server, origin: `http://127.0.0.1:${server.address().port}` })));
}

const FONT_CSS = {
  fallback: null,
  wider: ':root { --font: "DejaVu Sans", "Noto Sans Thai", system-ui, sans-serif !important; }',
  stress: ':root { --font: "DejaVu Sans", "Noto Sans Thai", system-ui, sans-serif !important; letter-spacing: 0.1em !important; }',
};

let browser;
async function open(origin, width, extra = {}) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, bypassCSP: true, ...extra });
  await context.route('**/*', (route) => (route.request().url().startsWith(origin) ? route.continue() : route.abort()));
  const page = await context.newPage();
  return { context, page };
}

/** Load a page (a brew day page in a setup, filled in or not) with a font. */
async function load(page, origin, file, font, setup, fill) {
  await page.goto('about:blank');
  await page.goto(`${origin}/${file}${setup ? `#setup=${setup}` : ''}`, { waitUntil: 'load' });
  if (file.endsWith('brew-day.html')) await page.waitForFunction(() => !document.getElementById('print-sheet').hidden);
  if (FONT_CSS[font]) await page.addStyleTag({ content: FONT_CSS[font] });
  if (fill === 'filled') {
    await page.evaluate((th) => {
      const words = th ? 'มอลต์พิลส์เนอร์และฮอปส์ ' : 'Pilsner malt and Saaz hops ';
      for (const el of document.querySelectorAll('#sheet input[type="text"]')) {
        const n = el.maxLength > 0 ? el.maxLength : 12;
        el.value = (el.inputMode === 'decimal' ? '8888.88' : words).repeat(20).slice(0, n);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      for (const el of document.querySelectorAll('#sheet input[type="checkbox"]')) {
        el.checked = true;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const notes = document.getElementById('notes');
      notes.value = `${words.repeat(3)}\n${words}\n${words.repeat(2)}`;
      notes.dispatchEvent(new Event('input', { bubbles: true }));
      document.activeElement?.blur();
    }, file.startsWith('th/'));
  }
  await page.evaluate(() => document.fonts.ready);
}

// --------------------------------------------------------------------------
// In the page: measure the sheet at each root size (or as it is).
// Lengths are in CSS px: divided by the root's zoom when there is one
// (getBoundingClientRect is in zoomed px then).
// --------------------------------------------------------------------------
function sheetInPage({ sizes, zoom }) {
  const de = document.documentElement;
  const sheet = document.getElementById('sheet');
  const box = sheet.closest('.container');
  const probe = document.getElementById('recipe').parentElement; // its flex-wrap is wrap only in the large-text layout
  const dateLabel = document.querySelector('label[for="brew-date"]');
  const dateBox = document.getElementById('brew-date');
  const px = (v) => parseFloat(v) || 0;
  const hidden = (el) => el.closest('.visually-hidden') !== null;
  const one = () => {
    const z = zoom || 1;
    const sr = sheet.getBoundingClientRect();
    const [L, R] = [sr.left, sr.right];
    const bcs = getComputedStyle(box);
    const br = box.getBoundingClientRect();
    const cL = br.left + (px(bcs.borderLeftWidth) + px(bcs.paddingLeft)) * z;
    const cR = br.right - (px(bcs.borderRightWidth) + px(bcs.paddingRight)) * z;
    const out = { card: 0, cardAt: '', any: 0, inCard: 0, inCardAt: '' };
    for (const card of sheet.children) {
      if (!card.getClientRects().length) continue;
      const r = card.getBoundingClientRect();
      const name = card.querySelector('h2')?.id || card.id || card.className;
      const over = Math.max(r.right - R, L - r.left);
      if (over > out.card) [out.card, out.cardAt] = [over, name];
      const ccs = getComputedStyle(card);
      const iL = r.left + (px(ccs.borderLeftWidth) + px(ccs.paddingLeft)) * z;
      const iR = r.right - (px(ccs.borderRightWidth) + px(ccs.paddingRight)) * z;
      const check = (e, what) => {
        if (e.width === 0 && e.height === 0) return;
        out.any = Math.max(out.any, e.right - R, L - e.left);
        const inside = Math.max(e.right - iR, iL - e.left);
        if (inside > out.inCard) [out.inCard, out.inCardAt] = [inside, `${name} ${what}`];
      };
      const walker = document.createTreeWalker(card, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (n.nodeType === 1) {
          if (hidden(n) || !n.getClientRects().length) continue;
          check(n.getBoundingClientRect(), `${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ''}`);
        } else if (n.data.trim() && !hidden(n.parentElement) && n.parentElement.getClientRects().length) {
          const rg = document.createRange();
          rg.selectNodeContents(n);
          for (const lr of rg.getClientRects()) check(lr, `text "${n.data.trim().slice(0, 16)}"`);
        }
      }
    }
    // Every label in the sheet that shows: on a line of its own (above its
    // box), or beside it.
    let ownLine = 0;
    let beside = 0;
    for (const lab of sheet.querySelectorAll('.log-field > label')) {
      if (!lab.getClientRects().length) continue;
      const input = document.getElementById(lab.htmlFor);
      if (lab.getBoundingClientRect().bottom <= input.getBoundingClientRect().top + 0.5) ownLine += 1;
      else beside += 1;
    }
    const lr = dateLabel.getBoundingClientRect();
    const dr = dateBox.getBoundingClientRect();
    return {
      card: +(out.card / z).toFixed(3), cardAt: out.cardAt, any: +(out.any / z).toFixed(3),
      inCard: +(out.inCard / z).toFixed(3), inCardAt: out.inCardAt,
      sideways: de.scrollWidth > de.clientWidth,
      on: getComputedStyle(probe).flexWrap === 'wrap',
      wrapped: dr.top >= lr.bottom - 0.5,
      ownLine, beside,
      sheetCss: +(sr.width / z).toFixed(3),
      edge: +(Math.max(Math.abs(R - cR), Math.abs(L - cL)) / z).toFixed(3),
    };
  };
  if (!sizes) return [one()];
  const res = sizes.map((s) => {
    de.style.fontSize = `${s}%`;
    return { size: s, ...one() };
  });
  de.style.fontSize = '';
  return res;
}

/** Every element's box and every line of text under root: one entry each,
 * [x, y, width, height] for an element, the lines' boxes one after another
 * for a text node. where: 's' inside #sheet, 'o' outside. */
function snapInPage(sel) {
  const root = document.querySelector(sel);
  const sheet = document.getElementById('sheet');
  const out = [];
  const names = [];
  const where = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = root; n; n = walker.nextNode()) {
    if (n.nodeType === 1) {
      const r = n.getBoundingClientRect();
      out.push([r.x, r.y, r.width, r.height]);
      names.push(`${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ''}${typeof n.className === 'string' && n.className ? `.${n.className.trim().split(/\s+/).join('.')}` : ''}`);
    } else if (n.data.trim()) {
      const rg = document.createRange();
      rg.selectNodeContents(n);
      out.push([...rg.getClientRects()].flatMap((r) => [r.x, r.y, r.width, r.height]));
      names.push(`text "${n.data.trim().slice(0, 20)}"`);
    } else continue;
    where.push(sheet && sheet.contains(n) ? 's' : 'o');
  }
  return { out, names, where, sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth };
}

/** Compare two snapshots entry by entry. at: entries that differ; across:
 * those that moved or changed across the page (x or width, or a text's
 * number of lines); the rest moved or grew only down the page. */
function diff(a, b, tol = 0.001) {
  if (a.names.length !== b.names.length || a.names.some((n, i) => n !== b.names[i])) return { lengths: [a.names.length, b.names.length], max: Infinity, at: [], across: [] };
  let max = 0;
  const at = [];
  const across = [];
  for (let i = 0; i < a.out.length; i += 1) {
    const [x, y] = [a.out[i], b.out[i]];
    if (x.length !== y.length) { at.push(i); across.push(i); max = Infinity; continue; }
    let d = 0;
    let dx = 0;
    for (let j = 0; j < x.length; j += 1) {
      const e = Math.abs(x[j] - y[j]);
      d = Math.max(d, e);
      if (j % 4 === 0 || j % 4 === 2) dx = Math.max(dx, e);
    }
    if (d > tol) { at.push(i); max = Math.max(max, d); }
    if (dx > tol) across.push(i);
  }
  return { max, at, across };
}

const KEYS = (langs, fonts) => langs.flatMap((l) => fonts.map((f) => [l, f]));
async function pool(items, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(JOBS, items.length) }, async () => {
    while (next < items.length) {
      const i = next;
      next += 1;
      results[i] = await fn(items[i]);
    }
  }));
  return results;
}
const sum = (o, k, v) => { o[k] = (o[k] ?? 0) + v; };
const most = (o, k, v) => { o[k] = Math.max(o[k] ?? 0, v); };

// ==========================================================================
async function band() {
  const { server, origin } = await serve(DOCS);
  const sizes = range(100, 101, 0.05);
  const widths = range(280, 320, 1);
  const res = { points: {}, on: {}, past: {}, pastMax: {}, pastAt: {}, wrapped: {}, wrappedAt: {}, inCard: 0, inCardAt: '', any: 0, sideways: 0, edge: 0, wrappedOn: 0 };
  await pool(KEYS(LANGS, ['fallback', 'wider', 'stress']), async ([lang, font]) => {
    const k = `${lang} ${font}`;
    const { context, page } = await open(origin, 320);
    const pastAt = new Set();
    const wrappedAt = new Set();
    for (const [setup, fill] of STATES) {
      await load(page, origin, `${lang === 'th' ? 'th/' : ''}brew-day.html`, font, setup, fill);
      for (const V of widths) {
        await page.setViewportSize({ width: V, height: 800 });
        for (const m of await page.evaluate(sheetInPage, { sizes })) {
          const at = `${V}/${m.size}`;
          sum(res.points, k, 1);
          if (m.on) sum(res.on, k, 1);
          if (m.card > 0.01) { sum(res.past, k, 1); most(res.pastMax, k, m.card); pastAt.add(at); }
          if (m.wrapped && !m.on) { sum(res.wrapped, k, 1); wrappedAt.add(at); }
          if (m.wrapped && m.on) res.wrappedOn += 1;
          if (m.inCard > res.inCard) [res.inCard, res.inCardAt] = [m.inCard, `${k} ${at} ${setup} ${fill} ${m.inCardAt}`];
          res.any = Math.max(res.any, m.any);
          res.edge = Math.max(res.edge, m.edge);
          if (m.sideways) res.sideways += 1;
        }
      }
    }
    res.pastAt[k] = [...pastAt];
    res.wrappedAt[k] = [...wrappedAt];
    await context.close();
  });
  server.close();
  return res;
}

// ==========================================================================
async function zoom() {
  const { server, origin } = await serve(DOCS);
  const targets = range(280, 290, 0.1);
  const res = { css: { points: {}, on: {}, past: {}, pastMax: {}, wrapped: {}, wrappedCss: {}, inCard: 0, sideways: 0 },
    dpr: { points: {}, on: {}, past: {}, pastMax: {}, wrapped: {}, wrappedCss: {}, inCard: 0, sideways: 0 } };
  const note = (r, k, m, css) => {
    sum(r.points, k, 1);
    if (m.on) sum(r.on, k, 1);
    if (m.card > 0.01) { sum(r.past, k, 1); most(r.pastMax, k, m.card); }
    if (m.wrapped && !m.on) {
      sum(r.wrapped, k, 1);
      const [lo, hi] = r.wrappedCss[k] ?? [Infinity, -Infinity];
      r.wrappedCss[k] = [Math.min(lo, css), Math.max(hi, css)];
    }
    r.inCard = Math.max(r.inCard, m.inCard);
    if (m.sideways) r.sideways += 1;
  };
  await pool(KEYS(LANGS, ['fallback', 'wider', 'stress']), async ([lang, font]) => {
    const k = `${lang} ${font}`;
    const file = `${lang === 'th' ? 'th/' : ''}brew-day.html`;
    // CSS zoom on the root.
    for (const device of [360, 390, 412, 430]) {
      const { context, page } = await open(origin, device);
      for (const [setup, fill] of STATES) {
        await load(page, origin, file, font, setup, fill);
        for (const t of targets) {
          const z = device / t;
          const [m] = await page.evaluate(({ z }) => {
            document.documentElement.style.zoom = String(z);
            return null;
          }, { z }).then(() => page.evaluate(sheetInPage, { zoom: z }));
          note(res.css, k, m, t);
        }
        await page.evaluate(() => { document.documentElement.style.zoom = ''; });
      }
      await context.close();
    }
    // Integer CSS widths at higher device pixel ratios.
    for (const dpr of [1.5, 2, 2.625, 3, 4.5]) {
      const { context, page } = await open(origin, 290, { deviceScaleFactor: dpr });
      for (const [setup, fill] of STATES) {
        await load(page, origin, file, font, setup, fill);
        for (const V of range(280, 290, 1)) {
          await page.setViewportSize({ width: V, height: 800 });
          const [m] = await page.evaluate(sheetInPage, {});
          note(res.dpr, k, m, V);
        }
      }
      await context.close();
    }
  });
  server.close();
  return res;
}

// ==========================================================================
async function normal() {
  const a = await serve(BASE);
  const b = await serve(DOCS);
  const widths = range(Number(opt('from', '280')), Number(opt('to', '1280')), Number(opt('step', '1')));
  const res = { compared: 0, entries: 0, differ: 0, differAt: {}, sideways: { base: 0, docs: 0 }, detail: {} };
  const jobs = [];
  for (const font of ['fallback', 'wider']) {
    for (const file of PAGES) {
      if (file.endsWith('brew-day.html')) for (const [setup, fill] of STATES) jobs.push({ font, file, setup, fill });
      else jobs.push({ font, file });
    }
  }
  await pool(jobs, async ({ font, file, setup, fill }) => {
    const pa = await open(a.origin, widths[0]);
    const pb = await open(b.origin, widths[0]);
    await load(pa.page, a.origin, file, font, setup, fill);
    await load(pb.page, b.origin, file, font, setup, fill);
    for (const V of widths) {
      await pa.page.setViewportSize({ width: V, height: 800 });
      await pb.page.setViewportSize({ width: V, height: 800 });
      const sa = await pa.page.evaluate(snapInPage, 'body');
      const sb = await pb.page.evaluate(snapInPage, 'body');
      res.compared += 1;
      res.entries += sa.names.length;
      if (sa.sideways) res.sideways.base += 1;
      if (sb.sideways) res.sideways.docs += 1;
      const d = diff(sa, sb);
      if (d.at.length || d.lengths) {
        res.differ += 1;
        const key = `${file} ${font}`;
        (res.differAt[key] ??= new Set()).add(V);
        if (V <= 288) {
          // What changed at 280 to 288 px, by state: inside #sheet or
          // outside it, across the page or only down it.
          const det = (res.detail[`${key} ${V}`] ??= { states: 0, sheetAcross: new Set(), sheetDown: new Set(), outsideAcross: new Set(), outsideDown: new Set(), lengths: 0 });
          det.states += 1;
          if (d.lengths) det.lengths += 1;
          const across = new Set(d.across);
          for (const i of d.at) {
            const k = `${sa.where[i] === 's' ? 'sheet' : 'outside'}${across.has(i) ? 'Across' : 'Down'}`;
            det[k].add(sa.names[i]);
          }
          // The cards: how far each ran past the sheet's right edge before,
          // and after.
          const cards = await Promise.all([pa, pb].map((p) => p.page.evaluate(() => {
            const s = document.getElementById('sheet').getBoundingClientRect();
            return [...document.getElementById('sheet').children].filter((c) => c.getClientRects().length).map((c) => +(c.getBoundingClientRect().right - s.right).toFixed(3));
          })));
          det.cardsPast = {
            before: Math.max(det.cardsPast?.before ?? -Infinity, ...cards[0]),
            after: Math.max(det.cardsPast?.after ?? -Infinity, ...cards[1]),
          };
        }
      }
    }
    await pa.context.close();
    await pb.context.close();
  });
  for (const k of Object.keys(res.differAt)) res.differAt[k] = [...res.differAt[k]].sort((x, y) => x - y);
  for (const [k, v] of Object.entries(res.detail)) {
    res.detail[k] = { ...v, sheetAcross: v.sheetAcross.size, sheetDown: v.sheetDown.size, outsideAcross: [...v.outsideAcross], outsideDown: [...v.outsideDown] };
  }
  a.server.close();
  b.server.close();
  return res;
}

// ==========================================================================
async function large() {
  const a = await serve(BASE);
  const b = await serve(DOCS);
  const widths = range(280, 480, 1);
  const res = { points: 0, on: 0, ownLineOn: 0, besideOn: 0, past: 0, pastMax: 0, inCard: 0, inCardAt: '', sideways: 0, sheetDiffer: 0, sheetDifferAt: [] };
  const jobs = [];
  for (const lang of LANGS) for (const font of ['fallback', 'wider', 'stress']) for (const how of ['root 150', 'root 200', 'browser 24', 'browser 32']) jobs.push({ lang, font, how });
  await pool(jobs, async ({ lang, font, how }) => {
    const file = `${lang === 'th' ? 'th/' : ''}brew-day.html`;
    const [kind, n] = how.split(' ');
    const pa = await open(a.origin, 320);
    const pb = await open(b.origin, 320);
    for (const p of [pa, pb]) {
      if (kind === 'browser') {
        const cdp = await p.context.newCDPSession(p.page);
        await cdp.send('Page.setFontSizes', { fontSizes: { standard: Number(n), fixed: 13 } });
      }
    }
    for (const [setup, fill] of STATES) {
      await load(pa.page, a.origin, file, font, setup, fill);
      await load(pb.page, b.origin, file, font, setup, fill);
      if (kind === 'root') for (const p of [pa, pb]) await p.page.evaluate((s) => { document.documentElement.style.fontSize = `${s}%`; }, Number(n));
      for (const V of widths) {
        await pa.page.setViewportSize({ width: V, height: 800 });
        await pb.page.setViewportSize({ width: V, height: 800 });
        const [m] = await pb.page.evaluate(sheetInPage, {});
        res.points += 1;
        if (m.on) {
          res.on += 1;
          if (m.beside === 0) res.ownLineOn += 1;
          else res.besideOn += 1;
        }
        if (m.card > 0.01) { res.past += 1; res.pastMax = Math.max(res.pastMax, m.card); }
        if (m.inCard > res.inCard) [res.inCard, res.inCardAt] = [m.inCard, `${lang} ${font} ${how} ${V} ${m.inCardAt}`];
        if (m.sideways) res.sideways += 1;
        const d = diff(await pa.page.evaluate(snapInPage, '#sheet'), await pb.page.evaluate(snapInPage, '#sheet'));
        if (d.at.length || d.lengths) {
          res.sheetDiffer += 1;
          if (res.sheetDifferAt.length < 40) res.sheetDifferAt.push(`${lang} ${font} ${how} ${V} ${setup} ${fill}`);
        }
      }
    }
    await pa.context.close();
    await pb.context.close();
  });
  a.server.close();
  b.server.close();
  return res;
}

// ==========================================================================
const stripPdf = (buf) => buf.toString('latin1')
  .replace(/\/(CreationDate|ModDate) \([^)]*\)/g, '')
  .replace(/\/ID \[<[0-9A-Fa-f]+> <[0-9A-Fa-f]+>\]/g, '');
const pageCount = (buf) => (buf.toString('latin1').match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;

function stylesInPage() {
  const out = [];
  for (const el of document.querySelectorAll('body, body *')) {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const s = [];
    for (let i = 0; i < cs.length; i += 1) s.push(`${cs[i]}:${cs.getPropertyValue(cs[i])}`);
    // Sorted: Chromium lists the custom properties in a different order
    // from one load to the next.
    out.push(`${el.tagName}#${el.id}|${r.x},${r.y},${r.width},${r.height}|${s.sort().join(';')}`);
  }
  return out;
}

async function print() {
  const a = await serve(BASE);
  const b = await serve(DOCS);
  const res = { pdfs: 0, pagesDiffer: 0, bytesDiffer: 0, bytesDifferAt: [], selfBytesDiffer: 0, pages: {}, mediaPoints: 0, styleDiffer: 0, boxDiffer: 0, differAt: [] };
  const jobs = [];
  for (const lang of LANGS) for (const [setup, fill] of STATES) jobs.push({ lang, setup, fill });
  await pool(jobs, async ({ lang, setup, fill }) => {
    const file = `${lang === 'th' ? 'th/' : ''}brew-day.html`;
    const pa = await open(a.origin, 800);
    const pb = await open(b.origin, 800);
    await load(pa.page, a.origin, file, 'fallback', setup, fill);
    await load(pb.page, b.origin, file, 'fallback', setup, fill);
    for (const format of ['A4', 'Letter']) {
      for (const size of [100, 150, 200]) {
        for (const p of [pa, pb]) await p.page.evaluate((s) => { document.documentElement.style.fontSize = `${s}%`; }, size);
        const ba = await pa.page.pdf({ format, printBackground: false });
        const bb = await pb.page.pdf({ format, printBackground: false });
        res.pdfs += 1;
        const [na, nb] = [pageCount(ba), pageCount(bb)];
        res.pages[`${na}`] = (res.pages[`${na}`] ?? 0) + 1;
        if (na !== nb) res.pagesDiffer += 1;
        // Each copy is on its own port, so the links' addresses differ: the
        // origin is taken out first.
        if (stripPdf(ba).split(a.origin).join('ORIGIN') !== stripPdf(bb).split(b.origin).join('ORIGIN')) {
          res.bytesDiffer += 1;
          // The same copy printed twice: is the PDF stable at all?
          const ba2 = await pa.page.pdf({ format, printBackground: false });
          if (stripPdf(ba) !== stripPdf(ba2)) res.selfBytesDiffer += 1;
          if (res.bytesDifferAt.length < 20) res.bytesDifferAt.push(`${lang} ${setup} ${fill} ${format} ${size}`);
        }
      }
    }
    // Print media on screen: every element's box and computed style, at the
    // A4 and Letter text widths (210 mm and 8.5 in less 2 x 15 mm).
    for (const p of [pa, pb]) await p.page.emulateMedia({ media: 'print' });
    for (const W of [680, 703]) {
      for (const size of [100, 150, 200]) {
        for (const p of [pa, pb]) {
          await p.page.setViewportSize({ width: W, height: 1000 });
          await p.page.evaluate((s) => { document.documentElement.style.fontSize = `${s}%`; }, size);
        }
        const sa = await pa.page.evaluate(stylesInPage);
        const sb = await pb.page.evaluate(stylesInPage);
        res.mediaPoints += 1;
        let styles = 0;
        let boxes = 0;
        const props = new Set();
        for (let i = 0; i < Math.max(sa.length, sb.length); i += 1) {
          const [x, y] = [sa[i]?.split('|'), sb[i]?.split('|')];
          if (!x || !y || x[0] !== y[0]) { styles += 1; continue; }
          if (x[1] !== y[1]) boxes += 1;
          if (x[2] !== y[2]) {
            styles += 1;
            const [p, q] = [x[2].split(';'), y[2].split(';')];
            for (let j = 0; j < Math.max(p.length, q.length); j += 1) if (p[j] !== q[j]) props.add(`${x[0]} ${p[j]} | ${q[j]}`.slice(0, 160));
          }
        }
        if (styles) res.styleDiffer += 1;
        if (boxes) res.boxDiffer += 1;
        if ((styles || boxes) && res.differAt.length < 20) res.differAt.push(`${lang} ${setup} ${fill} ${W} ${size}: ${styles} styles, ${boxes} boxes; ${[...props].slice(0, 3).join(' ; ')}`);
      }
    }
    await pa.context.close();
    await pb.context.close();
  });
  a.server.close();
  b.server.close();
  return res;
}

// ==========================================================================
const UNREADABLE_BOTH = (css) => css.split(':where(').join(':wehre(');
const UNREADABLE_LABEL = (css) => css.replace(':where(.log-row > .log-field:not(.log-field--grow)) > label', ':wehre(.log-row > .log-field:not(.log-field--grow)) > label');

async function where() {
  const a = await serve(BASE);
  const both = await serve(DOCS, UNREADABLE_BOTH);
  const labelOnly = await serve(DOCS, UNREADABLE_LABEL);
  const plain = await serve(DOCS);
  const res = { cssom: {}, both: { compared: 0, differ: 0, differAt: [] }, labelOnly: { wrappedAt: {} } };
  // CSSOM: what the browser kept of the @media screen block.
  for (const [name, s] of [['docs', plain], ['both unreadable', both], ['label rule unreadable', labelOnly]]) {
    const { context, page } = await open(s.origin, 320);
    await load(page, s.origin, 'brew-day.html', 'fallback');
    res.cssom[name] = await page.evaluate(() => {
      const sheet = [...document.styleSheets].find((x) => x.href?.endsWith('css/site.css'));
      const blocks = [...sheet.cssRules].filter((r) => r instanceof CSSMediaRule && r.conditionText === 'screen');
      const date = getComputedStyle(document.querySelector('label[for="brew-date"]'));
      return {
        screenBlocks: blocks.length,
        rules: blocks.flatMap((m) => [...m.cssRules].map((r) => r.cssText)),
        anyWhere: [...sheet.cssRules].some((r) => r.cssText.includes(':where(') || r.cssText.includes(':wehre(')),
        dateLabel: { flexGrow: date.flexGrow, flexBasis: date.flexBasis },
        dateField: getComputedStyle(document.querySelector('label[for="brew-date"]').parentElement).flexWrap,
      };
    });
    await context.close();
  }
  // Both unreadable against 588c93c: 100 % text, 280 to 480 px, and the
  // large-text sizes at 320, 360 and 414 px.
  const jobs = [];
  for (const lang of LANGS) for (const font of ['fallback', 'wider']) for (const [setup, fill] of STATES) jobs.push({ lang, font, setup, fill });
  await pool(jobs, async ({ lang, font, setup, fill }) => {
    const file = `${lang === 'th' ? 'th/' : ''}brew-day.html`;
    const pa = await open(a.origin, 320);
    const pb = await open(both.origin, 320);
    await load(pa.page, a.origin, file, font, setup, fill);
    await load(pb.page, both.origin, file, font, setup, fill);
    const points = [...range(280, 480, 1).map((V) => [V, 100]), ...[320, 360, 414].flatMap((V) => range(100, 200, 5).map((s) => [V, s]))];
    for (const [V, s] of points) {
      for (const p of [pa, pb]) {
        await p.page.setViewportSize({ width: V, height: 800 });
        await p.page.evaluate((x) => { document.documentElement.style.fontSize = `${x}%`; }, s);
      }
      const d = diff(await pa.page.evaluate(snapInPage, 'body'), await pb.page.evaluate(snapInPage, 'body'));
      res.both.compared += 1;
      if (d.at.length || d.lengths) {
        res.both.differ += 1;
        if (res.both.differAt.length < 20) res.both.differAt.push(`${lang} ${font} ${setup} ${fill} ${V}/${s}`);
      }
    }
    await pa.context.close();
    await pb.context.close();
  });
  // Only the label rule unreadable: where the brew date box goes under its
  // label at 100 % (large-text layout off).
  for (const lang of LANGS) {
    for (const font of ['fallback', 'wider']) {
      const { context, page } = await open(labelOnly.origin, 320);
      await load(page, labelOnly.origin, `${lang === 'th' ? 'th/' : ''}brew-day.html`, font, 'biab', 'blank');
      const at = [];
      for (const V of range(280, 640, 1)) {
        await page.setViewportSize({ width: V, height: 800 });
        const [m] = await page.evaluate(sheetInPage, {});
        if (m.wrapped && !m.on) at.push(V);
      }
      res.labelOnly.wrappedAt[`${lang} ${font}`] = at.length ? [at[0], at.at(-1), at.length] : [];
      await context.close();
    }
  }
  for (const s of [a, both, labelOnly, plain]) s.server.close();
  return res;
}

// ==========================================================================
// Every text size from 100 to 200 % (1 %), 280 to 480 px (2 px), #sheet:
// --docs, the :where() variant and a second load of --base, each against
// --base, so run-to-run noise shows as such.
function sheetSizesInPage(sizes) {
  const de = document.documentElement;
  const out = sizes.map((s) => {
    de.style.fontSize = `${s}%`;
    const sheet = document.getElementById('sheet');
    const vals = [];
    const names = [];
    const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = sheet; n; n = walker.nextNode()) {
      if (n.nodeType === 1) {
        const r = n.getBoundingClientRect();
        vals.push([r.x, r.y, r.width, r.height]);
        names.push(`${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ''}`);
      } else if (n.data.trim()) {
        const rg = document.createRange();
        rg.selectNodeContents(n);
        vals.push([...rg.getClientRects()].flatMap((r) => [r.x, r.y, r.width, r.height]));
        names.push(`text "${n.data.trim().slice(0, 20)}"`);
      }
    }
    return { out: vals, names };
  });
  de.style.fontSize = '';
  return out;
}

async function grid() {
  const base = await serve(BASE);
  const base2 = await serve(BASE);
  const docs = await serve(DOCS);
  const variant = await serve(DOCS, UNREADABLE_BOTH);
  const sizes = range(100, 200, 1);
  const widths = range(280, 480, 2);
  const res = { points: 0, differ: { docs: 0, where: 0, base2: 0 }, at: { docs: [], where: [], base2: [] }, what: { docs: {}, where: {}, base2: {} } };
  const jobs = [];
  for (const lang of LANGS) for (const font of ['fallback', 'wider']) for (const [setup, fill] of [['three-vessel', 'filled'], ['biab', 'blank']]) jobs.push({ lang, font, setup, fill });
  await pool(jobs, async ({ lang, font, setup, fill }) => {
    const file = `${lang === 'th' ? 'th/' : ''}brew-day.html`;
    const ps = {};
    for (const [name, s] of [['base', base], ['base2', base2], ['docs', docs], ['where', variant]]) {
      ps[name] = await open(s.origin, 320);
      await load(ps[name].page, s.origin, file, font, setup, fill);
    }
    for (const V of widths) {
      const snaps = {};
      for (const name of Object.keys(ps)) {
        await ps[name].page.setViewportSize({ width: V, height: 800 });
        snaps[name] = await ps[name].page.evaluate(sheetSizesInPage, sizes);
      }
      sizes.forEach((s, i) => {
        res.points += 1;
        for (const name of ['docs', 'where', 'base2']) {
          const d = diff(snaps.base[i], snaps[name][i]);
          if (d.at.length || d.lengths) {
            res.differ[name] += 1;
            if (res.at[name].length < 30) res.at[name].push(`${lang} ${font} ${setup} ${fill} ${V}/${s}`);
            for (const j of d.at) {
              const key = `${lang} ${snaps.base[i].names[j]} at ${s} %`;
              const e = (res.what[name][key] ??= { n: 0, max: 0 });
              e.n += 1;
              const [x, y] = [snaps.base[i].out[j], snaps[name][i].out[j]];
              e.max = x.length === y.length ? Math.max(e.max, ...x.map((v, k) => +Math.abs(v - y[k]).toFixed(3))) : 'lines';
            }
          }
        }
      });
    }
    for (const p of Object.values(ps)) await p.context.close();
  });
  for (const s of [base, base2, docs, variant]) s.server.close();
  return res;
}

// ==========================================================================
async function labels() {
  const { server, origin } = await serve(DOCS);
  const res = { clicks: 0, focused: 0, missed: [], tab: {}, flex: {} };
  for (const lang of LANGS) {
    for (const font of ['fallback', 'wider']) {
      for (const [V, size] of [[280, 100], [284, 100], [288, 100], [300, 100], [360, 100], [1280, 100], [320, 200], [414, 150]]) {
        const { context, page } = await open(origin, V);
        await load(page, origin, `${lang === 'th' ? 'th/' : ''}brew-day.html`, font, 'biab', 'blank');
        await page.evaluate((s) => { document.documentElement.style.fontSize = `${s}%`; }, size);
        const key = `${lang} ${font} ${V}/${size}`;
        for (const id of ['recipe', 'brew-date', 'batch-size', 'boil-length']) {
          await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
          await page.locator(`label[for="${id}"]`).click();
          res.clicks += 1;
          const got = await page.evaluate(() => document.activeElement?.id);
          if (got === id) res.focused += 1;
          else res.missed.push(`${key} ${id} -> ${got}`);
        }
        await page.locator('#recipe').focus();
        const order = ['recipe'];
        for (let i = 0; i < 2; i += 1) {
          await page.keyboard.press('Tab');
          order.push(await page.evaluate(() => document.activeElement?.id));
        }
        res.tab[key] = order.join(' > ');
        res.flex[key] = await page.evaluate(() => {
          const l = getComputedStyle(document.querySelector('label[for="brew-date"]'));
          const f = getComputedStyle(document.querySelector('label[for="brew-date"]').parentElement);
          const r = getComputedStyle(document.querySelector('label[for="recipe"]'));
          const rf = getComputedStyle(document.querySelector('label[for="recipe"]').parentElement);
          return `date label ${l.flexGrow} ${l.flexShrink} ${l.flexBasis}, field ${f.flexWrap}; recipe label ${r.flexGrow} ${r.flexBasis}, field ${rf.flexWrap}`;
        });
        await context.close();
      }
    }
  }
  server.close();
  return res;
}

(async () => {
  browser = await chromium.launch();
  const t0 = Date.now();
  const run = { band, zoom, normal, large, print, where, grid, labels }[MODE];
  if (!run) throw new Error(`no mode ${MODE}`);
  if (['normal', 'large', 'print', 'where', 'grid'].includes(MODE) && !BASE) throw new Error('--base DIR needed');
  const res = await run();
  const out = { mode: MODE, browser: `Chromium ${browser.version()}`, docs: DOCS, base: BASE, seconds: Math.round((Date.now() - t0) / 1000), ...res };
  await browser.close();
  const text = JSON.stringify(out, (k, v) => (v instanceof Set ? [...v] : v), 1);
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, text);
  console.log(text.length > 6000 ? `${text.slice(0, 6000)}\n...` : text);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
