# Status

## Sat 12 Dec 2026 · Day 22
- **Done:**
  - T45 (today): on a 280–288 px screen, or a bigger phone zoomed to that width, the brew day sheet's "The batch" card stays inside the page. Only the English sheet changes there: the Brew date box goes under its label. Nothing moves on any page at 288 px or wider, and the printout is the same. Tester pass (CSS only, so no security review).
  - Done by the Wed 2 to Fri 4 Dec runs, which stopped before writing an entry here (the details are on each card):
    - T41: with the phone's text at 150 or 200 %, nothing runs past the screen or its card on any page. Tester pass.
    - T40: a brew day printout scaled to 125 % or more never has a page of only ruled lines. Tester pass.
    - T44 (from the T40 review): long notes on the brew day sheet run onto the next page instead of jumping whole. Tester and security pass.
    - T43 (from the T41 review): the brew day sheet's "The batch" card stays inside the page at in-between text sizes. Went back once, then tester pass.
  - Tests: 4089, 0 fail, 2 todo.
- **Doing:** nothing, waiting on you. Every ticket left before go-live waits on a gate: T25 on G4, T29 on G5, T30 on T25 and T29, T10 on G2 (and the font files), T17 on the Thai check.
- **Needs you:**
  - G4: read `FIXES.md` and tick, or comment `no:`. This is the one that unblocks the most (the fixes pages, then offline).
  - G5: dispenser notes and photos.
  - G2: try the calculator on your phone. Tick the preview-link card too if the site loads.
  - G-TH: the native-speaker read of `THAI.md`.
  - Social: upload the cover, banner and bios.
  - Three small questions on the T42 card (they block nothing): is "Kegzilla" the BrewZilla, do you want Extract, and should mash out show for all three all-grain setups or only all-in-one?
  - Before go-live (T10): the font files, and whether to go live on your own domain.
- **Try it:** https://toondegryse.github.io/floc-nation-site/brew-day.html with your phone's text size turned up: nothing runs off the screen. Type a long note and tap Print: it runs onto the next page.
- **Risks:**
  - No PM run left any work between Fri 4 Dec and this run: nothing on GitHub or the board from Sat 5 to Fri 11 Dec. The Wed 2 to Fri 4 Dec runs also stopped before writing their status. If the morning runs should have happened, check the scheduled task.
  - The fonts still load from Google Fonts and must be self-hosted before G3. Every layout and print check since T35 used fallback fonts in Chromium only (no Safari or Firefox here).
  - This run moved the T45 card to "Needs you" by mistake for a few seconds before moving it to Done. Nothing else changed; the card's history shows the extra move.

## Tue 1 Dec 2026 · Day 11 · afternoon, with Toon
- **Done:**
  - T42 (asked by Toon in the chat): the brew day sheet asks "How do you brew?" with four choices: Brew in a bag, All-in-one system (BrewZilla and similar), Three-vessel setup and Extract. The checklist shows that setup's steps, and the printout names the setup and prints only its steps, still on 2 pages. The choice is kept in the address (for example `#setup=all-in-one`), so a bookmark keeps it; nothing is stored or sent. It went back once for a stray divider line above the first Mash step. Tester and security pass.
  - T39: with the phone's text at 200 %, headings no longer break mid-word. Nothing changes at normal size. Tester pass.
  - Tests: 3908, 0 fail, 2 todo.
- **Doing:** nothing. Next: T41 (large text: the brew day sheet, the header and three smaller spots run past the screen or their card), then T40 (scaled-up print of the brew day sheet).
- **Needs you:**
  - Two quick answers on T42: is "Kegzilla" the BrewZilla, and do you want Extract as a fourth setup? Also, mash out shows for all three all-grain setups: keep it, or only for all-in-one?
  - The gates are unchanged (see the entry below).
