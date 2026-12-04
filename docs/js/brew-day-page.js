/**
 * Page wiring for the brew day sheet (docs/brew-day.html and
 * docs/th/brew-day.html), T35 and T42.
 *
 * The sheet works without this file: the boxes take typing and the
 * browser's own Print prints them (site.css, print). Without it the sheet
 * shows one setup, Brew in a bag, and the "How do you brew?" choice stays
 * hidden. This file adds four things:
 *
 *   1. The Print button. It is hidden in the HTML and shown here, so a page
 *      without JavaScript never shows a button that does nothing.
 *   2. The notes on the printout. A textarea prints at its own height and
 *      cuts off longer notes, so what is typed in #notes is copied, as plain
 *      text (textContent, never HTML), into #notes-print, which prints in
 *      its place, above the ruled lines for notes written by hand. The
 *      notes take eight lines on paper: each typed line takes the place of
 *      a ruled one (ruledLines() below), so long notes run on to a third
 *      page with their words, never with empty ruled lines alone.
 *      T44: short notes with ruled lines left stay whole on paper. Long
 *      notes (LONG_NOTES characters or more) and notes with no ruled lines
 *      left may run on to the next page: the notes part gets the class
 *      RUN_ON (notesRunOn() below), and the lines' box is hidden once every
 *      ruled line is taken. Only that class and the hidden attribute
 *      change; nothing shows on screen.
 *   3. An empty sheet on every fresh load. The text boxes have
 *      autocomplete="off", so browsers don't put them back after a reload
 *      or Back, but some put ticked boxes back. When the page is shown
 *      fresh (pageshow, not from the back-forward cache), everything is
 *      cleared, unless the brewer has already typed or ticked something.
 *      The setup is not cleared: it comes from the address (4).
 *   4. How do you brew? (T42). The brewer picks a setup and the sheet shows
 *      that setup's steps (SETUPS below) and hides the others with the
 *      hidden attribute, so they don't print. A part with none of its steps
 *      showing (Mash for extract, Steep for the rest) is hidden too. Boxes
 *      the setups share are the same boxes, so they keep what was typed;
 *      hidden boxes keep theirs too, for when the brewer switches back. The
 *      printout names the setup in The batch (#setup-name, the chosen
 *      button's own label, copied as text).
 *      The choice is kept in the address after the #, as setup=biab, so a
 *      bookmark or a reload keeps it. The address is read strictly (an
 *      unknown setup is Brew in a bag) and changed with
 *      history.replaceState only: no new history entry, no page load,
 *      nothing sent. Only the setup goes in the address, never anything
 *      typed. The language switch carries it to the twin page.
 *
 * Nothing is stored and nothing is sent: no storage, no cookies, no
 * network. What is typed lives only in the page's boxes, until it is
 * printed, reloaded or closed. The script writes no words of its own (the
 * setup's printed name is the label on the page), so there is nothing for
 * i18n.js.
 */

/** Element ids the script uses, the same on both language pages. */
export const IDS = Object.freeze({
  sheet: 'sheet',
  notes: 'notes',
  notesPrint: 'notes-print',
  notesLines: 'notes-lines',
  print: 'print-sheet',
  setupPart: 'setup-part',
  setupName: 'setup-name',
});

/** The notes part, around #notes-lines on both pages. */
export const NOTES_PART = '.sheet__part--notes';

/** The class the notes part gets when it may run on to the next page (T44). */
export const RUN_ON = 'sheet__part--run-on';

/**
 * The brewing setups (T42), in the order the page lists them, and the steps
 * each one shows: the ids of the steps' tick boxes, in brew-day order. The
 * steps not listed here (the boil and its additions, into the fermenter, the
 * notes) show for every setup.
 *
 * To add or change a setup: one radio button in the "How do you brew?" part
 * of both pages (id "setup-" and the key, value the key), any new steps in
 * both pages (hidden, unless Brew in a bag has them), and its line here.
 */
