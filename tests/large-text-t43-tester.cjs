#!/usr/bin/env node
// T43 tester: the brew day sheet's cards stay inside the page's content edge
// at every text size, and nothing moves at 100 %. An independent check in
// Chromium (Playwright). Not part of npm test (no browser there); run it by
// hand where Playwright is installed. It serves docs/ on a local port and
// stops every other request, so the fonts are the fallbacks (Inter for
// Latin, Loma for Thai). "wider" swaps --font for DejaVu Sans first (wider
// than Manrope; it has no Thai letters, so Thai stays on Loma).
//
//   node tests/large-text-t43-tester.cjs --mode MODE [--docs DIR] [--json F]
//
//   --mode grid     the ticket's grid: 320, 360, 414 px, 100 to 200 % text
//                   (the root font size, 1 % steps), every setup, boxes
//                   blank and filled, English and Thai, both fonts
//   --mode edge     finer, where the sheet is 14.9em to 16.1em wide: 300 to
//                   480 px (2 px steps), text in 0.1 % steps; three-vessel,
//                   filled
//   --mode ramp     near 100 %, where the calc() is near zero: 280 to 330 px
//                   (1 px steps), text 99.5 to 101.5 % in 0.05 % steps
//   --mode browser  the browser's own text size (CDP Page.setFontSizes, 16
//                   to 32 px) at 320, 360, 414 px, every setup and fill,
//                   and 280 to 480 px (1 px steps), three-vessel, filled
//   --mode zoom     page zoom at 100 % text (CSS zoom on the root, as
//                   Chromium's page zoom): 100.5, 101, 110, 125, 150, 175 and
//                   200 %, at widths that make the sheet 235 to 262 CSS px;
//                   --docs against --base: the query and every card's box
//   --mode normal   100 % text, all 16 pages, --docs against --base, every
//                   element's box: 280 to 480 px (1 px steps) and 488 to
//                   1280 px (8 px steps); the brew day pages in every setup,
//                   blank and filled, both fonts; the others as they load
//   --mode query    how Chromium reads the queries: every @container rule in
//                   site.css in the CSSOM, the rules against a model at the
//                   switch (on where any of them is on), and variants with a
//                   part an older browser might not understand: site.css's
//                   rules with the calc() rule made unreadable, and 693ab6a's
//                   one query with the same parts unreadable
//
//   filters: --langs en  --fonts wider  --widths 320  --setups biab
//            --fills blank  --base DIR (zoom, normal: the copy to compare)
//
// For grid, edge, ramp and browser, each point measures: how far any card
// (a child of .sheet) runs past the page's content edge (the sheet's own
// box, which fills the .container's content box; edgeMax is how far the two
// ever differ, layout rounding), how far anything inside a card (element or
// line of text) runs past the content edge and past the card's own text
// area, whether the page scrolls sideways, and whether the query is on
// (computed style: .log-row > .log-field wraps only inside the query).
//
// The run recorded in large-text-t43-tester.test.js (4 Dec 2026): copies of
// docs/ made with git archive 56d1509 docs and git archive 693ab6a docs;
// grid, edge, ramp and browser once on each (--docs), zoom and normal with
// --base the 56d1509 copy and --docs the 693ab6a one, query on 693ab6a.
// Review 2 (f7007eb): a git archive f7007eb docs copy; query, grid and
// browser on it, normal with --base the 56d1509 copy; grid again on four
// copies of it with the calc() rule made unreadable (calc( to kalc(,
// clamp( to klamp(, (width < to (wydth <, and the prelude made
// "sheet (width < 15em +)"): the fallback.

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
const MODE = opt('mode', 'grid');
const DOCS = path.resolve(opt('docs', path.join(__dirname, '..', 'docs')));
const BASE = opt('base', null) && path.resolve(opt('base', ''));
const JSON_OUT = opt('json', null);
const list = (name, fallback) => opt(name, fallback).split(',');
const LANGS = list('langs', 'en,th');
const FONTS = list('fonts', 'fallback,wider');
const SETUPS = list('setups', 'biab,all-in-one,three-vessel,extract');
const FILLS = list('fills', 'blank,filled');
const WIDTHS = opt('widths', null)?.split(',').map(Number);
const range = (a, b, step) => Array.from({ length: Math.floor((b - a) / step + 1e-9) + 1 }, (_, i) => Math.round((a + i * step) * 1000) / 1000);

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