- **Try it:** https://toondegryse.github.io/floc-nation-site/brew-day.html: pick each setup under "How do you brew?" and watch the steps change, then tap Print. https://toondegryse.github.io/floc-nation-site/brew-day.html#setup=three-vessel opens straight on the three-vessel steps.
- **Risks:**
  - At 200 % text on small phones, headings are now smaller than body text. They still stand out by weight and colour. Look at it again once the real fonts are in.
  - The room left for the real fonts is small: "Refractometer" has 13.8 % and Thai "ความถ่วงจำเพาะ" 8.8 %. Re-measure both when the fonts are self-hosted (T10).
  - More Thai for the native speaker: T42 added about 40 rows to `THAI.md`.

## Tue 1 Dec 2026 · Day 11
- **Done:**
  - T35: the printable brew day sheet, English and Thai. It went back to the builder once: 26 of its boxes had no visible label, so clicking "OG" ticked the checkbox instead of moving to the box. Now every box has a visible label (Temp, Time, Amount, OG reading, Yeast name), the page says "Reloading or closing the page clears the sheet, so print it first", and long notes run onto a third page instead of jumping whole. Blank and normal sheets print on 2 pages. Tester and security pass.
  - T37: the unit converter's °C, °F and °P boxes each have a small "−" button, so −18 °C can be entered on an iPhone keypad. Tester and security pass.
  - T38 (new, from the T37 review): with the phone's text at 200 %, those three boxes had shrunk to one digit. They now keep room for "-17.8". Tester pass (CSS only).
  - Tests: 3714, 0 fail, 2 todo.
- **Doing:** T39 (headings no longer break mid-word with large text) is built and waits for review in the next run. This run used its 12 worker tasks. After that: T41 (large text: the brew day sheet and three smaller spots run past the screen or their card; all were there before) and T40 (brew day print scaled up to 125 % or more can leave ruled lines alone on a page). All three are low priority and come from today's reviews.
- **Needs you:** nothing new. Still open:
  - G4: read `FIXES.md` and tick, or comment `no:` (it also has the Tools page wording and one keg note question).
  - G5: dispenser notes and photos.
  - G-TH: the native-speaker read of `THAI.md`. Today added the brew day sheet's new labels and line (T35) and the minus button names (T37).
  - Tick the preview-link card if the site loads, G2 on your phone, the social kit upload, the font files and the domain.
- **Try it:** https://toondegryse.github.io/floc-nation-site/brew-day.html: type a recipe name and a few notes, then tap Print. In https://toondegryse.github.io/floc-nation-site/units.html, type 18 in °C and tap "−": it shows −18 °C and −0.4 °F.
- **Risks:**
  - Every go-live ticket still waits on you: T25 on G4, T29 on G5, T30 on T25 and T29, T10 on G2, T17 on the Thai check. Today's work was small fixes only.
  - The usage limit cut off two workers mid-run. The T38 tester resumed with nothing lost; T39 had to restart, which used this run's last worker task.
  - The fonts still load from Google Fonts and must be self-hosted before G3. All of today's layout and print checks used fallback fonts, and the large-text fixes have small margins for Manrope (about 14 % on the longest heading word).
  - The preview link still can't be opened from here. GitHub reports the repo is public and Pages is on.

## Mon 30 Nov 2026 · Day 10
- **Done:**
  - Sunday evening's session (no entry then): T28 (the ABV page) and T33 (the refractometer calculator) passed review. T32 went back once for wording, and T36 was opened from the T33 review.
  - T32: the keg carbonation calculator. A zero result now says what it means: cold beer takes up the target with the gauge at 0, so set the regulator as low as it goes. Above 2 bar there's a note to check the keg, regulator and fittings are rated for it. Tester and security pass.
  - T36: the refractometer page shows the ABV page's "check your readings" notes when attenuation is below 50 % or above 100 %. Tester and security pass.
  - T31: the menu is Home · Tools · ไทย on every page, and a new Tools page lists every tool. Tester and security pass.
  - T34: the unit converter for US recipes (°F/°C, US gallons/litres, ounces and pounds/grams, psi/bar, gravity/Plato), in English and Thai. Tester and security pass. Follow-up T37 (low priority): iPhone number keypads have no minus key, so a negative °C can't be typed straight in.
  - Tests: 3407, 0 fail, 2 todo.
