# Floc Nation website · project brief

Owner: Toon. Started: Fri 20 Nov 2026. Run by: the PM agent (`.claude/agents/pm.md`), once every morning.

## Why

Floc Nation needs a home base on the web: one place the social accounts point to, so it looks established rather than brand new. The priming-sugar calculator gives brewers a reason to visit and tells the story the dextrose dispenser solves: measuring priming sugar by hand is fiddly.

## Outcomes

1. **Home page.** It says what Floc Nation is, shows the three ventures and links to the flocnationbrew accounts.
2. **Priming-sugar calculator.** The brewer enters beer volume, bottle size, beer style (or a target CO2 level) and the highest temperature the beer reached after fermentation. The page shows grams of sugar for the whole batch and per bottle. The numbers match the reference formula below.
3. **On brand, works on a phone.** It looks like the Floc Nation logo and colours, and works on a 360 px wide phone screen.

## Done means

- All three outcomes are met and Toon has signed off gates G1, G2 and G3.
- Every calculator test passes and the security review says pass.
- The site is live at the preview link with `noindex` removed.

## Gates (only Toon approves these)

| Gate | What Toon does |
|---|---|
| G0 | Turns on the preview link (one-time GitHub setting) |
| G1 | Signs off the home page copy |
| G2 | Tries the calculator on his phone and signs it off |
| G3 | Says "go public": the PM removes `noindex` |

