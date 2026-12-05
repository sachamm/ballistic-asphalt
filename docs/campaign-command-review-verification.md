# Complete-request review verification

The [prepared contract](campaign-command-review-contract.md) and fixture were
committed at `8e1be36ac5368552d62f1600997e41c064c2fb7a` before implementation.
Independent engineering and accessibility reviewers approved 71 read cases,
43 UI obligations and twelve asynchronous context cells. Source
`0d561384685c01a0eaa4398bed3e7f1e73c54e86` extends the existing GM inspection
screen with an explicit Command history choice. The synchronous settlement reader
remains compatible. No writer, command admission, adoption or recovery control
is registered; current alpha campaign authority remains unchanged.

The service captures exact raw text and display names before hashing every saved
request. A failed hash returns unsupported captured text without structured
requests or resources. Source review found that falsy promise rejections could
otherwise be mistaken for success. Explicit successful-completion tracking and
eleven regressions cover five falsy rejection values, a hostile rejection object
without inspecting it, and context loss taking precedence over each falsy value.
Captured exports remain distinct from current writer authority or authentication.

There are 86 command-reader, 79 sheet and 44 legacy-reader tests: 209 focused
review checks. The full suite passes 3,145 tests. Source checks pass six JSON /
283 JavaScript modules; installed-core checks compile three templates, and the
external-reference prose check passes 425 files at the implementation commit.
These checks supply no human or screen-reader participation.

## Exact archive and workflow

The final tested source is `78ba45315d437f0243d72c0b33bf7ed2983b6509`.
Its archive runs in Foundry 14.370 world `ba-p0-lab` in the reserved isolated
`complete-plan` runtime,
using Node 24.22.3 and Chromium 159.0.8154.6. All 125 installed files match the
archive, and both clients serve those exact bytes: 250 responses. The actual
clients are the original role-4 active GM and role-1 owner. Two temporary GM
storage Users and two temporary driver Actors provide synthetic records; all are
removed. Requester labels include harmless markup-looking names, rendered as text.
Request hashes are independently recomputed after rebinding fixture identities.
The original encounter stays active and the world stays paused throughout.

The final run contains 105 measured read windows with zero observed User/Actor
mutation hooks or `modifyDocument` requests and unchanged measured fixed flags.
Setup, lifecycle changes, cleanup and three deliberately injected command-flag
updates during held hashing occur outside those windows. Both selected flag
values are compared; choosing one record kind never falls back to the other.
Four paired reload states provide eight individual GM/owner observations of
public delivery. They are not reconnects after every measured window.

The retained legacy workflow covers explicit choices/errors, first-invalid focus,
keyboard selection and awaited native Enter handling, result-heading focus,
stable live-region identity, snapshot downloads, deleted storage, context/base
render races and synthetic render failure. The command workflow additionally
covers pending/settled original revisions, all 64 retained requests and sixteen
missing Actor rows, invalid kinds retained blank across rerender, and complete
128-character request IDs beneath short ordinal disclosure labels.

Seven held-digest cases cover newer success, older falsy rejection, newer focus,
same-control leave/refocus, choice changes, a captured snapshot during a native
flag change, and current falsy rejection. Generation/context guards prevent old
results, failures and downloads from replacing newer state. Unit tests separately
cover game/world/canonical current-GM changes for supported, missing, unsupported
and empty results. Native storage changes preserve an explicitly captured snapshot;
this does not establish writer freshness or authenticated historical origin.

Twenty-six browser downloads have exact suggested filenames and byte hashes.
The eleven settlement cases remain covered. Fifteen command cases include
initial/pending/settled/capacity records, bad hash, future/noncanonical/duplicate
data, empty text, BOM/CRLF, oversize text, valid and lone surrogate cases, a
captured snapshot during change, and falsy verification failure. UTF-8 exports
retain captured encoding; lone surrogates use an exactly recoverable JSON string.
Missing/nontext data offers no download. Command downloads are paced one second
apart in this harness and trace the native action and Blob anchor.

## Layout, focus and visual corrections