- **Doing:** T35, the printable brew day sheet, is built and waits for review in the next run. This run used its 12 worker tasks. After that: T37.
- **Needs you:**
  - G4: read `FIXES.md` and tick, or comment `no:`. The card now also has the Tools page wording (COPY.md, "New in T31/T34/T35") and one keg note question.
  - G5: dispenser notes and photos (five questions on the card).
  - G-TH: the native-speaker read of `THAI.md`. It now covers every tool; two new points on the card.
  - Still open: tick the preview-link card if the site loads, G2 on your phone, the social kit upload, the font files and the domain.
- **Try it:** https://toondegryse.github.io/floc-nation-site/tools.html lists all six tools. In the unit converter, type 5 in US gallons: it shows 18.93 L. The brew day sheet prints as two pages; it isn't reviewed yet.
- **Risks:**
  - Every ticket left before go-live now waits on you: T25 on G4, T29 on G5, T30 on T25 and T29, T10 on G2, T17 on the Thai check.
  - The Thai check is the biggest single item: `THAI.md` is now about 700 lines.
  - The preview link still can't be opened or checked from here. The repo is public; whether Pages is on can't be read from the cloud.
  - The fonts still load from Google Fonts and must be self-hosted before G3. All layout checks used fallback fonts.
  - The usage limit cut off the T34 builder once. It resumed after the reset with nothing lost.