const WIDER = ':root { --font: "DejaVu Sans", "Noto Sans Thai", system-ui, sans-serif !important; }';

let browser;
async function open(origin, width, font) {
  // bypassCSP: the pages' policy blocks an added <style>; it is only set
  // when the wider font is swapped in.
  const context = await browser.newContext({ viewport: { width, height: 800 }, bypassCSP: font === 'wider' });
  await context.route('**/*', (route) => (route.request().url().startsWith(origin) ? route.continue() : route.abort()));
  const page = await context.newPage();
  page.font = font;
  return { context, page };
}

/** Load a brew day page in a setup, with the font, and fill it in or not. */
async function loadSheet(page, origin, lang, setup, fill) {
  await page.goto('about:blank');
  await page.goto(`${origin}/${lang === 'th' ? 'th/' : ''}brew-day.html#setup=${setup}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('print-sheet').hidden);
  if (page.font === 'wider') await page.addStyleTag({ content: WIDER });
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
    }, lang === 'th');
  }
  const ok = await page.evaluate(() => document.fonts.ready.then(() => true));
  return ok;
}

// In the page: set each text size in turn (or none) and measure.
// how: 'root' sets html's font-size to each value (%); 'none' measures once.
function measureInPage({ how, sizes }) {
  const de = document.documentElement;
  const sheet = document.getElementById('sheet');
  const box = sheet.closest('.container');
  const probe = sheet.querySelector('.log-row > .log-field');
  const px = (v) => parseFloat(v) || 0;
  const hidden = (el) => el.closest('.visually-hidden') !== null;
  const one = () => {
    const bcs = getComputedStyle(box);
    const br = box.getBoundingClientRect();
    // The content edge: the sheet's own box, which fills the container's
    // content box (edge below: how far the two differ, layout rounding).
    const sr0 = sheet.getBoundingClientRect();
    const [L, R] = [sr0.left, sr0.right];
    const cL = br.left + px(bcs.borderLeftWidth) + px(bcs.paddingLeft);
    const cR = br.right - px(bcs.borderRightWidth) - px(bcs.paddingRight);
    const out = { card: 0, cardAt: '', any: 0, anyAt: '', inCard: 0, inCardAt: '' };
    for (const card of sheet.children) {
      if (!card.getClientRects().length) continue;
      const r = card.getBoundingClientRect();
      const name = card.querySelector('h2')?.id || card.id || card.className;
      const over = Math.max(r.right - R, L - r.left);
      if (over > out.card) [out.card, out.cardAt] = [over, name];
      const ccs = getComputedStyle(card);
      const iL = r.left + px(ccs.borderLeftWidth) + px(ccs.paddingLeft);
      const iR = r.right - px(ccs.borderRightWidth) - px(ccs.paddingRight);
      const check = (e, what) => {
        if (e.width === 0 && e.height === 0) return;
        const past = Math.max(e.right - R, L - e.left);
        if (past > out.any) [out.any, out.anyAt] = [past, `${name} ${what}`];
        const inside = Math.max(e.right - iR, iL - e.left);
        if (inside > out.inCard) [out.inCard, out.inCardAt] = [inside, `${name} ${what}`];
      };
      const walker = document.createTreeWalker(card, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (n.nodeType === 1) {
          if (hidden(n) || !n.getClientRects().length) continue;
          check(n.getBoundingClientRect(), `${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ''}${n.className && typeof n.className === 'string' ? `.${n.className.split(' ')[0]}` : ''}`);
        } else if (n.data.trim() && !hidden(n.parentElement) && n.parentElement.getClientRects().length) {
          const range = document.createRange();
          range.selectNodeContents(n);
          for (const lr of range.getClientRects()) check(lr, `text "${n.data.trim().slice(0, 16)}"`);
        }
      }
    }
    const sr = sheet.getBoundingClientRect();
    const em = px(getComputedStyle(sheet).fontSize);
    return {
      card: +out.card.toFixed(3), cardAt: out.cardAt, any: +out.any.toFixed(3), anyAt: out.anyAt,
      inCard: +out.inCard.toFixed(3), inCardAt: out.inCardAt,
      sideways: de.scrollWidth > de.clientWidth, on: getComputedStyle(probe).flexWrap === 'wrap',
      sheetEm: +(sr.width / em).toFixed(4), em: +em.toFixed(3), vw: window.innerWidth,
      edge: +Math.max(Math.abs(sr.right - cR), Math.abs(sr.left - cL)).toFixed(3),
    };
  };
  if (how === 'none') return [one()];
  const res = sizes.map((s) => {
    de.style.fontSize = `${s}%`;
    return { size: s, ...one() };
  });
  de.style.fontSize = '';
  return res;
}

/** Fold points into a summary: counts and the worst of each measure. */
function summarise(points) {
  const s = { points: points.length, cardPast: 0, cardMax: 0, cardWorst: null, anyPast: 0, anyMax: 0, inCardMax: 0, inCardWorst: null, sideways: 0, on: 0, edgeMax: 0 };
  for (const p of points) {
    if (p.card > 0.01) s.cardPast += 1;
    if (p.card > s.cardMax) [s.cardMax, s.cardWorst] = [p.card, p];
    if (p.any > 0.01) s.anyPast += 1;
    if (p.any > s.anyMax) s.anyMax = p.any;
    if (p.inCard > s.inCardMax) [s.inCardMax, s.inCardWorst] = [p.inCard, p];
    if (p.sideways) s.sideways += 1;
    if (p.on) s.on += 1;
    s.edgeMax = Math.max(s.edgeMax, p.edge);
  }
  return s;
}

async function sheetSweep(origin, { widths, sizesFor, setups, fills, how, cdpSizes }) {
  const result = {};
  for (const lang of LANGS) {
    for (const font of FONTS) {
      const points = [];
      for (const setup of setups) {
        for (const fill of fills) {
          const { context, page } = await open(origin, widths[0], font);
          await loadSheet(page, origin, lang, setup, fill);
          const cdp = cdpSizes ? await context.newCDPSession(page) : null;
          for (const fs of cdpSizes ?? [null]) {
            if (cdp) await cdp.send('Page.setFontSizes', { fontSizes: { standard: fs, fixed: Math.round(fs * 13 / 16) } });
            for (const V of widths) {
              await page.setViewportSize({ width: V, height: 800 });
              const sizes = sizesFor(V);
              if (how === 'root' && !sizes.length) continue;
              const got = await page.evaluate(measureInPage, { how, sizes });
              for (const p of got) {
                if (p.vw !== V) throw new Error(`viewport ${p.vw}, not ${V}`);
                if (cdp && p.em !== fs) throw new Error(`text ${p.em} px, not ${fs}`);
                points.push({ lang, font, setup, fill, V, size: p.size ?? (fs / 16 * 100), ...p });
              }
            }
          }
          await context.close();
        }
      }
      result[`${lang} ${font}`] = summarise(points);
      // Every point with a card past, as width/size:px (the most per point).
      const past = new Map();
      for (const p of points.filter((q) => q.card > 0.01)) past.set(`${p.V}/${p.size}`, Math.max(past.get(`${p.V}/${p.size}`) ?? 0, p.card));
      result[`${lang} ${font}`].pastAt = [...past].map(([k, v]) => `${k}:${v}`);
      console.log(`${lang} ${font}: ${JSON.stringify({ ...result[`${lang} ${font}`], cardWorst: undefined, inCardWorst: undefined, pastAt: undefined })}`);
      if (result[`${lang} ${font}`].cardWorst) console.log(`  worst card: ${JSON.stringify(result[`${lang} ${font}`].cardWorst)}`);
      console.log(`  worst in card: ${JSON.stringify(result[`${lang} ${font}`].inCardWorst)}`);
    }
  }
  return result;
}

/** Every element's box on the page, as one string per element. */
function boxesInPage() {
  return [...document.querySelectorAll('body *')].map((el, i) => {
    const r = el.getBoundingClientRect();
    return `${i} ${el.tagName}#${el.id} ${r.x.toFixed(2)},${r.y.toFixed(2)} ${r.width.toFixed(2)}x${r.height.toFixed(2)} ${el.getClientRects().length > 0}`;
  }).join('\n');
}