Thirty-two cells cover both record kinds, viewport widths 1280/320, app theme
classes dark/light, forced text sizes 14/28px and ordinary/overridden spacing.
Actual viewport and computed font/line/letter/word spacing are asserted. Native
Space opens 224 detail disclosures across the matrix, excluding the separately
opened raw previews. The 224 focused observations cover six settlement controls
and eight command controls per cell, including the two command disclosures.
Layout roots contain two Actor entries: settlement uses the initial record and
commands use one pending request with a 128-character ID. The separate capacity
DOM/order/export probe is not part of these focused layout samples.
All six-pixel focus-ring envelopes fit the recorded clipping ancestors and
viewport, label gaps stay clear, hit-tested sample points remain visible and
major measured targets are at least 44px tall.

The initial command run exposed a real clipping defect: the raw textarea was
346px high inside a 290px inner scrollport. Commit
`489faf8840aaaad01f402ea8aa5b018d50342c78` removes the nested body scrollport so
the window content is the single scroll parent. Its complete replay passed, but
visual inspection found labels fragmented in narrow metadata columns. The final
commit stacks semantic definition pairs below a named 32rem inline-size container.
Narrow-cell label words remain unbroken, labels precede aligned values, and four
additional zero-write probes prove that a 304px app stacks within a 1280px
viewport in both themes and kinds. Across the main matrix, 2,896 label-word
observations are retained; whole-word assertions apply to narrow cells. Six final
narrow/enlarged/spacing screenshots were visually inspected, including both raw
focus rings and command metadata in each theme.

The independent sRGB contrast calculation bounds the opaque installed parchment
texture by component minima/maxima, and the dark alpha surface over arbitrary
underlay components. Across 4,944 normal/focused text samples, the minimum
conservative ratio is 8.248:1. Field boundaries exceed 4.971:1; at least one focus
band exceeds 8.813:1 against bounded surfaces. Twelve additional Review-button
state observations cover resting/hover/active for each kind/theme, with text
above 8.339:1 and borders above 4.753:1.

These are scoped sampled results, not formal AAA certification. Forced font sizes
are not browser zoom; programmatic focus/native keys are not a complete Tab or
screen-reader session. Foundry's core low-resolution notice is recorded and
natively dismissed at 320px; this does not certify the whole application below
its stated minimum. Human UX rounds, actual AT environments, forced colors and
broader gameplay acceptance remain open.

## Diagnostics, cleanup and retained evidence

The first `0d56138` run timed out awaiting one rapid download event after 21
verified downloads. Its cause is unproven; pacing and action/anchor tracing were
added to the harness. The next run completed 24 downloads before exposing the
product clipping defect. Both diagnostics and their exact harness/download copies
remain in the external task runtime. The complete passing `489faf8` run is also
preserved separately before the final typography refinement.

The first `78ba453` replay stopped at an overly strict new assertion that label
and value widths must be identical. Native labels are fit-content while values
are wider. The preserved diagnostic has correct stacking/order and intact words.
Independent review approved checking value width at least label width while
retaining alignment/order/word assertions. The final replay uses unchanged product
source and the corrected harness; no clipping assertion was relaxed.

Both final clients match all twenty original baseline fields exactly, including
full world Setting and User hashes. No Setting bookkeeping exception is needed.
There are zero page errors. Native socket/crypto/download/keyboard wrappers and
observers are restored, apps/probe styles removed and viewport restored. Pause
restoration is unnecessary because pause never changed. Temporary documents are
removed without deleting original records. This is read-only inspection evidence,
not CAS, fencing, private storage, global quiescence or durable recovery.

Artifacts remain under the external reserved task runtime, outside Git. Runtime
ZIP SHA-256: `291e68412f6d56f933b9c9cd27cf0604dd917b545b24882a8f7e91eedbf053df`.
Matching source ZIP: `b9dfae65ccd42d53a2ac1e2673291eea8b0a297d2f0e7d9c6c9fa815e2d7e562`;
all 425 Git files / 447 archive entries match the identified commit.
`campaign-command-review-78ba453-results.json`:
`a27202fa35f3046c9cb3996d774fc61d2296a8ee149764a8417d5c4b06d4257f`.
The contrast report is
`538f883f62da31d26524bad5d88bf4b1b79eb062ba06961eccc1b915cbb395af`.
The raw report includes source and six harness hashes, download hashes, native
measurements, paired states and exact cleanup comparisons. No release is published.
The final evidence copy `command-review-78ba453-final` contains 43 files;
its SHA-256 manifest is
`b66e47913704a6f7262de7d00ea8d015771cda4b3c135855b51aff24da8510e3`.