## Sun 29 Nov 2026 · Day 9 · afternoon, with Toon
- **Decided (Toon):** build out the site before go-live with four additions: a fixes library, an ABV calculator, calculator extras (settings link, bottling card, offline) and a dextrose dispenser page. G3 waits on them. They're in `PROJECT.md` under "Added by Toon (Sun 29 Nov 2026)", and the board has T24–T30 plus gates G4 (fixes copy) and G5 (dispenser notes).
- **Decided later (Toon, after comparing with Brewer's Friend):** four more tools before go-live: keg carbonation, refractometer, unit converter and a printable brew day sheet (T32–T35), with reference formulas in `PROJECT.md`. To make room, the menu becomes Home · Tools · Fixes · ไทย, with a Tools page listing every tool (T31, first in line after T28).
- **Done:**
  - T24: `FIXES.md`, five short fixes in English: gushing bottles, flat beer after two weeks, fermenting in Bangkok heat, cloudy beer, measuring priming sugar by hand. Failed review once (six wording points, three about safety), fixed, then passed. G4 raised.
  - T26: the ABV maths (`docs/js/abv.js`): ABV, apparent attenuation, hydrometer temperature correction and strict input checks. Tester and security pass.
  - T27: the priming calculator keeps its settings in the address after #, so a calculation can be bookmarked or shared (nothing stored or sent). Copy link and Print bottling card buttons; the print view is one clean page with the badge. Failed review once (a footer line printed pale on the home page), fixed, then passed. Security pass.
  - T10's card is corrected: the favicon comes from the badge, not the retired cap, and a branded "page not found" page is added.
  - Tests: 1514, 0 fail, 2 todo.
- **Doing:** T28, the ABV page in English and Thai with the new menu (Home · Priming · ABV · ไทย), is built and waits for review in the next run. This session used its 12 worker tasks.
- **Needs you:**
  - G4: read `FIXES.md` and tick, or comment `no:`. It also asks about one new home page line, the menu labels and the saison advice.
  - G5: dispenser notes and photos (five questions on the card).
  - Still open from this morning: tick the preview-link card if the site loads, G2 on your phone, the Thai check, the font files and the domain.
- **Try it:** after the next push reaches Pages, https://toondegryse.github.io/floc-nation-site/calculator.html#l=20&t=20&s=american&v=2.4&b=330&sugar=dextrose opens with 123.1 g and 2.03 g filled in; tap Print bottling card. The ABV page (`abv.html`) is up too but not reviewed yet.
- **Risks:**
  - More Thai for the native speaker: T27 and T28 added sections to `THAI.md`, with more to come from the fixes and dispenser pages.
  - With five menu links (after T25), the Thai header wraps to three rows at 320 px. It fits, but the next ticket should look at it.
  - The preview link still hasn't been opened from here.
  - Three testers were cut off by the usage limit mid-review and resumed after it reset; two of their worktrees were lost, and their checks were rebuilt and merged.

## Sun 29 Nov 2026 · Day 9
- **Done:**
  - T22: the venture titles have no full stops. The weight test is on: ExtraBold only for headlines, the result figures and the footer tagline. A screen reader no longer re-reads the whole results area on every key. It hears one short line about a second after typing stops, saying only what changed. The limit messages say 10000, 20000 and 10, the way the fields take them. Tester and security pass.
  - T23 (new, from the T22 reviews): the calculator's maths module writes its limits the same way, so there is one copy of that English text instead of two. Nothing changes on the page. Tester and security pass.
  - The preview link: GitHub now reports the repo as public with Pages switched on. This run can't open github.io from the cloud, so it isn't confirmed yet.
  - Tests: 813, 0 fail, 2 todo.
- **Doing:** nothing, waiting on you. T10 (go-live prep) waits on G2; T17 (Thai-first bios) waits on the Thai check.
- **Needs you:**
  - Open the preview link and tick the "Preview link is off" card if the home page shows.
  - G2: try the calculator on your phone (three things to try on the card).
  - G-TH: your native speaker reads `THAI.md`. One new line to check: what a screen reader says after the figures.
  - Social: upload the cover, banner and bios (unchanged).
  - Before go-live (T10): the font files (add them to `docs/fonts/`, or allow downloads for Claude's cloud runs), and whether to go live on your own domain.
- **Try it:** https://toondegryse.github.io/floc-nation-site/calculator.html. Follow the G2 card. To see today's change, type 10001 litres: the message says "10000", and typing 10000 works.
- **Risks:**
  - The preview link is checked only through GitHub's settings, not by opening it.
  - Not checked: a real screen reader (VoiceOver, TalkBack) on the new read-out line, the real fonts, Safari and a real phone. G2 covers your phone.
  - The fonts still load from Google Fonts, so each visit sends the visitor's IP address to Google. They must be self-hosted before G3.
  - The checkout started on a detached commit again. The work was moved onto `main` before the first commit, so everything reached GitHub.

## Sat 28 Nov 2026 · Day 8 · PM run, with Toon
- **Done:**
  - G1 approved in a chat: hero A, the venture names stay as they are for now, and the three builder-picked headings stay.
  - T6: a CO2 target exactly at the CO2 already in the beer now shows "No sugar needed" and 0 g. Tester and security pass.
  - T16: the Thai home page copy is in `COPY.md` and `THAI.md`.
  - T5: the home page is built in English and Thai from the approved copy. Tester and security pass.
  - T7: phone and accessibility check of all four pages at 360 and 320 px (labels, AA contrast, keyboard only). Pass.
  - T8: security and privacy review of the whole site. Pass for the preview; the go-live list is under Risks.
  - T21: the calculator has upper limits (10,000 litres, 20,000 ml bottle, 10 volumes) with a clear message on the field, so huge numbers can't break the page. Tester and security pass.
  - T9: G2 raised. Your other answers today: keep the 20 L keg limit; the result figures and footer tagline stay ExtraBold (noted in `CLAUDE.md`); drop the full stops on the venture titles.
  - Tests: 721, 0 fail, 3 todo.
- **Doing:** nothing, waiting on you. Next run: T22, small polish from the reviews (venture titles without full stops, the ExtraBold exception in the weight test, a quieter results area for screen readers, limit messages written the way the field accepts them).
- **Needs you:**
  - **The preview link is down (404).** GitHub reports Pages is switched off for the repo, and the repo is private. GitHub's free plan only publishes Pages from public repos. Either make the repo public again, or keep it private on GitHub Pro. Then turn Pages back on (Settings, Pages, branch `main`, folder `/docs`). G2 waits on this.
  - G2: try the calculator on your phone. The card has three things to try.
  - G-TH: ask your native speaker to read `THAI.md`. It now includes the home page and the new limit messages, with review points at the top.
  - Social: upload the cover, banner and bios (unchanged).
  - Before go-live (T10): the fonts (add the files to `docs/fonts/`, or allow downloads in the network settings for Claude's cloud runs), and whether to go live on your own domain. The preview address shows your GitHub username.
- **Try it:** https://toondegryse.github.io/floc-nation-site/ is the new home page; tap ไทย for the Thai draft. For the calculator, follow the G2 card.
- **Risks:**
  - The fonts still load from Google Fonts, so every visit sends the visitor's IP address to Google. They must be self-hosted before G3, and the cloud runs can't download them.
  - At go-live the hreflang links become full addresses. On the github.io address, they would put your GitHub username in the page metadata.
  - Not checked here: widths with the real Manrope and Noto Sans Thai, a real screen reader, Safari, and a real phone. G2 covers your phone.
  - The Thai hero breaks เครื่องมือ across two lines on phones (fallback font). It's on the list for the Thai check.
  - This run's checkout started on a detached commit, so its first push sent nothing. It was fixed by moving the work onto `main`. All of today's work is on GitHub.

## Mon 23 Nov 2026 · Day 3
- **Done:**
  - T19: your Sat 21 Nov answers are in `COPY.md`: "we" throughout, Merch is a Floc Nation T-shirt (not available yet), brew days are shared online, the dextrose dispenser is still being built, and the Facebook link is confirmed. Links follow the footer order. `THAI.md` records "keep วอลุ่ม".
  - T20: the social kit follows your Facebook cover pick. The old cover with the badge is gone from `brand/social/`, and `UPLOAD.md`, `PROFILES.md` and `BRAND.md` point to the "fill line" cover on the "Floc Nation logo" canvas.
  - Both passed the tester. Security wasn't needed (docs only). Tests: 605, 0 fail, 4 todo.
- **Doing:** nothing, waiting on you.
- **Needs you** (cards in "Needs you" on the Trello board):
  - G1: read `COPY.md` and tick the card. Optional: pick hero A or B and final venture names. Approving starts the home page (T5) and the Thai home page copy (T16).
  - T6: tick to have the "no sugar needed" edge case fixed, or comment `no: leave it`. Then G2 (try the calculator on your phone) follows.
  - Social: upload the "fill line" Facebook cover (export it at 1702×630 or larger), the YouTube banner and the four bios.
  - G-TH: the native-speaker read of `THAI.md` (แบตช์ / ไพรมิ่ง and the Thai tagline are still open).
- **Try it:** nothing new on the site. `COPY.md` on GitHub shows the updated home page text.
- **Risks:**
  - The "fill line" cover isn't in the repo, so the upload steps depend on the canvas. Its wording ("glass edge and fill line") comes from your description; the run couldn't see it.
  - `PROJECT.md` still lists the Facebook link as an open question. You've answered it; the PM leaves the brief to you.
  - Manrope and Noto Sans Thai must be self-hosted before G3.
  - No PM run left a commit or a card update on Sat 21 or Sun 22 Nov, so your Saturday answers waited until this run (Mon 18:27 Bangkok time). If the morning runs should have happened, check the scheduled task.

## Fri 20 Nov 2026 · Day 0 · evening, with Toon
- **Done:**
  - T15: the site is Thai and English. Every page has a ไทย / English switch to its twin in `docs/th/`, and the Thai calculator gives exactly the same numbers as the English one. English stays the default on the preview.
  - T14 (merged into T15): style guide polish. Custom's "Typical beers" figures now come from the style table, the wheat beer tip matches its default, no guide line has two colons, and the calculator also works on phones older than iOS 15.4.
  - `THAI.md` lists every Thai string next to its English one, for the native-speaker check.
  - The morning run can use Trello now: a new scheduled task, "Floc site PM run (with Trello)", replaces the old one.
  - Checked in the chat: 605 tests (601 pass, 0 fail, 4 todo), both languages in a browser at 360 and 320 px, and the security checklist (pass).
- **Doing:** nothing, waiting on you.
- **Needs you:**
  - Switch off the old "Floc site PM run" scheduled task and keep "(with Trello)". Claude wasn't allowed to switch it off. Until it's off, both start at 06:46.
  - G-TH: ask your native-speaker contact to read `THAI.md` and mark anything to change.
  - Still open: upload the social kit, the T6 decision, G1 (read `COPY.md`).
- **Try it:** https://toondegryse.github.io/floc-nation-site/th/calculator.html. Enter 20 L and 20 °C: it should say 123.1 g and 2.03 g, the same as the English page. Pick เบียร์ข้าวสาลี (wheat beer) to see the Thai guide and the high-pressure note. Tap "English" to switch back.
- **Risks:**
  - The Thai stays unchecked until the native speaker has read it. It goes live only after that (G-TH).
  - Manrope and now Noto Sans Thai must be self-hosted before G3.
  - The hreflang links are relative for now. At go-live (T10), make them full addresses on the final domain.

## Fri 20 Nov 2026 · Day 0 · afternoon, with Toon
- **Done:**
  - G0: the preview link is live.
  - T11: the site now uses the three-hops badge and its colours, the same as the social channels.
  - T12: the calculator shows a short guide for each beer style.
  - T13: a social profile kit for Instagram, YouTube, Facebook and TikTok is in `brand/social/`, with a brand sheet in `brand/BRAND.md`.
  - All passed the tester and security. Tests: 440, 0 fail, 4 todo.
- **Doing:** nothing, waiting on you.
- **Needs you** (cards in "Needs you" on the Trello board):
  - Upload the social kit (`brand/social/UPLOAD.md`).
  - T6: tick to have the "no sugar needed" edge case fixed, or comment `no: leave it`.
  - G1: read `COPY.md`.
- **Try it:** https://toondegryse.github.io/floc-nation-site/calculator.html. Check the new look, then pick each beer style and read its guide.
- **Risks:**
  - The morning task still can't use Trello: its instructions and connectors need updating.
  - Manrope must be self-hosted before G3.

## Fri 20 Nov 2026 · Day 0 · PM run (scheduled, started 14:28)

- **Done:** T6a passed review (tester and security), in step with the run you started. The calculator test pass (T6) ran again: everything passes except one small case, its second fail, so it is parked for your call. Tests: 359, 0 fail, 4 todo.
- **Doing:** nothing, waiting on you. The home page waits on G1, and the rest waits on the home page, T6 or G2.
- **Needs you:**
  - T6: if the CO2 target typed is exactly the CO2 already in the beer (for example 0.8614872 at 20 °C), the page shows 0.0 g but not the "No sugar needed" note. The cause is a rounding error inside the computer; the grams are right. Approve to have the builder fix it next run (a one-line change), or answer `no: leave it` to accept it. Either way, G2 (try the calculator on your phone) comes next.
  - The scheduled run still isn't allowed to use connected apps, so it can't read or move the Trello cards. Update the scheduled task to allow the Trello board, or say the board should come back to `BOARD.md`. Until then, answer gates and T6 in a chat with Claude.
  - G0 (preview link) and G1 (read `COPY.md`) are still open.
- **Try it:** nothing new. The calculator link from the morning entry works once G0 is on.
- **Risks:**
  - Manrope still can't be downloaded from the run's cloud setup (checked again: GitHub, Google's font servers and npm are all blocked). It must be self-hosted before G3; the options are in the morning entry.
  - 4 tests are marked "todo": 2 older known gaps, and the 2 new checks for the T6 case, which switch back on once you decide.
  - Two PM runs worked at the same time again; this run merged the other run's Trello move and tests by hand, keeping both.
- **Board updates** (this run couldn't use Trello; applied on the board at 15:09 from a chat with Toon):
  - T6 · Calculator test pass: move to "Needs you", comment "Failed review twice (Fri 20 Nov, tester). Only fail: a target exactly at the residual CO2 misses the no-sugar note. Approve to have it fixed, or `no: leave it`." 9 tests added; the 2 for this case are marked todo.
  - T7 · Phone and accessibility check: comment "Seen in the T6 second run (fallback font, calculator only): no sideways scroll at 360 or 320 px, a logical Tab order, reference case 1 works with the keyboard alone."
  - T9 · Calculator ready for Toon to try: comment "Waits on the T6 decision."

## Fri 20 Nov 2026 · Day 0 · PM run (started by Toon)
- **Done:** T6a: number fields no longer read "0x14" as 20, and long pasted text can't freeze the page. Tester and security both pass. The ticket board moved to Trello: https://trello.com/b/bFug8tRw/floc-nation-website (`BOARD.md` now points there).
- **Doing:** T6 calculator test rerun, being handled by the parallel PM run that started at 14:28.
- **Needs you:** G0 (preview link) and G1 (read `COPY.md`), now as cards in "Needs you" on the Trello board. The morning task's instructions still say "this repo only", and Trello isn't among its connectors. Update both so the morning runs can use the board.
- **Try it:** nothing new (the calculator link works once G0 is on).
- **Risks:** two PM runs were working at the same time today; their board and test changes were merged by hand. Manrope still has to be self-hosted before G3.

## Fri 20 Nov 2026 · Day 0 · PM run

- **Done:** T1 site skeleton and brand styles, T2 priming maths (87 tests), T3 home page copy draft, T4 calculator page. Each passed the tester, and T1, T2 and T4 passed security. G1 raised.
- **Doing:** nothing, the run stopped at its 12-worker limit. Next run: T6a (the calculator reads text like "0x14" as the number 20; small fix in `priming.js`), then rerun T6, then raise G2.
- **Needs you:** G0, turn on the preview link. G1, read `COPY.md` and tick it or write `no:` (five short questions at the end, including whether the Facebook link is right).
- **Try it:** once G0 is on, https://toondegryse.github.io/floc-nation-site/calculator.html on your phone. Enter 20 L, 20 °C, American ales: it should say 123.1 g for the batch and 2.03 g per 330 ml bottle. Pick Wheat beer to see the high-pressure note. The formal G2 try-out follows after T6.
- **Risks:**
  - Manrope can't be downloaded from the run's cloud setup (font sites and the npm registry are blocked), so pages load it from Google Fonts for now. It must be self-hosted before G3: either add the Manrope `.woff2` files (500, 600, 800) and `OFL.txt` to `docs/fonts/`, or allow Claude's cloud runs to download from github.com and raw.githubusercontent.com (Manrope's official source). Steps are at the top of `docs/css/site.css`.
  - 4 tests on `main` fail on purpose. They catch the "0x14" bug and pass once T6a is done.

## Fri 20 Nov 2026 · Day 0

- **Done:** project set up. The brief, the board, the crew and the morning run are in place.
- **Next:** the first PM run starts today. It works through the board until something needs Toon, starting with T1, T2 and T3 side by side.
- **Needs you:** G0, turn on the preview link (see `BOARD.md`).
- **Try it:** nothing to try yet.
- **Risks:** none yet.