export const SETUPS = Object.freeze({
  biab: Object.freeze([
    'biab-heat-done', 'step-biab-mash-in',
    'rest-1-done', 'rest-2-done', 'rest-3-done', 'mash-out-done',
    'step-biab-lift', 'preboil-done',
  ]),
  'all-in-one': Object.freeze([
    'all-in-one-heat-done', 'step-all-in-one-mash-in',
    'rest-1-done', 'rest-2-done', 'rest-3-done', 'mash-out-done',
    'all-in-one-sparge-done', 'preboil-done',
  ]),
  'three-vessel': Object.freeze([
    'three-vessel-heat-done', 'step-mash-in',
    'rest-1-done', 'rest-2-done', 'rest-3-done', 'mash-out-done',
    'step-recirculate', 'three-vessel-sparge-done', 'preboil-done',
  ]),
  extract: Object.freeze([
    'extract-steep-done', 'step-extract-lift', 'step-extract-add', 'extract-top-up-done',
  ]),
});

/** The setup the sheet opens with, and the one an unknown setup falls back to. */
export const DEFAULT_SETUP = 'biab';

/** The key in the address: #setup=biab. */
export const SETUP_KEY = 'setup';

/** Longest fragment the page reads, in characters (after the #). */
export const MAX_FRAGMENT_LENGTH = 200;

/** Every step that belongs to one setup or more, in the order of SETUPS. */
export const SETUP_STEPS = Object.freeze([...new Set(Object.values(SETUPS).flat())]);

/** Each setup's key, for exact lookups. A Map, so '__proto__' is just an unknown setup. */
const SETUP_FOR_VALUE = new Map(Object.keys(SETUPS).map((key) => [key, key]));

/** The setup's key if it is one, or DEFAULT_SETUP. Pure. */
export function knownSetup(value) {
  return SETUP_FOR_VALUE.get(value) ?? DEFAULT_SETUP;
}

/** The ids of the steps the setup shows, in brew-day order. Pure. */
export function stepsFor(setup) {
  return SETUPS[knownSetup(setup)];
}

/** The fragment for a setup, without the #: 'setup=biab'. Pure. */
export function setupFragment(setup) {
  return `${SETUP_KEY}=${knownSetup(setup)}`;
}

/**
 * Reads the setup from an address fragment. Never throws. Pure.
 * @param {string} hash location.hash, with or without the leading #.
 * @returns {{ found: boolean, setup: string }} found is true when the
 *   fragment has the setup key, even with a value the page doesn't know
 *   (so '#main', the skip link, is not a setup). setup is always a key of
 *   SETUPS: the one named, or DEFAULT_SETUP. Values are compared exactly,
 *   as written: no decoding, no trimming, no change of case. If the key
 *   comes twice, the first one counts.
 */
export function readSetupFragment(hash) {
  const text = typeof hash === 'string' ? hash.replace(/^#/, '') : '';
  if (text.length > MAX_FRAGMENT_LENGTH) return { found: false, setup: DEFAULT_SETUP };
  for (const part of text.split('&')) {
    const eq = part.indexOf('=');
    if ((eq < 0 ? part : part.slice(0, eq)) !== SETUP_KEY) continue;
    return { found: true, setup: knownSetup(eq < 0 ? '' : part.slice(eq + 1)) };
  }
  return { found: false, setup: DEFAULT_SETUP };
}

/**
 * The notes as they go on the printout: the same words, with blank lines
 * at the end dropped and any run of blank lines kept to one, so a few extra
 * presses of Enter don't push the sheet onto another page. Pure.
 */
export function notesForPrint(text) {
  return String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '');
}

/**
 * How many of the `total` ruled lines print under the notes, given the
 * notes as they go on the printout (notesForPrint): one fewer for each
 * typed line, blank lines between paragraphs included, and none once the
 * typed lines fill the notes area. Pure.
 */
