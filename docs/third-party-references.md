# Reference editions

The rules follow these publications, all published by Steve Jackson Games. This page
records which edition each one is, so that page references can be checked against the
right printing. Reference copies are kept [outside the repository](reference-ingestion.md).
The [digital editions index](digital-editions.md) links the publisher's own listings.

## Editions referred to

PDF page counts include covers, reference pages and sometimes two-page spreads, so they
are not necessarily the printed page counts. The [scan audit](scan-audit.md) maps PDF
pages to printed pages.

| Publication | Edition | PDF pages |
| --- | --- | --- |
| Car Wars Classic | 2014 | 64 |
| Classic rules | Fourth Edition, 1990 | 64 |
| Car Wars Compendium | Second edition, 1990 | 114 |
| Car Wars Deluxe Edition | 1985 | 68 |
| Sunday Drivers | Second edition, 1982 | 27 |
| Truck Stop booklet | 1983 | 12 |
| Dueltrack, including Chassis & Crossbow | 1986 | 42 |
| Uncle Albert's 2035 Catalog | 1985 | 41 |
| Uncle Albert's 2036 Catalog Update | 1986 | 42 |
| Uncle Albert's 2038 Catalog Update | 1988 | 41 |
| Uncle Albert's 2039 Catalog Update | 1989 | 42 |
| Uncle Albert's Catalog from Hell | 1992 | 211 |
| Car Wars Combat Showcase | | 30 |
| The AADA Vehicle Guide, volume 1 | 1984 | 66 |
| The AADA Vehicle Guide, volume 2 | 1987 | 68 |
| The AADA Vehicle Guide, volume 3 | 1990 | 25 |
| AADA Road Atlas 1: The East Coast | | 66 |
| AADA Road Atlas 2: The West Coast | | 66 |
| AADA Road Atlas 3: The South | | 66 |
| AADA Road Atlas 4: Australia | | 66 |
| AADA Road Atlas 6: The Free Oil States | | 66 |

## Edition notes

- The 2035 and 2038 catalogue copies each lack printed p. 40, the second half of the index.
- The 1990 rules are Classic's Fourth Edition, not an original Pocket Box printing.
  The supported profiles are Deluxe Edition (1985), the default for new worlds,
  and Classic (2014).
- The Compendium is the **second edition**: its cover says so. It has copyright
  dates 1989 and 1990, ISBN 1-55634-145-8 and a number line beginning at 3. The current
  publisher preview is a later, longer printing with copyright dates through 1998.
- The Deluxe Edition's cover and credits carry copyright dates through 1985. Its initial
  reference pages shift PDF-to-printed pagination.
- Sunday Drivers is Crash City under its earlier name. The publisher's Crash City preview
  has the same title page apart from the title and trademark notice, the same edition and
  contents list, and a p. 2 that still calls the game Sunday Drivers. The other pages of
  Crash City have not been compared.
- Dueltrack is the 1986 rules supplement, not the adventure gamebook with a similar name.
- Truck Stop contains two-page spreads. The Vehicle Guide 3 copy is incomplete: nine pages
  are missing and three are damaged or blank.

## Titles without a full reference

"Preview" means the publisher's free sample of a few pages, which never counts as the book.
Checked December 25, 2026; acquisition scope updated December 31, 2026 ([#24](https://github.com/sachamm/ballistic-asphalt/issues/24)).

| Title | Reference | Need |
| --- | --- | --- |
| Aeroduel | Preview, 9 PDF pages | **First.** No other title here has its construction and movement rules for airplanes, airships, autogyros and gliders. Catalog from Hell covers only equipment, and the Compendium covers only helicopters. |
| Boat Wars, second edition | Preview, 6 PDF pages | High. The Compendium already has boat, hovercraft and aquabike rules, but a text search found no sharks, which Boat Wars covers under sea life. Needed to compare the two. |
| AADA Vehicle Guide 3 | 25 of 34 PDF pages | High. The whole book is needed for its vehicle designs. |
| Best of ADQ, volume 1 | None | Medium. The publisher says it draws on ADQ volume 1, Space Gamer 45 and Deluxe. |
| Road Atlas 5: The Midwest | Preview, 7 PDF pages | Medium. Fortress-town section and mini-scenarios; the rest is mostly setting and GURPS. |
| Road Atlas 7: Mountain West | Preview, 7 PDF pages | Medium. Mini-scenarios; the rest is mostly setting and GURPS. |
| Expansion Set 7: Off-Road Duelling | Preview, 4 PDF pages | Can wait. Maps, counters and scenarios; Deluxe and the Compendium have the off-road rules. |
| Expansion Set 8: Chopper Challenge | Preview, 4 PDF pages | Can wait. Maps, counters and scenarios; Deluxe and the Compendium have the helicopter rules. |

The publisher sells PDFs of every title above except the Best of ADQ, volume 1 (print only).

### Dropped from acquisition scope

Sacha explicitly dropped these three titles from acquisition scope on December 31, 2026 ([#24](https://github.com/sachamm/ballistic-asphalt/issues/24)).

| Title | Existing reference or replacement | Reason |
| --- | --- | --- |
| Crash City, second edition | Full *Sunday Drivers* rulebook (2nd ed., 1982) and a 6-page publisher preview of *Crash City* | *Sunday Drivers* covers the rules. Only the maps appear to differ. |
| Compendium, first edition (1989) | Full *Car Wars Compendium*, second edition (1990) | The second edition supersedes the first. |
| Original Pocket Box rules (1981) | Full Fourth Edition (1990) and *Classic* (2014) | Both editions supersede the original rules for implementation. |

The publisher does not sell PDFs of the first-edition Compendium or the original
Pocket Box rules. Its current Classic PDF is the 1990 Fourth Edition.

## Implementation use

Use these as references for independently written mechanics and neutral data,
recording exact editions, printed/PDF page mappings, errata and behavioral checks.
Having a reference does not mean implementation, data clearance or a completed catalogue
audit. Publisher prose, art, scans and stock compositions stay out of Git and
releases. See [rules provenance](rules-sources.md) and [the active TODO list](todo.md).
Link a book only to the publisher's own site; `check.mjs` refuses other links to book files.
