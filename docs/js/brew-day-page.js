/**
 * Page wiring for the brew day sheet (docs/brew-day.html and
 * docs/th/brew-day.html), T35.
 *
 * The sheet works without this file: the boxes take typing and the
 * browser's own Print prints them (site.css, print). This file adds three
 * small things:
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
 *   3. An empty sheet on every fresh load. The text boxes have
 *      autocomplete="off", so browsers don't put them back after a reload
 *      or Back, but some put ticked boxes back. When the page is shown
 *      fresh (pageshow, not from the back-forward cache), everything is
 *      cleared, unless the brewer has already typed or ticked something.
 *
 * Nothing is stored and nothing is sent: no storage, no cookies, no
 * network, nothing in the address. What is typed lives only in the page's
 * boxes, until it is printed, reloaded or closed. The script writes no
 * words of its own, so there is nothing for i18n.js.
 */

/** Element ids the script uses, the same on both language pages. */
export const IDS = Object.freeze({
  sheet: 'sheet',
  notes: 'notes',
  notesPrint: 'notes-print',
  notesLines: 'notes-lines',
  print: 'print-sheet',
});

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
 * Empties every box and unticks every checkbox inside `root`.
 * Returns how many it changed.
 */
export function clearSheet(root) {
  let changed = 0;
  for (const field of root.querySelectorAll('input, textarea')) {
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

/** Wires up the page. `doc` is the page's document. */
export function initPage(doc) {
  const win = doc.defaultView;
  const sheet = doc.getElementById(IDS.sheet);
  if (!sheet || !win) return;
  const notes = doc.getElementById(IDS.notes);
  const notesPrint = doc.getElementById(IDS.notesPrint);
  const notesLines = doc.getElementById(IDS.notesLines);
  const rules = notesLines ? Array.from(notesLines.children) : [];
  const printButton = doc.getElementById(IDS.print);

  // 2. The notes on the printout. Empty notes leave #notes-print empty, and
  // all the ruled lines print; typed lines take the place of ruled ones.
  const copyNotes = () => {
    if (!notes || !notesPrint) return;
    const text = notesForPrint(notes.value);
    if (notesPrint.textContent !== text) notesPrint.textContent = text;
    const keep = ruledLines(text, rules.length);
    rules.forEach((rule, i) => {
      rule.hidden = i >= keep;
    });
  };
  if (notes && notesPrint) {
    copyNotes();
    notesPrint.hidden = false;
    notes.addEventListener('input', copyNotes);
  }

  // 3. An empty sheet on a fresh load. Anything typed or ticked before the
  // page has finished loading stays.
  let touched = false;
  const touch = () => {
    touched = true;
  };
  sheet.addEventListener('input', touch);
  sheet.addEventListener('change', touch);
  const clearIfFresh = (persisted) => {
    if (persisted || touched) return;
    clearSheet(sheet);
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

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initPage(document), { once: true });
  } else {
    initPage(document);
  }
}