The PM never approves a gate itself. Gates are cards in the "Needs you" list on the Trello board (https://trello.com/b/bFug8tRw/floc-nation-website). Toon approves by ticking the card's complete checkbox (or dragging it to Done), sends it back with a comment that starts with `no: <reason>`, or tells Claude in a chat and Claude marks it for him.

## Security and privacy

- **Least access.** Runs touch this repo and the project's Trello board only. They never use Toon's other connected apps or other Trello boards, and never post, publish or message anything outside these two.
- **Nothing personal.** No personal names, addresses, phone numbers or email addresses on the site.
- **Visitors aren't tracked.** No analytics, cookies, forms or outside code. The font is self-hosted before go-live.
- **No secrets** anywhere in the repo.
- The full checklist is in `.claude/agents/security.md`. Security must pass before T10 and before G3.

## Added by Toon (Fri 20 Nov 2026)

- The site's logo and colours must match the "three hops" badge used on the social channels (see Brand in `CLAUDE.md`). The copper bottle-cap logo is retired.
- The calculator shows a short guide for each beer style in the style menu: the usual CO2 range and practical advice.
- A social profile kit in the same identity for Instagram, YouTube, Facebook and TikTok: profile picture, banners where a channel has one, and matching bios. Toon uploads it to the channels himself.
- The site is Thai and English. English first on the preview; at go-live all communication is Thai first. A native speaker Toon knows checks the Thai before it ships.

## Added by Toon (Sun 29 Nov 2026)

These ship before go-live: G3 waits on them.

- **Fixes library.** Four to six short pieces on real home-brewing problems and how they get fixed (for example gushing bottles, flat beer, fermenting in Bangkok heat, cloudy beer), in English and Thai, linking to the calculators where they help. Toon signs off the English copy at gate **G4** (the PM raises it when T24 is done), the same way as G1.
- **ABV calculator.** A second tool. The brewer enters the starting and final gravity readings, and optionally the temperature the sample was read at. The page shows ABV and apparent attenuation. Reference below.
- **Calculator extras.** A link that keeps the priming calculator's settings, to bookmark or share (the settings live in the address only: nothing is stored or tracked), a printable bottling card, and the site working offline once it has been visited.
- **Dextrose dispenser page.** A build log for the dispenser: the problem it solves, how it works, where it's at. Toon supplies the notes and photos at gate **G5**. Photos show no faces or house details and carry no location data.
- A branded "page not found" page in both languages (part of T10).

### ABV reference

- ABV % = `(OG − FG) × 131.25` (the standard formula most homebrew calculators show by default)
- Apparent attenuation % = `(OG − FG) ÷ (OG − 1) × 100`
- Temperature correction (optional; the hydrometer is calibrated at 20 °C unless the brewer changes it). Temperatures in °F: `corrected = reading × k(sample) ÷ k(calibration)`, where `k(F) = 1.00130346 − 0.000134722124·F + 0.00000204052596·F² − 0.00000000232820948·F³`
- Each reading has its own sample temperature, because OG is read on brew day and FG weeks later. The page asks for both; each one is optional.
- Readings are specific gravity, written like 1.050. A final gravity above the starting gravity is a clear inline error. Equal readings give 0 %.

Reference cases (the tester checks ABV to ±0.05, attenuation to ±0.1 and corrected gravity to ±0.0005):

| OG | FG | Read at | Hydrometer | Corrected OG / FG | ABV % | Attenuation % |
|---|---|---|---|---|---|---|
| 1.050 | 1.010 | 20 °C | 20 °C | 1.0500 / 1.0100 | 5.25 | 80.0 |
| 1.065 | 1.012 | 20 °C | 20 °C | 1.0650 / 1.0120 | 6.96 | 81.5 |
| 1.080 | 1.016 | 20 °C | 20 °C | 1.0800 / 1.0160 | 8.40 | 80.0 |
| 1.050 | 1.010 | 30 °C | 20 °C | 1.0526 / 1.0125 | 5.26 | 76.2 |
| 1.060 | 1.012 | 15.6 °C | 20 °C | 1.0592 / 1.0112 | 6.30 | 81.1 |
| 1.050 | 1.010 | OG at 30 °C, FG at 20 °C | 20 °C | 1.0526 / 1.0100 | 5.59 | 81.0 |

## Out of scope for v1

- Shop, payments, sign-up forms, newsletters or any form that collects data.
- Analytics or tracking of any kind.
- Our own domain name (decided after G3).

## Calculator reference

Use these formulas so results match the calculators brewers already use.

- Temperature in °F: `F = C × 9/5 + 32`
- CO2 already in the beer: `residual = 3.0378 − 0.050062·F + 0.00026555·F²`
- Sugar for the batch, in grams: `(target − residual) × litres × factor`
  - Dextrose (corn sugar): factor 4.0
  - Table sugar: factor 3.82
- Per bottle: `batch grams × bottle litres ÷ batch litres`

Reference cases (dextrose; the tester checks these to ±0.5 g):

| Litres | Highest °C | Target vols | Residual | Batch g | Per 330 ml |
|---|---|---|---|---|---|
| 20 | 20 | 2.4 | 0.861 | 123.1 | 2.03 |
| 10 | 25 | 2.6 | 0.757 | 73.7 | 2.43 |
| 23 | 30 | 3.5 | 0.696 | 257.9 | 3.70 |

Style presets (target CO2 volumes; the target stays editable):

| Style | Range | Default |
|---|---|---|
| British ales | 1.5–2.0 | 1.8 |
| Stout and porter | 1.8–2.3 | 2.0 |
| American ales and IPA | 2.2–2.7 | 2.4 |
| Lager and pilsner | 2.4–2.6 | 2.5 |
| Wheat beer | 3.3–4.5 | 3.5 |
| Custom | any | — |

Bottle sizes: 330 ml (default), 500 ml, 620 ml, 640 ml, custom.

Safety notes the page must show:

- Above 3.0 volumes: "Use bottles rated for high pressure."
- If the target is below the residual CO2: "No sugar needed: the beer already holds this much CO2."
- Temperature outside 0–40 °C, or volume of 0 or less: a clear inline error, no result.

## Open questions (the PM raises these in "Needs you" on the board when they block work)

- Names for the three ventures. Until Toon decides, the copy uses plain names: Automation, Merch and Brew days.
- Exact link for the Facebook page.
- At G3: the preview link and the repo show Toon's personal GitHub name. Decide whether to go live on Floc Nation's own domain instead.
