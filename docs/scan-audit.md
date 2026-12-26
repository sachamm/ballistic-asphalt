# Scan audit

Issue [#25](https://github.com/sachamm/ballistic-asphalt/issues/25). This page records, for each reference,
whether the copy is complete, how printed page numbers map to PDF pages, and how the numbers this system uses compare
with the printed page. It holds only our own findings. Page images, extracts and the audit scripts stay in the external
library, under `scan-audit/`.

**Method.** Every page of a listed source was rendered and looked at. Printed numbers were read from the page image,
not computed from an offset. "Complete" means the pages run without a gap, repeat or unreadable page, and agree with
the book's own contents or index where it has one. The source PDFs matched their recorded checksums on 2026-12-24.

## Status

| Source | PDF pages | Complete | Printed page numbers |
| --- | --- | --- | --- |
| Classic (2014) | 64 | Yes | Same as the PDF page for 3–63. PDF 1, 2 and 64 have no number. |
| Compendium, second edition (1990) | 114 | Yes | PDF page − 1 for PDF 3–113 (printed 2–112). PDF 2 has no number; 1 and 114 are the covers. |
| 2035 Catalog | 41 | **No: printed p. 40 is missing** | PDF page − 1 for PDF 3–40 (printed 2–39). PDF 2 has no number; 1 and 41 are the covers. |
| 2036 Catalog Update | 42 | Yes | PDF page − 1 for PDF 4–41 (printed 3–40). PDF 2 and 3 have no number; 1 and 42 are the covers. |
| 2038 Catalog Update | 41 | **No: printed p. 40 is missing** | PDF page − 1 for PDF 3–40 (printed 2–39). PDF 2 has no number; 1 and 41 are the covers. |
| 2039 Catalog Update | 42 | Yes | PDF page − 1 for PDF 3–41 (printed 2–40). PDF 2 has no number; 1 and 42 are the covers. |
| Classic rules (1990) | 64 | Yes | Same as the PDF page for 3–63. PDF 1, 2 and 64 have no number. |
| Deluxe Edition (1985) | 68 | Yes | PDF page − 2 for PDF 4–66 (printed 2–64), but PDF 6 (position 4) shows no number. PDF 1–3, 67 and 68 have no number. |
| Dueltrack (1986) | 42 | Yes | PDF page − 1 for PDF 2–41 (printed 1–40), but the map pages PDF 34, 35, 37, 39 and 40 show no number. PDF 1 and 42 are the covers. |
| Sunday Drivers, second edition (1982) | 27 | Rulebook yes; the two map sheets are not in the PDF | PDF page − 1 for PDF 3–25 (printed 2–24). PDF 2 has no number, 26 is a counter sheet, 1 and 27 are the covers. |
| Truck Stop booklet (1983) | 12 | Booklet yes; map, counters and record sheets are not in the PDF | No printed numbers. Each PDF page is a two-page spread. The right half of PDF 1 is the front page, its left half the last page. |
| Combat Showcase | 30 | Yes | Two-page spreads: PDF page *n* holds printed 2*n* − 4 and 2*n* − 3 for PDF 3–29 (printed 2–55). PDF 30 holds printed 56. PDF 1 is the cover, and 2 has no number. |
| Vehicle Guide 1 (1984) | 66 | Yes | PDF page − 1 for PDF 3–65 (printed 2–64). PDF 1, 2 and 66 have no number. |
| Vehicle Guide 2 (1987) | 68 | Yes | PDF page − 2 for PDF 4–66 (printed 2–64). PDF 2 and 67 are blank, 3 has no number, 1 and 68 are the covers. |
| Vehicle Guide 3 (1990) | 25 | **No: 9 pages missing, 3 damaged** | See the note below. |
| Road Atlas 1: The East Coast | 66 | Yes | PDF page − 1 for PDF 3–65 (printed 2–64), but the map on PDF 33 shows no number. PDF 1, 2 and 66 have no number. |
| Road Atlas 2: The West Coast | 66 | Yes | PDF page − 1 for PDF 3–65 (printed 2–64), but the maps on PDF 15 and 16 show no number. PDF 1, 2 and 66 have no number. |
| Road Atlas 3: The South | 66 | Yes | PDF page − 1 for PDF 3–65 (printed 2–64). PDF 1, 2 and 66 have no number. |
| Road Atlas 4: Australia | 66 | Yes | PDF page − 1 for PDF 3–65 (printed 2–64). PDF 1, 2 and 66 have no number. |
| Road Atlas 6: The Free Oil States | 66 | Yes | PDF page − 1 for PDF 3–65 (printed 2–64). PDF 1, 2 and 66 have no number. |
| Catalog from Hell (1992) | 211 | Yes | PDF page − 2 for PDF 6–210 (printed 4–208). PDF 1–5 have no number, and 211 is a publisher advertisement. |

These are all 21 full PDFs in the library. The other 25 sources are publisher previews: samples that can never count as
complete books. They are listed separately below.

### Notes on single sources

- **Classic (2014)** refers to an insert with the Weapon List and tables (pp. 26 and 28), record sheets (p. 52) and
  game maps (p. 5). The PDF does not contain them. The weapon figures themselves are printed on pp. 55–56.
- **Compendium.** The text on p. 10 mentions an insert, and the back cover advertises eight extra pages of charts and
  tables. The reference copy has no separate insert. I could not tell whether those eight pages are the record sheets on
  pp. 100–107.
- **2035 and 2038 Catalogs.** The missing page is the second half of the index in both: each index stops at the letter
  O. No equipment page is missing. The publisher preview of each catalogue includes that page. Its p. 39 matches ours, so
  the preview's p. 40 (PDF 7 in both previews) can be used for the rest of the index.
- **2035 Catalog p. 11** has part of the heavy-duty flamethrower text struck through by hand. Read that entry against
  another source before using it. One line on p. 38 has lost a few letters.
- **Vehicle Guide 3** is a damaged file. Its contents page lists vehicles up to p. 31 and abbreviations on p. 32.
  - Its own page index names 34 PDF pages, but only 25 open. A second PDF reader fails on the same nine.
  - Printed pages 12, 13, 24, 25 and 28–32 are missing.
  - The lower halves of printed pages 11 and 27 are lost, and p. 23 is blank. Those three have no visible number; their
    place comes from the page order.
  - Page map for the readable pages: PDF 4–11 are printed 3–10, PDF 13–21 are printed 14–22, PDF 23 is printed 26.
    These PDF numbers count only the 25 pages that open, in order.
  - A complete copy is still needed ([#24](https://github.com/sachamm/ballistic-asphalt/issues/24)).
- **Dueltrack p. 25** has faded figures in the maximum weight and top speed columns of the oversized gas engine table.
  They can still be read when enlarged. The table gives the large engine a top speed of 100, but the worked example on the
  same page uses 120. The control table on the back cover has dark shaded rows; enlarge it before copying figures.
- **Classic (1990) p. 57** has an unfinished cross-reference, "p. 00", in the book itself.
- **Truck Stop** has no page numbers, so cite its PDF page and section number.

### Publisher previews

Every page of the 25 previews was viewed too. All are legible. Each one holds a few sample pages, plus covers, title or
contents pages in most cases and often a publisher advertisement. Only pages with a printed number are listed here.

| Preview | PDF pages | Printed pages included |
| --- | --- | --- |
| Classic rules | 8 | 3, 4 |
| Deluxe Edition | 12 | 2, 3, 142–144, all from the Compendium packed in that box |
| Compendium | 7 | 2, 3, 142–144 |
| Truck Stop | 6 | None numbered; one rules page with section 5 |
| Crash City | 6 | 2 |
| Dueltrack | 9 | 1, 2, 8, 14 |
| Boat Wars | 6 | 3, 12 |
| Aeroduel | 9 | 2, 12, 44, and an unnumbered record sheet |
| 2035 Catalog | 9 | 2, 25, 39, 40, 32, in that order |
| 2036 Catalog Update | 9 | 3, 26, 39, 40 |
| 2038 Catalog Update | 8 | 2, 23, 39, 40 |
| 2039 Catalog Update | 9 | 2, 9, 30, 39, 40 |
| Vehicle Guide 1 | 3 | 2 |
| Vehicle Guide 2 | 8 | 2, 60–64 |
| Vehicle Guide 3 | 4 | None numbered |
| Combat Showcase | 6 | 2, 7 |
| Road Atlas 1 | 7 | 11, 33, 52 |
| Road Atlas 2 | 7 | 2, 20, 47 |
| Road Atlas 3 | 7 | 2, 21, 44 |
| Road Atlas 4 | 7 | 5, 25, 48 |
| Road Atlas 5 | 7 | 6, 23, 43 |
| Road Atlas 6 | 7 | 16, 26, 45 |
| Road Atlas 7 | 7 | 2, 16, 49 |
| Expansion Set 7 | 4 | None; one map sample |
| Expansion Set 8 | 4 | None; one map sample |

- **The Compendium preview comes from a later printing than the 1990 one used here.** Its copyright line runs to 1998, and its contents
  page runs to an index on p. 142. The 1990 printing ends at p. 112. Page references to one do not fit the other. The later
  printing also lists charts and tables from p. 134, which the 1990 printing does not have as a section.
- **The Deluxe Edition preview** is of a later box that contains the Compendium. It is not a sample of the 1985 rulebook
  in the status table.
- The Vehicle Guide 3 preview has none of the pages missing from our damaged file.

## Numbers compared with the Classic page images

These match the code. Pages 7, 10, 17–19, 21, 27, 28, 31, 34, 35, 49, 55 and 56 were read at full-page size; the others
were read from smaller contact-sheet images.

| Classic page | What was compared |
| --- | --- |
| 7 | Movement chart and ram dice |
| 8–10 | Braking difficulty, control table, crash modifiers |
| 15, 16 | Road conditions, banked curves, falls |
| 17, 18 | Both crash tables: result bands, skid distance, speed and tire loss, fire penalty |
| 19, 21 | Collision damage modifiers, temporary speed table |
| 27, 28 | Range, movement, sustained-fire and specific-target modifiers; cycle, sidecar and trike size modifiers |
| 31 | Fire modifier and burn duration |
| 34, 35 | Grenade direction and distance tables, concussion effects |
| 35, 36 | Grenade prices |
| 40, 41 | Climbing, repair chart |
| 45–47 | Personal gear and hand weapons |
| 48–50 | Bodies, armor, chassis, suspension, power plants, tires |
| 52–54 | Cycles, sidecars, trikes |
| 55, 56 | Vehicle weapons |
| 57–59 | Links and accessories |

### Other sources the repository relies on

| Page | What the repository says | Page image |
| --- | --- | --- |
| Deluxe p. 27 | Its repair chart has the same categories as Classic p. 41 | Agrees. Deluxe adds tractor-trailer and helicopter jobs. |
| Deluxe p. 32 | Portable shop price, weight and space are per case | Agrees |
| Sunday Drivers p. 7 | Damage from jumping out of a building | Agrees |
| Truck Stop PDF 11, section 8 | Damage to a person falling onto or off a vehicle | Agrees |
| Catalog from Hell | Printed page is PDF page − 2 | Agrees |

From the Compendium, only two things the repository relies on were compared: the burst radii on p. 34 and the page
reference for armored hubs (p. 85). Both are right.

## Mismatches

| Page | Difference | Result |
| --- | --- | --- |
| Classic p. 30 | The list of weapons that can make a burning vehicle explode is flamethrowers, flaming oil jets, rockets and missiles, and the anti-tank gun. Our mine layers and vehicle grenade launcher were also marked explosive. | Fixed here. See [rules-sources.md](rules-sources.md#weapons-that-make-a-burning-vehicle-explode). |
| Classic p. 27 | Compacts, subcompacts, and cars fired at from the front or rear are harder to hit. The code applies a size modifier only to cycles, sidecars and trikes. | Ruled on 2026-12-26 and fixed. See [rules-sources.md](rules-sources.md#target-size-issue-293). |
| Classic p. 27 | The worked example adds a cycle's size modifier to a tire shot. The code drops it for shots at a part. | Fixed with it: size counts for shots at a part. |
| Sunday Drivers p. 11 | [rules-sources.md](rules-sources.md) cited it for injuries from falls. The page has none; the collapsing crosswalk is on p. 4. | Citation fixed. |

## Which weapons explode, by edition

The books disagree, so keep each list in its own profile. The system follows Classic (2014).

| Source | Weapons that can make a burning vehicle explode |
| --- | --- |
| Classic (2014) p. 30 | Flamethrowers, flaming oil jets, rockets and missiles, anti-tank gun |
| Deluxe p. 19 | The same, plus the tank gun |
| Dueltrack p. 9 | Also lists mines, the tank gun and incendiary ammunition |
| Catalog from Hell | Marks each weapon separately. The minedroppers on p. 15 and the grenade launcher on p. 18 are not marked. |

## Corrections the catalogues print about each other

Use these when reconciling the catalogues ([#26](https://github.com/sachamm/ballistic-asphalt/issues/26)).

| Earlier entry | Correction |
| --- | --- |
| 2035 p. 6: loaded rocket launcher magazine at $4,000 | 2036 p. 21: $400 |
| 2036 p. 5: targeting laser | 2038 p. 5: targeting and twin lasers hit on 6 |
| 2036 p. 9: flame clouds | 2038 p. 13 replaces the rule |
| Gas and flame-cloud streamers, as first advertised | 2039 p. 12: they can be aimed like other weapons |

The 2036 update also corrects infrared sighting to take one space (p. 11), the laser guidance link to guide a volley
(p. 33), and the wording on wheel loss with active suspension (p. 35). The 2039 update says on its title page that its
rules replace earlier ones.

## The filtered text drops real rules

The information-only copies were filtered by a script. I rebuilt the text of every block it dropped from all 21 full
sources and listed the ones containing rules-like wording. Many are fragments or advertising, but others are rules or
data. **Do not use a filtered copy as proof that a rule or item does not exist. Check the page.**

| Source | Blocks dropped | With rules-like wording | PDF pages they are on |
| --- | --- | --- | --- |
| Classic (2014) | 419 | 45 | 5, 7–9, 11, 12, 14, 17, 19, 20, 23, 24, 27, 28, 36, 47–51, 53, 54, 58, 60, 62, 63 |
| Compendium | 1,057 | 111 | 2–4, 6, 8–11, 13, 14, 16, 17, 19–26, 28, 30, 31, 39, 43, 45, 48, 50, 52, 53, 55–60, 62–70, 73, 74, 76, 80, 86, 87, 89, 91, 92, 94–96, 98, 112 |
| 2035 Catalog | 178 | 5 | 2, 11, 14, 18, 26 |
| 2036 Update | 202 | 15 | 3, 5, 11, 13, 19, 22, 23, 28, 30, 33, 36, 39 |
| 2038 Update | 165 | 13 | 2, 3, 5–7, 10, 13, 14, 19, 27, 29, 38, 41 |
| 2039 Update | 172 | 10 | 4–6, 11, 13, 24–26, 29 |
| Classic (1990) | 428 | 40 | 5, 7–9, 12, 14, 17, 19, 20, 23, 24, 26–28, 36, 47–51, 53, 54, 58, 60, 62, 63 |
| Deluxe | 561 | 56 | 2–4, 8, 10, 11, 19, 30–32, 35–40, 42, 45–50, 52–55, 57, 60–63, 67, 68 |
| Dueltrack | 171 | 14 | 2, 5, 8, 9, 18, 24, 26, 28, 31, 41 |
| Vehicle Guide 1 | 442 | 58 | 5–7, 9, 10, 12–15, 17–20, 22–24, 26, 29, 30, 32–38, 40–42, 46, 47, 54, 57–59, 63 |
| Vehicle Guide 2 | 320 | 22 | 4, 12, 14, 18, 22, 35, 39, 46, 59–61 |
| Vehicle Guide 3 | 228 | 17 | 4, 6–8, 10–13, 15, 19, 21, 23 |
| Sunday Drivers | 151 | 4 | 2, 11, 18 |
| Truck Stop | 56 | 6 | 3, 4, 9, 10, 12 |
| Combat Showcase | 511 | 37 | 3, 4, 8, 10–26, 28 |
| Road Atlas 1 | 965 | 97 | 2–5, 8, 11, 12, 14–16, 18, 19, 22, 24–26, 30–32, 34, 36, 37, 39, 43–46, 48–55, 57–62, 65, 66 |
| Road Atlas 2 | 952 | 69 | 4, 8, 12, 17–20, 22, 24–33, 35–37, 41–46, 49–52, 58, 60, 63, 64 |
| Road Atlas 3 | 938 | 82 | 2, 6, 7, 11, 14, 16–18, 20, 21, 27–32, 36, 38, 39, 41–47, 49–51, 54–56, 59–62, 65 |
| Road Atlas 4 | 1,350 | 121 | 2, 7–9, 13, 16, 18, 19, 21, 27–29, 31, 35, 36, 38, 42–51, 53–56, 58–62, 64–66 |
| Road Atlas 6 | 1,051 | 90 | 3, 5, 7–10, 12, 13, 19, 20, 23, 24, 27, 28, 32, 33, 35, 37–51, 54, 57–59, 61 |
| Catalog from Hell | 1,454 | 31 | 5, 9, 21, 26, 34–36, 43, 49, 52, 57, 63, 71, 95, 100, 109, 126, 148, 149, 208–210 |

For the road atlases most of these are story text, scenarios or figures for the other game system the atlases serve. I
read the dropped wording of the later sources in part, not block by block.

Dropped material includes most of Classic's body, power plant, tire, cycle and trike tables, its turret prices and its
target-speed modifiers; the Compendium's truck, trailer, boat, hovercraft and helicopter tables; and catalogue entries
such as torpedoes, sloped armor, the dual weapon magazine, extra driver controls and extra rotor blades. The word
search can miss a dropped rule that has no number or rules word in it, so these lists are a minimum.

## Not checked

- The individual figures in the 15 later sources, apart from the pages named above. The repository has no data from them
  to compare. Their pages were seen at contact-sheet size, which is enough to find a missing page but not to certify a
  number.
- Whether the maps, counters and sheets sold with Sunday Drivers and Truck Stop exist elsewhere.
- The figures on the publisher previews' sample pages.
- Classic prose rules without a table, unless listed above. The procedure register
  ([classic-register-v2.md](classic-register-v2.md)) covers those page by page.
- Classic skill costs, prestige and other campaign figures.
- Modifiers on p. 27 that the attack code has no input for, such as lampposts, buildings and prone targets.
- Any Compendium or catalogue figure not named above. Their tables were seen while checking for missing pages, but the
  repository has no data from them to compare.
- Whether each kept block was transcribed correctly. The check above covers what the filter dropped, not OCR errors.