async function normal() {
  if (!BASE) throw new Error('--base DIR is needed');
  const servers = { base: await serve(BASE), docs: await serve(DOCS) };
  const origin = (k) => `http://127.0.0.1:${servers[k].address().port}`;
  const pages = fs.readdirSync(DOCS, { recursive: true }).map(String).filter((f) => f.endsWith('.html')).sort();
  const widths = WIDTHS ?? [...range(280, 480, 1), ...range(488, 1280, 8)];
  const out = { pages: pages.length, widths: widths.length, states: 0, compared: 0, boxes: 0, differ: [], sideways: { base: 0, docs: 0 } };
  for (const p of pages) {
    const sheetPage = p.endsWith('brew-day.html');
    const lang = p.startsWith('th/') ? 'th' : 'en';
    if (!LANGS.includes(lang)) continue;
    const states = sheetPage ? FONTS.flatMap((font) => SETUPS.flatMap((setup) => FILLS.map((fill) => ({ font, setup, fill })))) : [{ font: 'fallback' }];
    for (const st of states) {
      const pair = {};
      for (const k of ['base', 'docs']) {
        pair[k] = await open(origin(k), widths[0], st.font);
        if (sheetPage) await loadSheet(pair[k].page, origin(k), lang, st.setup, st.fill);
        else {
          await pair[k].page.goto(`${origin(k)}/${p}`, { waitUntil: 'load' });
          await pair[k].page.evaluate(() => document.fonts.ready.then(() => true));
        }
      }
      out.states += 1;
      for (const V of widths) {
        const got = {};
        for (const k of ['base', 'docs']) {
          await pair[k].page.setViewportSize({ width: V, height: 800 });
          got[k] = await pair[k].page.evaluate(boxesInPage);
          const wide = await pair[k].page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
          if (wide) out.sideways[k] += 1;
        }
        // The language link carries the server's address: the same length
        // on both (same port length is not guaranteed), so boxes compare.
        out.compared += 1;
        out.boxes += got.docs.split('\n').length;
        if (got.base !== got.docs) {
          const a = got.base.split('\n');
          const b = got.docs.split('\n');
          const i = a.findIndex((x, j) => x !== b[j]);
          out.differ.push(`${p} ${JSON.stringify(st)} ${V} px: ${a[i]} -> ${b[i]}`);
        }
      }
      for (const k of ['base', 'docs']) await pair[k].context.close();
      console.log(`${p} ${JSON.stringify(st)}: ${out.compared} compared, ${out.differ.length} differ`);
    }
  }
  return out;
}

