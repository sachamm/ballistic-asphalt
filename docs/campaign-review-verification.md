# Campaign record review verification

Source `94c93748b5fac22e97962d222f8bd4bbccd93c69` adds the restricted
Campaign record review settings menu. A canonical current GM explicitly chooses
a storage account and namespace. The screen reads declared public records and
downloads the captured text; it imports no writer, initializes no store and
cannot settle, adopt, replay or resume an action. Existing alpha Actor authority
remains active. See the [contract](campaign-review-contract.md).

## Source and native checks

Independent engineering and semantic reviews approved the prepared policy and
source, including corrections for stale exports, asynchronous render failures,
newer focus, unavailable selected accounts and announcement noise. Forty-four
adapter and twenty-six lifecycle tests bring the full suite to 2,717. The fixture
retains forty-two read cases and twenty-four UI obligations; five lifecycle
obligations were added during source review. Source checks pass six JSON / 264
JavaScript files, and installed-core checks compile three templates with escaping
checks. External-reference prose checks pass 395 files at the implementation
commit. These checks do not supply rule-source or human/AT acceptance.

The exact archive runs in the isolated `complete-plan` world on Foundry 14.370,
Node 24.22.3 and Chromium 159.0.8154.6. The actual active GM is role 4; the second
client is the existing role-1 owner. Two temporary GM storage accounts and two
temporary drivers supply original test data. The original encounter remains
active and the world remains paused; inspection requires neither producer
selection nor an inactive encounter. Assistant/nonactive-GM and unpaused-world
cases are unit checks, separate from these native identities.

Forty-eight measured read windows produce zero User/Actor create/update/delete
hooks and zero `modifyDocument` requests, with unchanged measured raw flag values.
Fixture setup, deletion/recreation and deliberate external changes occur outside
those windows. Socket instrumentation is restored. Two paired reload states
(initial/final) give four GM/owner observations of the public store; these are
not reloads after every UI window or raw-text variant. The owner's programmatic
render/review/download calls refuse; underlying public delivery is not secrecy.

The native workflow checks explicit empty choices, persistent associated errors,
first-invalid focus, a retained overlong namespace, actual keyboard selection and
Review-handler completion, result-heading focus, disclosure Space without pause
change, stable live-region identity and one routine typing-status mutation.
Programmatic focus followed by native keys is distinguished from a complete Tab
workflow or an assistive-technology session.

Pending intent shows unchanged funds and an awaiting-settlement label; a settled
record shows its saved receipt/funds. Future, empty, nontext, over-limit and
malicious text remain unchanged. Missing/non-driver nonfirst Actors retain both
store entries with relationship diagnostics. Held native context/base-render
checks preserve drafts, invalidate a changed choice before download, preserve
same-target blur/refocus and retain a deleted storage selection/snapshot. A
synthetic render failure is handled without a retained export or uncaught action
rejection; this is not a real server disconnect or authority-transfer experiment.

Eleven actual browser downloads are saved and byte-checked: initial, pending,
settled, future, empty, BOM/CRLF/non-ASCII, lone-surrogate, oversize and malicious text, a retained
snapshot after external change, and a deleted-account snapshot. UTF-8 files match
the expected UTF-8 encoding of the captured strings, with no added BOM or
line-ending conversion. A lone-surrogate
case downloads a JSON string whose parsed value exactly recovers the original
JavaScript string. The oversize download retains all 262,145 bytes while the
preview is bounded. Missing and nontext values offer no text download.

## Measured layout and contrast

Sixteen cells cover viewport widths 1280/320, app theme classes dark/light,
forced text sizes 14/28px and ordinary/overridden text spacing. Each records and
asserts actual viewport dimensions and computed font/line/letter/word spacing.
Six details across the two Actor entries open with native Space in every cell.
Eighty focused
samples cover storage, namespace, Review, result heading and raw textarea:
six-pixel ring envelopes fit all recorded clipping ancestors and viewport, labels
remain clear and the measured major controls are at least 44px tall. Sampled
interior/ring hit tests and two visually inspected narrow screenshots show no
overlying toast at those points. This is not every pixel or focusable control.

At the 320px viewport the body measures 302 CSS pixels / 292 client pixels.
Foundry's core resolution notice is recorded and natively dismissed before
measurement. Installed core declares a 1366×768 minimum screen and 1024×768
minimum viewport; this workaround does not establish whole-Foundry support at
320px. The original viewport is restored independently during cleanup. Forced
font/spacing tests are not actual browser zoom or OS assistive settings.

The independent contrast calculation uses sRGB relative luminance and measured
opaque field colors. For text on transparent backgrounds it conservatively bounds
the local
512×512 parchment texture by its component minima/maxima (all alpha 255), or the
dark app's 0.9-alpha surface over arbitrary 0–255 underlay components. Recorded
opacity is one and background blending is normal. The texture stays in installed
core; no third-party image is copied into the source repository.

