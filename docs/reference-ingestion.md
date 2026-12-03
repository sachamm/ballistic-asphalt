# Information-only reference copies

Sacha requested local OCR and minimal reference copies containing rules,
statistics and useful reference information, excluding pictures, colour,
advertising, fiction and flavour prose. These are research files outside Git,
not system content or release assets.

## Prepared corpus

- 20 primary references: 19 acquired scans plus the full publisher Classic (2014) rules.
- 25 publisher previews, separately labelled as partial samples.
- 1,252 source PDF pages accounted for in sequential machine records.
- 526 pages recognized locally with Windows' English OCR engine.
- About 2.2 MB of selected plain text from about 483 MB of source PDFs.
- 1,103 primary ingestion chunks and 105 optional preview chunks, each at most
  3,200 characters, carrying source identity, edition note, PDF page, extraction
  method, source checksum and review flags.

All outputs are under:

`C:\Users\sacha\Projects\runtime\foundry\development\ballistic-asphalt\classic-sourcebook-todo\reference\ingest`

Start with `INDEX.html` or `INDEX.txt`. `books/` contains the plain-text primary
copies; `previews/` contains the sample copies. Use `chunks.jsonl` for primary
ingestion or `all-chunks.jsonl` when deliberately including the labelled samples.
`machine/` retains one record for every source page, including pages without
selected mechanical information.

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

138 checks passed: original PDF checksums, all page records, local index links,
preview isolation, unique chunk IDs, chunk-size limits, no pictures/PDFs in the
deliverable folder, and focused checks for table columns, ammunition values,
mounting restrictions, repair categories, vehicle variants and sideways data.
Original PDFs remain unchanged.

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

The runtime reference folder retains `prepare-ingestion.py`, `ocr-batch.ps1`,
`run-ingestion-ocr.py`, `orient-showcase.py`, `build-ingestion-copies.py`,
`finish-ingestion-pack.py` and `validate-ingestion-pack.py`. The sequence prepares
page records, runs missing OCR, corrects Showcase orientation, builds filtered
copies, builds indexes/chunks, then validates the pack. Existing OCR outputs are
reused. The OCR helper uses process-scoped RemoteSigned, without changing a
persistent PowerShell execution setting.

The scripts use the located Codex Python/Poppler runtime and the installed
Windows OCR languages. Paths identify this task's reserved reference folder;
they are not dependencies of the Foundry system. No build step, runtime package,
Foundry world, campaign data or public distribution was changed.