async function zoom() {
  if (!BASE) throw new Error('--base DIR is needed');
  const servers = { base: await serve(BASE), docs: await serve(DOCS) };
  const origin = (k) => `http://127.0.0.1:${servers[k].address().port}`;
  const zooms = [1.005, 1.01, 1.1, 1.25, 1.5, 1.75, 2];
  const out = { points: 0, differ: [], onDiffer: 0, onNotModel: [], cardPast: { base: 0, docs: 0 }, cardMax: { base: 0, docs: 0 }, sideways: { base: 0, docs: 0 } };
  for (const lang of LANGS) {
    for (const font of FONTS) {
      for (const setup of ['three-vessel']) {
        const pair = {};
        for (const k of ['base', 'docs']) {
          pair[k] = await open(origin(k), 320, font);
          await loadSheet(pair[k].page, origin(k), lang, setup, 'filled');
        }
        for (const z of zooms) {
          const widths = range(Math.floor(275 * z), Math.ceil(302 * z), 1);
          for (const V of widths) {
            const got = {};
            for (const k of ['base', 'docs']) {
              await pair[k].page.setViewportSize({ width: V, height: 800 });
              got[k] = await pair[k].page.evaluate((zz) => {
                document.documentElement.style.zoom = String(zz);
                const sheet = document.getElementById('sheet');
                const probe = sheet.querySelector('.log-row > .log-field');
                const cards = [...sheet.children].filter((c) => c.getClientRects().length).map((c) => {
                  const r = c.getBoundingClientRect();
                  return `${r.x.toFixed(3)},${r.width.toFixed(3)},${r.height.toFixed(3)}`;
                }).join(' ');
                const box = sheet.closest('.container');
                const bcs = getComputedStyle(box);
                const br = box.getBoundingClientRect();
                // With the root zoomed, rects are in zoomed px: the content
                // edge is the container's right less its padding, zoomed.
                const R = br.right - parseFloat(bcs.paddingRight) * zz;
                const card = Math.max(0, ...[...sheet.children].filter((c) => c.getClientRects().length).map((c) => c.getBoundingClientRect().right - R));
                const cssWidth = +(sheet.getBoundingClientRect().width / zz).toFixed(4); // in CSS px
                const res = {
                  on: getComputedStyle(probe).flexWrap === 'wrap', cards, card: +card.toFixed(3), cssWidth,
                  em: parseFloat(getComputedStyle(sheet).fontSize), sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
                };
                document.documentElement.style.zoom = '';
                return res;
              }, z);
            }
            out.points += 1;
            for (const k of ['base', 'docs']) {
              if (got[k].card > 0.01) out.cardPast[k] += 1;
              out.cardMax[k] = Math.max(out.cardMax[k], got[k].card);
              if (got[k].sideways) out.sideways[k] += 1;
            }
            if (got.base.on !== got.docs.on) out.onDiffer += 1;
            const model = got.docs.cssWidth < 15 * got.docs.em;
            if (got.docs.on !== model) out.onNotModel.push(`${lang} ${font} zoom ${z} ${V} px: sheet ${got.docs.cssWidth} CSS px, on ${got.docs.on}`);
            if (got.base.cards !== got.docs.cards || got.base.on !== got.docs.on) out.differ.push(`${lang} ${font} zoom ${z} ${V} px: ${got.base.on}/${got.base.cards} -> ${got.docs.on}/${got.docs.cards}`);
          }
        }
        for (const k of ['base', 'docs']) await pair[k].context.close();
        console.log(`${lang} ${font}: ${out.points} points, ${out.differ.length} differ`);
      }
    }
  }
  return out;
}