Across 2,144 normal/focused text samples the minimum conservative ratio is
8.248:1. Unfocused field edges exceed 4.971:1 against both field fill and bounded
surface. At least one of the two opaque focus bands exceeds 8.813:1 against the
surface bounds; their mutual ratio is 13.144:1. Six additional Review-button state
observations cover resting, hover and active in both app themes. Their text exceeds
8.339:1 and their borders exceed 4.753:1. These apply to the
sampled initial-root layout and app theme classes, including expanded skills;
pending/settled variants have the separate bounded workflow observations above.
They are not global, all-state or formal WCAG AA/AAA certification, full Tab,
forced-colors, actual browser zoom or human/screen-reader acceptance.

## Cleanup and retained diagnostics

Both clients pass twenty strict original-world comparisons, including complete
delivered User hashes, original Actor/Item/Journal/scene data, full world-Setting
hashes, encounter value, pause, selections/targets/controls and message IDs. All
temporary Users and Actors are removed. No Setting modification-time exception
is needed and no pause restoration is necessary. Independent cleanup releases
held callbacks and restores method/action/socket instrumentation, observer, app,
style and viewport. There are zero page errors. User hashes describe
client-delivered `toObject()` data, not hidden server credential state.

Earlier probes remain separate from this final matrix: the first technical run
had a core notice over its narrow screenshots; expanded palette sampling found
4.09:1 readonly text and weak dark field boundaries; raw-text focus testing then
stopped at a two-pixel label gap; expanded text sampling found pale light-theme
definition-list colors. All original-world cleanup scopes passed. The scoped
field palette, raw-label grid and definition-list inheritance fixes have final
archive evidence above. The first and intermediate artifacts are retained rather
than replacing their observations with the passing result.

## Identified artifacts

All 117 installed files and 234 served responses match the runtime ZIP. The
matching source has 417 entries / 395 files, all checked against Git.

| Artifact | SHA-256 |
| --- | --- |
| Runtime ZIP | `50325865e0a1665ec51b8f80c6cec891932e76a750704afa4b261be224e85e33` |
| Matching source ZIP | `3c13e21321fb0d5d7fb85c7f2b423372c98e173f74e712a44a8f7970827a9e34` |
| Read service | `95c9e2dc70a40ec6affed15e4c3a47ae460350f5d616a87fdd87ca3d9d9f3502` |
| Review application | `952d15aedeeac8da72c5006a1f788e61351f544f7d7d54f792d2bac824315cd1` |
| Template | `261a378e9fddd34eac220bec98c03340be5a4f44ae4bb335e07d3e674e77f463` |
| Stylesheet | `b92aaa4d0135322fa2ca621026284babf1198a191b79192fbdad1b38c2c7fca2` |
| Prepared fixture | `eb5ad4a15e0317a46d803e4477ec13be6a3f8fd5c7ee04ea67f3d3f2295431c4` |
| `campaign-review-native.cjs` | `ef452b737589b9af69ca3f1688d3211c2a7e67a9dfb089ef5198234384e06069` |
| `campaign-review-workflow.cjs` | `d8636b84fa2cf6a8a0ebd06bf01256b8b84e4318b619a1024c62a5e89b5b9c54` |
| `campaign-review-layout.cjs` | `4172d3e43c1f59c84be3525a8e66b8cfa8ebd8980ff03b44dbaeb7332eeaffc1` |
| `campaign-review-races.cjs` | `6351f4509aa32718220328e85f165ea61f53bda3eb20dedc9951f2d84a4fc2b7` |
| `campaign-review-94c9374-results.json` | `56c212167a825634851e6960220c6561c05d88a04b753798fe92cb278b64d1c2` |
| `campaign-review-94c9374-contrast.json` | `66ff71601b0301b218d733a866cf581d15924c8b5d05b33de578ee01450853ac` |
| Contrast calculation script | `927c12f6cda012ce23df268d0daba1533dcae2858ebc3db8830abcc0df228678` |
| First native diagnostic | `5143d731effb2eeeea1dd77f5c459334ada3bf95812eb589eb78b6210d3a8fd9` |
| Initial palette diagnostic | `b23bea45333e1eb5799a2645a8b45edbb81ce68b1e76fe1e0b8a61a25320f489` |
| Raw-focus diagnostic | `1ad37aa2a6089285dfca38cae62dd8b2760aeb811803078d2ccc2a40e7aea17b` |
| Semantic-text diagnostic | `15cd2b98594c0b1013e3edf10bd2daa185886ae00f78ba1263193752075268e3` |

Native scripts, raw records, screenshots and downloaded synthetic text remain in
the external task runtime. Privacy, trusted adoption/history, authentic command
admission, complete writer/reader routing, safe handoff/fencing, durable recovery,
archive/conversion and human/AT gates remain open. Source inventory classifications
and null coverage denominators are unchanged.
