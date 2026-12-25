# Source coverage ledger

The working ledger is outside Git in the centralized reference library:

`C:\Users\sacha\Projects\references\ballistic-asphalt\coverage\INDEX.html`

The library's `LIBRARY.html` links to it. `ledger.json` tracks 46 full-reference
candidates and partial previews, all 1,463 PDF pages, ten remaining matching-book
acquisition gaps and narrowly scoped Classic implementation records. Original
PDFs, information copies and machine page records are linked locally. The ledger
and its maintenance scripts remain with the external references.

Publication status starts as `unreviewed`. Individual section records use
`unreviewed`, `duplicate`, `implemented`, `awaiting mechanics`, or `excluded`.
Record a reason for duplicates/exclusions, the compared edition for duplicates,
and source pages, implementation and behavioral checks for implemented sections.
An implemented section describes its exact supported scope; it does not mark the
surrounding page, chapter or entire publication complete.

Each page has separate printed-page mapping, completeness, numeric and filtering
review fields. Initial page reviews remain unreviewed. The initial validation
checks the original SHA-256 and uninterrupted machine page sequence for every
source; those 92 checks do not establish legible scans, correct OCR, full physical
book coverage or verified numeric data. Previews retain their separate identity.

The external `ingestion-work/build-coverage-ledger.py` refreshes source metadata
and the index while preserving existing review records. Source changes fail
checksum validation instead of silently carrying reviews onto different bytes.
The [scan audit](scan-audit.md) summarizes the page maps, completeness and mismatches found so far.
Add subsequent section/page findings to the ledger and record implemented rules
in [rules-sources.md](rules-sources.md). Use [the acquisition checklist](third-party-references.md)
for books whose full references remain unavailable.