async function query() {
  const server = await serve(DOCS);
  const origin = `http://127.0.0.1:${server.address().port}`;
  const css = fs.readFileSync(path.join(DOCS, 'css', 'site.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  // Every @container rule in site.css (T43 after review 1: T41's 15em rule
  // and a calc() rule, with the same rules inside).
  const SITE = [...css.matchAll(/@container\s+([^{]+?)\s*\{/g)].map((m) => m[1].replace(/\s+/g, ' '));
  const T41 = 'sheet (width < 15em)';
  const CALC = 'calc(15em + clamp(0px, 100 * (1em - 16px), 1em))';
  const CALC_RULE = SITE.find((q) => q.includes('calc(')) ?? '';
  // Each variant is a list of preludes; every rule in it marks the same
  // child, as site.css's rules all hold the same eight rules.
  const VARIANTS = {
    site: SITE,
    t41: [T41],
    calcOnly: [`sheet (width < ${CALC})`],
    // site.css's rules with its calc() rule made unreadable in each way a
    // browser might fail to read it: the T41 rule must still switch at 15em.
    twoNoCalc: SITE.map((q) => (q === CALC_RULE ? q.replace('calc(', 'kalc(') : q)),
    twoNoClamp: SITE.map((q) => (q === CALC_RULE ? q.replace('clamp(', 'klamp(') : q)),
    twoBadFeature: SITE.map((q) => (q === CALC_RULE ? q.replace('(width <', '(wydth <') : q)),
    twoBadTokens: SITE.map((q) => (q === CALC_RULE ? 'sheet (width < 15em +)' : q)),
    twoDropped: SITE.map((q) => (q === CALC_RULE ? 'sheet (width < 15em) oder (width < 16em)' : q)),
    // 693ab6a's single query (review 1), and what a browser that can't read
    // its part two would see, short of dropping it.
    one: [`sheet (width < 15em) or (width < ${CALC})`],
    noCalc: [`sheet (width < 15em) or (width < ${CALC.replace('calc(', 'kalc(')})`],
    noClamp: [`sheet (width < 15em) or (width < ${CALC.replace('clamp(', 'klamp(')})`],
    badFeature: [`sheet (width < 15em) or (wydth < ${CALC})`],
    badTokens: ['sheet (width < 15em) or (width < 15em +)'],
    // Checks on the check: a known part that is always true, and the
    // unknown part first.
    orTrue: ['sheet (width < 15em) or (width > 0px)'],
    unknownFirst: ['sheet (wydth < 1em) or (width < 15em)'],
    // An engine that doesn't know "or" at all (not in parentheses): the
    // prelude itself is wrong, so the whole rule goes.
    noOr: ['sheet (width < 15em) oder (width < 16em)'],
  };
  const browserVersion = browser.version();
  const { context, page } = await open(origin, 400, 'fallback');
  await page.goto(`${origin}/brew-day.html`, { waitUntil: 'load' });
  const cssom = await page.evaluate(() => {
    const sheet = [...document.styleSheets].find((s) => s.href?.endsWith('site.css'));
    const rules = [...sheet.cssRules].filter((r) => r instanceof CSSContainerRule);
    return rules.map((r) => ({ conditionText: r.conditionText, containerName: r.containerName, containerQuery: r.containerQuery, rules: r.cssRules.length, inside: [...r.cssRules].map((x) => x.cssText) }));
  });
  // A bare page: one container per variant and text size, the sheet's
  // name and type, and rules that mark the child when a query is on.
  const FONT_PX = [12, 15.5, 16, 16.04, 16.08, 16.16, 17, 18, 20, 24, 32];
  const html = `<!doctype html><style>${Object.entries(VARIANTS).flatMap(([k, qs]) => qs.map((q) => `@container ${q} { .${k} > p { --on: 1; } }`)).join('\n')}
    div { container-name: sheet; container-type: inline-size; } p { --on: 0; margin: 0; }</style><body>${Object.keys(VARIANTS).map((k) => `<div class="${k}"><p>x</p></div>`).join('')}</body>`;
  await page.goto('about:blank'); // no CSP there, so the <style> applies
  await page.setContent(html);
  // Which rules Chromium kept, by the class their rule inside is for.
  const kept = await page.evaluate(() => {
    const out = {};
    for (const r of [...document.styleSheets[0].cssRules].filter((x) => x instanceof CSSContainerRule)) {
      const k = r.cssRules[0].selectorText.split(' ')[0].slice(1);
      (out[k] ??= []).push(r.conditionText);
    }
    return out;
  });
  // The div's width as Chromium lays it out: whole 1/64 px (LayoutUnit).
  const lu = (W) => Math.floor(W * 64) / 64;
  const model = {
    site: (W, F) => W < Math.max(15 * F, 15 * F + Math.min(Math.max(0, 100 * (F - 16)), F)),
    t41: (W, F) => W < 15 * F,
  };
  model.one = model.site;
  model.calcOnly = (W, F) => W < 15 * F + Math.min(Math.max(0, 100 * (F - 16)), F);
  // Where the calc() can't be read: T41's switch, as the site.css comment
  // says (true for the two rules; for 693ab6a's one query Chromium never
  // matches instead, review 1).
  for (const k of ['twoNoCalc', 'twoNoClamp', 'twoBadFeature', 'twoBadTokens', 'twoDropped']) model[k] = model.t41;
  for (const k of ['noCalc', 'noClamp', 'badFeature', 'badTokens', 'unknownFirst']) model[k] = model.t41;
  model.orTrue = () => true;
  model.noOr = () => false;
  const results = Object.fromEntries(Object.keys(VARIANTS).map((k) => [k, { query: VARIANTS[k], rules: VARIANTS[k].length, kept: kept[k]?.length ?? 0, conditionText: kept[k] ?? [], checked: 0, wrong: [] }]));
  for (const F of FONT_PX) {
    const switches = [15 * F, 15 * F + Math.min(Math.max(0, 100 * (F - 16)), F), 16 * F];
    const Ws = [...new Set(switches.flatMap((s) => [s - 1, s - 0.25, s - 1 / 64, s, s + 1 / 64, s + 0.25, s + 1]))];
    for (const W of Ws) {
      const on = await page.evaluate(({ W, F }) => Object.fromEntries([...document.querySelectorAll('body > div')].map((d) => {
        d.style.width = `${W}px`;
        d.style.fontSize = `${F}px`;
        return [d.className, getComputedStyle(d.firstChild).getPropertyValue('--on').trim() === '1'];
      })), { W, F });
      for (const k of Object.keys(VARIANTS)) {
        results[k].checked += 1;
        if (on[k] !== model[k](lu(W), F)) results[k].wrong.push(`${+W.toFixed(4)} px wide, ${F} px text: on ${on[k]}`);
      }
    }
  }
  // Which fonts the brew date label really uses.
  const fonts = {};
  for (const lang of ['en', 'th']) {
    for (const font of ['fallback', 'wider']) {
      const o = await open(origin, 360, font);
      await loadSheet(o.page, origin, lang, 'biab', 'blank');
      const cdp = await o.context.newCDPSession(o.page);
      await cdp.send('DOM.enable');
      await cdp.send('CSS.enable');
      const { root } = await cdp.send('DOM.getDocument');
      const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: 'label[for="brew-date"]' });
      const { fonts: used } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
      fonts[`${lang} ${font}`] = used.map((f) => `${f.familyName} (${f.glyphCount})`).join(', ');
      await o.context.close();
    }
  }
  await context.close();
  server.close();
  for (const [k, r] of Object.entries(results)) console.log(`${k}: kept ${r.kept} of ${r.rules} (${r.conditionText.join(' | ')}), ${r.checked} checked, ${r.wrong.length} not as the model${r.wrong.length ? `:\n    ${r.wrong.join('\n    ')}` : ''}`);
  console.log(JSON.stringify({ browserVersion, cssom, fonts }, null, 1));
  return { browserVersion, cssom, kept, results, fonts };
}

async function main() {
  browser = await chromium.launch();
  let out;
  const start = Date.now();
  if (MODE === 'normal') out = await normal();
  else if (MODE === 'zoom') out = await zoom();
  else if (MODE === 'query') out = await query();
  else {
    const server = await serve(DOCS);
    const origin = `http://127.0.0.1:${server.address().port}`;
    if (MODE === 'grid') {
      out = await sheetSweep(origin, { widths: WIDTHS ?? [320, 360, 414], sizesFor: () => range(100, 200, 1), setups: SETUPS, fills: FILLS, how: 'root' });
    } else if (MODE === 'edge') {
      // The sheet is V - 2.5R wide (gutters 1.25rem); 14.9em to 16.1em.
      out = await sheetSweep(origin, {
        widths: WIDTHS ?? range(300, 480, 2),
        sizesFor: (V) => range(100, 200, 0.1).filter((p) => { const R = 16 * p / 100; const em = V / R - 2.5; return em >= 14.9 && em <= 16.1; }),
        setups: ['three-vessel'], fills: ['filled'], how: 'root',
      });
    } else if (MODE === 'ramp') {
      out = await sheetSweep(origin, { widths: WIDTHS ?? range(280, 330, 1), sizesFor: () => range(99.5, 101.5, 0.05), setups: ['three-vessel'], fills: ['filled'], how: 'root' });
    } else if (MODE === 'browser') {
      const cdpSizes = range(16, 32, 1);
      out = { grid: await sheetSweep(origin, { widths: WIDTHS ?? [320, 360, 414], sizesFor: () => [null], setups: SETUPS, fills: FILLS, how: 'none', cdpSizes }) };
      if (!WIDTHS) out.fine = await sheetSweep(origin, { widths: range(280, 480, 1), sizesFor: () => [null], setups: ['three-vessel'], fills: ['filled'], how: 'none', cdpSizes });
    } else throw new Error(`unknown --mode ${MODE}`);
    server.close();
  }
  await browser.close();
  console.log(`${MODE}: ${((Date.now() - start) / 1000).toFixed(0)} s`);
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(out, null, 1));
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
