# Scan audit

Issue [#25](https://github.com/sachamm/ballistic-asphalt/issues/25). This page records, for each acquired reference,
whether the scan is complete, how printed page numbers map to PDF pages, and how the numbers this system uses compare
with the printed page. It holds only our own findings. Page images, extracts and the audit scripts stay in the external
library, under `scan-audit/`.

**Method.** Every page of a listed source was rendered and looked at. Printed numbers were read from the page image,
not computed from an offset. "Complete" means the pages run without a gap, repeat or unreadable page, and agree with
the book's own contents or index where it has one. The source PDFs matched their recorded checksums on 2026-12-24.

## Status

| Source | PDF pages | Complete | Printed page numbers |
| --- | --- | --- | --- |
| Classic (2014) | 64 | Yes | Same as the PDF page for 3–63. PDF 1, 2 and 64 have no number. |
| Compendium, second edition (1990 scan) | 114 | Yes | PDF page − 1 for PDF 3–113 (printed 2–112). PDF 2 has no number; 1 and 114 are the covers. |
| 2035 Catalog | 41 | **No: printed p. 40 is missing** | PDF page − 1 for PDF 3–40 (printed 2–39). PDF 2 has no number; 1 and 41 are the covers. |
| 2036 Catalog Update | 42 | Yes | PDF page − 1 for PDF 4–41 (printed 3–40). PDF 2 and 3 have no number; 1 and 42 are the covers. |
| 2038 Catalog Update | 41 | **No: printed p. 40 is missing** | PDF page − 1 for PDF 3–40 (printed 2–39). PDF 2 has no number; 1 and 41 are the covers. |
| 2039 Catalog Update | 42 | Yes | PDF page − 1 for PDF 3–41 (printed 2–40). PDF 2 has no number; 1 and 42 are the covers. |

Not audited yet: Classic rules (1990), Deluxe Edition (1985), Dueltrack, Sunday Drivers, Truck Stop, Combat Showcase,
Vehicle Guides 1–3, Road Atlases 1–4 and 6, and Catalog from Hell. The 25 publisher previews are samples and can never
count as complete books.

### Notes on single sources

- **Classic (2014)** refers to an insert with the Weapon List and tables (pp. 26 and 28), record sheets (p. 52) and
  game maps (p. 5). The PDF does not contain them. The weapon figures themselves are printed on pp. 55–56.
- **Compendium.** The text on p. 10 mentions an insert, and the back cover advertises eight extra pages of charts and
  tables. The scan has no separate insert. I could not tell whether those eight pages are the record sheets on
  pp. 100–107.
- **2035 and 2038 Catalogs.** The missing page is the second half of the index in both: each index stops at the letter
  O. No equipment page is missing.
- **2035 Catalog p. 11** has part of the heavy-duty flamethrower text struck through by hand. Read that entry against
  another source before using it. One line on p. 38 has lost a few letters.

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

From the Compendium, only two things the repository relies on were compared: the burst radii on p. 34 and the page
reference for armored hubs (p. 85). Both are right.

## Mismatches

| Page | Difference | Result |
| --- | --- | --- |
| Classic p. 30 | The list of weapons that can make a burning vehicle explode is flamethrowers, flaming oil jets, rockets and missiles, and the anti-tank gun. Our mine layers and vehicle grenade launcher were also marked explosive. | Fixed here. See [rules-sources.md](rules-sources.md#weapons-that-make-a-burning-vehicle-explode). |
| Classic p. 27 | Compacts, subcompacts, and cars fired at from the front or rear are harder to hit. The code applies a size modifier only to cycles, sidecars and trikes. | Needs a ruling: [#293](https://github.com/sachamm/ballistic-asphalt/issues/293). |
| Classic p. 27 | The worked example adds a cycle's size modifier to a tire shot. The code drops it for shots at a part. | Same issue, #293. |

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

The information-only copies were filtered by a script. I rebuilt the text of every block it dropped from these six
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

Dropped material includes most of Classic's body, power plant, tire, cycle and trike tables, its turret prices and its
target-speed modifiers; the Compendium's truck, trailer, boat, hovercraft and helicopter tables; and catalogue entries
such as torpedoes, sloped armor, the dual weapon magazine, extra driver controls and extra rotor blades. The word
search can miss a dropped rule that has no number or rules word in it, so these lists are a minimum.

## Not checked

- Classic prose rules without a table, unless listed above. The procedure register
  ([classic-register-v2.md](classic-register-v2.md)) covers those page by page.
- Classic skill costs, prestige and other campaign figures.
- Modifiers on p. 27 that the attack code has no input for, such as lampposts, buildings and prone targets.
- Any Compendium or catalogue figure not named above. Their tables were seen while checking for missing pages, but the
  repository has no data from them to compare.
- Whether each kept block was transcribed correctly. The check above covers what the filter dropped, not OCR errors.