export function ruledLines(printed, total) {
  const typed = printed === '' ? 0 : String(printed).split('\n').length;
  return Math.max(0, total - typed);
}

/**
 * Long notes (T44): notes this many characters long or longer, as they go
 * on the printout, run on to the next page even with ruled lines left
 * under them.
 */
export const LONG_NOTES = 400;

/**
 * Whether the notes may run on to the next page on paper (T44), given the
 * notes as they go on the printout (notesForPrint) and how many ruled lines
 * print under them (ruledLines). Short notes with ruled lines left stay
 * whole, so the ruled lines never print alone on a page (T40). Long notes,
 * and notes with no ruled lines left, run on, so they don't jump whole to
 * the next page and leave the page before half empty (T35). Pure.
 */
export function notesRunOn(printed, ruled) {
  return ruled === 0 || String(printed ?? '').length >= LONG_NOTES;
}

/**
 * Empties every box and unticks every checkbox inside `root`. The setup's
 * radio buttons are left alone: the setup comes from the address.
 * Returns how many it changed.
 */
export function clearSheet(root) {
  let changed = 0;
  for (const field of root.querySelectorAll('input, textarea')) {
    if (field.type === 'radio') continue;
    if (field.type === 'checkbox') {
      if (field.checked) {
        field.checked = false;
        changed += 1;
      }
    } else if (field.value !== '') {
      field.value = '';
      changed += 1;
    }
  }
  return changed;
}

/**
 * 4. How do you brew? Wires up the choice, if the page has it: shows it,
 * opens on the setup in the address and keeps the address in step.
 * Returns { fromAddress }, which shows the setup the address holds, or
 * null on a page without the choice.
 */
function wireSetup(doc, win) {
  const radios = Object.keys(SETUPS).map((key) => [key, doc.getElementById(`setup-${key}`)]);
  if (radios.some(([, radio]) => !radio)) return null;
  const closest = (el, selector) => (el && typeof el.closest === 'function' ? el.closest(selector) : null);
  const rows = SETUP_STEPS.map((id) => [id, closest(doc.getElementById(id), 'li')]).filter(([, row]) => row);
  const parts = [...new Set(rows.map(([, row]) => closest(row, '.sheet__part')).filter(Boolean))];
  const choice = doc.getElementById(IDS.setupPart);
  const name = doc.getElementById(IDS.setupName);

  const show = (setup) => {
    const shown = new Set(stepsFor(setup));
    for (const [key, radio] of radios) {
      if (radio.checked !== (key === setup)) radio.checked = key === setup;
      if (key === setup && name) setText(name, labelOf(radio));
    }
    for (const [id, row] of rows) setHidden(row, !shown.has(id));
    for (const part of parts) setHidden(part, Array.from(part.querySelectorAll('.log-row')).every((row) => row.hidden));
  };

  // The address: changed with replaceState only, and only when it differs.
  // If the browser refuses (Safari limits how often a page may change its
  // address), the address catches up on the next change.
  const history = win.history;
  const currentHash = () => String(win.location?.hash ?? '').replace(/^#/, '');
  const langLink = typeof doc.querySelector === 'function' ? doc.querySelector('.site-nav__lang a[hreflang]') : null;
  let written = null; // the fragment last put in the address

  const putInAddress = (fragment) => {
    if (!history || typeof history.replaceState !== 'function') return false;
    if (currentHash() === fragment) return true;
    try {
      history.replaceState(history.state, '', `#${fragment}`);
      return true;
    } catch {
      return false;
    }
  };

  // The language switch carries the setup, so switching language keeps it.
  const writeAddress = (setup) => {
    const fragment = setupFragment(setup);
    if (langLink) langLink.hash = fragment;
    if (putInAddress(fragment)) written = fragment;
  };

  for (const [key, radio] of radios) {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      show(key);
      writeAddress(key);
    });
  }

  // A setup typed into the address bar (or Back to an older one) shows its
  // steps. A fragment with no setup, such as #main from the skip link, gets
  // the setup put back, so the address keeps it.
  win.addEventListener('hashchange', () => {
    const next = readSetupFragment(win.location?.hash);
    if (next.found) {
      show(next.setup);
      writeAddress(next.setup);
    } else if (written !== null) {
      putInAddress(written);
    }
  });

  // Opening: the setup in the address, or Brew in a bag. An address with
  // the setup key is written out again as the page reads it (an unknown
  // setup becomes setup=biab); one without, such as no # at all, is left
  // as it is.
  const opening = readSetupFragment(win.location?.hash);
  show(opening.setup);
  if (opening.found) writeAddress(opening.setup);
  if (choice) setHidden(choice, false);

  return {
    fromAddress: () => show(readSetupFragment(win.location?.hash).setup),
  };
}

