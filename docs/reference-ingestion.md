# Information-only reference copies

Sacha requested local OCR and minimal reference copies containing rules,
statistics and useful reference information, excluding pictures, colour,
advertising, fiction and flavour prose. These are research files outside Git,
not system content or release assets.

## Prepared corpus

- 21 primary references: 19 acquired scans, full publisher Classic (2014) rules,
  and Sacha's supplied Catalog from Hell (1992).
- 25 publisher previews, separately labelled as partial samples.
- 1,463 source PDF pages accounted for in sequential machine records.
- 737 pages recognized locally with Windows' English OCR engine.
- About 2.8 MB of selected plain text from about 629 MB of source PDFs.
- 1,365 primary ingestion chunks and 105 optional preview chunks, each at most
  3,200 characters, carrying source identity, edition note, PDF page, extraction
  method, source checksum and review flags.

All reference material is centralized outside the repository and Foundry runtimes:

`C:\Users\sacha\Projects\references\ballistic-asphalt`

Start with `LIBRARY.html` at that root. It pairs each original PDF with its
information-only text, ingestion chunks and page records. The `ingest/` folder
contains the AI ingestion pack described below. Original acquired scans are in
`third-party/`; supplied files are in `user-provided/`; publisher previews are
at the library root. `classic-2014-originals/` holds the first Classic PDF,
raw extraction and inspection images. `research/book-search/` holds acquisition
research. OCR intermediates and processing scripts also remain within this library.

The library was moved from three task runtime reference folders on December 3,
2026. All 1,382 files matched their pre-move checksums. Active paths in metadata,
indexes, extracted-copy headers and processing scripts were rebased to the new
root; `migration/` retains the historical move record. Original PDF bytes remain
unchanged. Future acquisitions and derived references belong here too.

`full-text/` holds one complete, unfiltered text per owned book for the
[copied-prose check](release-checklist.md#copied-prose-texts). It repeats each page in
several column orders, so it is for matching and not for reading.

Inside `ingest/`, start with `INDEX.html` or `INDEX.txt`. `books/` contains the plain-text primary
copies; `previews/` contains the sample copies. Use `chunks.jsonl` for primary
ingestion or `all-chunks.jsonl` when deliberately including the labelled samples.
`machine/` retains one record for every source page, including pages without
selected mechanical information.

Catalog from Hell has a standalone pair in `books/`:
`uncle-alberts-catalog-from-hell.txt` and
`uncle-alberts-catalog-from-hell.chunks.jsonl`. Its 262 chunks cover selected
equipment, tournament restrictions, jumping/falling, design rules and weapon
summaries. Chunks include printed-page references (PDF page minus two). The
satirical equipment section has an explicit `joke-equipment` profile and review
flag. The readable copy also labels that section. No rules from this book were
implemented as part of preparing the extraction.

`manifest.json` records sources and artifacts. `TOPICS.tsv` provides heading/page
locators. `NUMERIC-PASSAGES.tsv` provides selected numeric passages without
guessing field meanings. `REVIEW.tsv` flags OCR and character issues.
`audit/exclusions.tsv` records removed-block locations and reasons, preserving a
route back to the original without putting discarded prose in the cleaned copies.

## Extraction and quality checks

The six image-only scans received OCR. Vehicle Guide 3's malformed embedded text
layer also received image-based recognition. The four catalogues were re-OCRed
because their embedded text failed readability checks. Additional sparse/image
pages in otherwise searchable PDFs were recognized as needed.

Combat Showcase required splitting page spreads and recognizing each half in
multiple orientations. Chosen rotations and coordinate mappings are retained.
The Classic control-table page has an explicit layout rule to keep its full-width
table separate from the two prose columns below it. Table rows are retained in
monospaced text rather than flattened into guessed numeric records.

153 checks passed: original PDF checksums, all page records, local index links,
preview isolation, unique chunk IDs, chunk-size limits, no pictures/PDFs in the
deliverable folder, and focused checks for table columns, ammunition values,
mounting restrictions, repair categories, vehicle variants and sideways data.
Original PDFs remain unchanged.

All 211 Catalog from Hell pages received fresh OCR. Comparison found missing
values in shaded tables, so the selected copy retains embedded text for its
turret table and rules/design/weapon-summary appendix pages (56 pages), with
fresh OCR retained separately for review. The catalogue uses an edition-specific
text-size filter to separate mechanical paragraphs from larger sales prose,
with explicit exceptions for larger-type specifications. Restriction symbols,
fractions, embedded OCR and fresh OCR remain flagged; the original user's PDF
checksum matches the reserved runtime copy.

**The filter dropped real rules and tables.** The [scan audit](scan-audit.md) lists the affected pages
for every full source. Read the page before concluding that something is absent from a book.

These checks establish structural integrity and selected extraction behavior.
They do not certify every numeral, table association, source page, or filtering
decision. Copies are labelled **machine-cleaned, not verified transcriptions**.
OCR engines do not supply a reliable per-value confidence here; no confidence
scores or corrected rule outcomes are invented. Verify signs, fractions, numbers,
abbreviations and edition conflicts against the source page before implementation.
The originals and internal raw OCR remain available for that review.

Atlas setting descriptions are intentionally filtered heavily. Mixed Classic and
GURPS information retains its source identity; it is not silently applied to the
Classic (2014) profile. A preview is never counted as full-book coverage.

## Local repeatability

The central library retains `extra-sources.json` for user-provided
sources, plus `prepare-ingestion.py`, `ocr-batch.ps1`,
`run-ingestion-ocr.py`, `orient-showcase.py`, `build-ingestion-copies.py`,
`finish-ingestion-pack.py` and `validate-ingestion-pack.py`. The sequence prepares
page records, runs missing OCR, corrects Showcase orientation, builds filtered
copies, builds indexes/chunks, then validates the pack. Existing OCR outputs are
reused. The OCR helper uses process-scoped RemoteSigned, without changing a
persistent PowerShell execution setting.

The scripts use the located Codex Python/Poppler runtime and the installed
Windows OCR languages. Reference paths identify the central external library;
they are not dependencies of the Foundry system. No build step, runtime package,
Foundry world, campaign data or public distribution was changed.