/** Wires up the page. `doc` is the page's document. */
export function initPage(doc) {
  const win = doc.defaultView;
  const sheet = doc.getElementById(IDS.sheet);
  if (!sheet || !win) return;
  const notes = doc.getElementById(IDS.notes);
  const notesPrint = doc.getElementById(IDS.notesPrint);
  const notesLines = doc.getElementById(IDS.notesLines);
  const rules = notesLines ? Array.from(notesLines.children) : [];
  const notesPart = notesLines && typeof notesLines.closest === 'function' ? notesLines.closest(NOTES_PART) : null;
  const printButton = doc.getElementById(IDS.print);

  // 4. How do you brew? First, so the sheet shows the right steps from the start.
  const setup = wireSetup(doc, win);

  // 2. The notes on the printout. Empty notes leave #notes-print empty, and
  // all the ruled lines print; typed lines take the place of ruled ones.
  // With every ruled line taken, the lines' box is hidden too, so it adds no
  // empty line on paper. The notes part is marked when it may run on to the
  // next page (T44); site.css keeps it whole otherwise.
  const copyNotes = () => {
    if (!notes || !notesPrint) return;
    const text = notesForPrint(notes.value);
    if (notesPrint.textContent !== text) notesPrint.textContent = text;
    const keep = ruledLines(text, rules.length);
    rules.forEach((rule, i) => {
      rule.hidden = i >= keep;
    });
    if (notesLines) setHidden(notesLines, keep === 0);
    if (notesPart?.classList) notesPart.classList.toggle(RUN_ON, notesRunOn(text, keep));
  };
  if (notes && notesPrint) {
    copyNotes();
    notesPrint.hidden = false;
    notes.addEventListener('input', copyNotes);
  }

  // 3. An empty sheet on a fresh load. Anything typed or ticked before the
  // page has finished loading stays. The setup is the one in the address,
  // even if the browser put another button back.
  let touched = false;
  const touch = () => {
    touched = true;
  };
  sheet.addEventListener('input', touch);
  sheet.addEventListener('change', touch);
  const clearIfFresh = (persisted) => {
    if (persisted || touched) return;
    clearSheet(sheet);
    if (setup) setup.fromAddress();
    copyNotes();
  };
  win.addEventListener('pageshow', (event) => clearIfFresh(event.persisted));
  if (doc.readyState === 'complete') clearIfFresh(false);

  // 1. The Print button.
  if (printButton && typeof win.print === 'function') {
    printButton.addEventListener('click', () => win.print());
    printButton.hidden = false;
  }
}

/** A radio button's label as it reads on the page, spaces tidied. */
function labelOf(radio) {
  const label = typeof radio.closest === 'function' ? radio.closest('label') : null;
  return String(label?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

// Only touch the DOM when something changes.
function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function setHidden(el, hidden) {
  if (el.hidden !== hidden) el.hidden = hidden;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initPage(document), { once: true });
  } else {
    initPage(document);
  }
}
