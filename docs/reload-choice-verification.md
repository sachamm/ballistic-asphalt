# Explicit reload spare choices and focused text scrolling

The installed candidate is `a25a2824f72dd30306de7c9fca71a51e8ecfbb1e`.
This bounded P3 increment uses the isolated `complete-plan` / `ba-p0-lab` world,
Foundry 14.370, Node 24.22.3 and Chromium 159.0.8154.6. It changes UI intent and
replacement behavior, without changing reload mechanics, persisted schemas,
profile, version, compatibility or release channels.

## Choice admission

Every loaded-spare selector now starts with a selectable blank choice. For a
writable control, if its cached document ID disappears, projection clears both value
and cache. The old choice does not return automatically when eligibility returns;
the user chooses again. A surviving choice keeps its ID. This also applies when
only one eligible spare remains or none remain.

Before saving or requesting a reload, the sheet checks its writable/current
control, a nonempty enabled option, payload/selection identity and the current
document list. That list uses the identical extracted display predicate: not
stored, a personal clip/shell, matching weapon profile and positive rounds. This
is UI admission rather than complete service legality. A stale rendered choice
that is now ineligible is cleared locally too. A stale payload differing from a
different valid current choice rejects without discarding that current choice.

The admitted payload remains pinned before asynchronous record saving; a newer
choice is retained for the next action. Eligibility can still change during or
after saving. The existing service remains responsible for command admission;
this increment adds no post-save read-set fence or gameplay recovery guarantee.

Errors belong to weapon IDs, preserve other description associations, reveal and
focus the current selector after rejection, and clear independently on genuine
selector input. Current-request, ownership, connection and visible-association
guards retain notification fallback. Read-only presentation hides local errors.
Retained text, notice IDs, descriptions and invalid state are seeded in initial
markup before Foundry restores part state. Empty notices are hidden. Reload
admission does not impose whole-form required validity on unrelated actions or
record closing.

The focused text-selection snapshot also retains finite internal scroll offsets,
restored after selection. Existing consumed-snapshot and newer-focus behavior
remains. Two focused tests cover offset restoration and newer scrolling during a
held render. Twenty-four reload/lifecycle tests cover admission, correction,
identity loss/return, stale document options, independent rows, pinned payloads,
replacement focus, permission loss, unrelated actions/close and foreign failures.
All 2,089 tests and source, installed-core and external prose checks pass.

## Native comparison

The installed `92011f6` baseline reproduces four substitutions: actual GM/owner ×
selected clip becoming empty/incompatible. Each selector changes from spare 2 to
spare 1; each fixture-canceled reload request carries spare 1. The complete
baseline has eight naming frames and sixteen canceled captures, including its
twelve existing label controls. This establishes UI payload behavior rather than
successful reload execution.

The final candidate again has eight GM/owner setup/encounter naming frames,
with fresh personal reload choices blank. Twenty fixture-canceled captures retain
correct item/clip IDs: twelve existing controls and eight corrected spare choices.
Each has exactly one canceled request, zero fixture Actor/Item update attempts,
zero rolls and unchanged exact fixture Actor, current Scene and encounter sources
within its window. Fire labels are inspected without firing.

Twelve rejection windows cover six cases per actual client: empty, incompatible
and deleted selected clips; a stale rendered option made empty with rendering
suppressed; eligibility returning without rendering or new input; and no eligible
spares. Each has zero requests, update attempts or rolls and unchanged measured
sources. Lost choices remain blank, independent surviving row choices persist,
and genuine correction requests the intended ID. Intentional fixture mutations
occur outside these unchanged windows. Deleted clip fixtures are recreated with
their retained IDs for later cases; this does not establish storage immutability.

## Retained errors, notes and restoration

Eight narrow cells cover GM/owner × light/dark × 14/28-pixel forced text. Each
performs two partial and two full replacement renders with the retained reload
error above focused notes: 32 renders total. At 1280 × 900, the 320-pixel CSS box
has a 310-pixel scrollport. Notes retain focus, selection 3–8 forward, body scroll,
internal scroll of 15 pixels and measured top/height. There is no measured
horizontal overflow. Forty-five pre-insertion HTML observations include seeded
permitted errors/associations; read-only observations contain no local error.

Each cell also focuses a rejected reload selector. Its measured six-pixel focus
envelope fits strictly within the client box and the wrapped explanation is
visible. Both dark large-text screenshots were inspected; the explanation wraps
legibly, while the native blank-option text is truncated. This is a bounded
geometry observation, without a new ninety-case raster/contrast run or full-name
visibility claim.

Two held base renders retain newer notes selection 5–10 backward and internal
scroll of 30 pixels, with unchanged body scroll and focus. Base callback and
HTML-wrapper restoration have recorded comparisons. Horizontal internal offsets
have unit coverage only. An owner-only read-only context disables both selectors
and hides errors before ownership restoration.

The final ordinary regression matrix passes 72 unique cells, 240 partial and 240
full renders, with no recorded errors and its documented restoration checks. The
spare probe reloads both clients and compares original Actors, world Items,
Journals, Scenes, encounter, active/viewed scene, pause, targets, controlled Tokens
and message IDs. Hook/Roll cleanup is source-reviewed in finally blocks followed
by reload, without a separate complete descriptor audit. No probe fixtures remain.
Generated harnesses, records and images remain outside Git.

## Retained diagnostics and artifacts

The first baseline diagnostic observed the substitution but incorrectly expected
the cache to retain the old ID after another render; it remains incomplete. A
second used an invalid fictional storage target and caused loadout validation
errors, with restoration passing. The accepted baseline uses valid empty/profile
changes instead. The first candidate harness also assumed repeated ArrowDown
started from blank; explicit Home/ArrowDown corrects that harness only.

Candidate `de861e8` then demonstrates an actual notes-scroll loss: the body,
selection, focus and notes rectangle remain stable, but internal notes scroll
changes 15 to zero on a partial render. The retained scalar diagnostic supports
the focused-scroll correction. Earlier incomplete records/cleanups and the first
passing final-candidate run remain separately retained; the accepted final run
adds stale-option/return and held-scroll cases.

The candidate runtime has 103 files, ZIP SHA-256
`e0beff4cd3f7a893e8a05f3afcb64a00339fe24288f7f3846179e5e955a08368`.
Matching source has 339 entries / 318 files, SHA-256
`98655c7501e70d038de7060dfb023c4ca8f21267b793b4891ac284468ba62541`.
The accepted probe compares every installed file and 206 served observations.

| External task-runtime artifact | SHA-256 |
| --- | --- |
| `spare-choice-before-92011f6-results.json` | `224d6a558a5be023d9cb57e89d435bc0cf741d29f4fade05153c0c0721c8aa93` |
| `spare-choice-before-92011f6-first-results.json` | `3a40252f3d6e2d81493e57a5e5effbab0837b4b90d2f31dab538be86381f38e8` |
| `spare-choice-before-92011f6-second-results.json` | `0facdad0e30d65c2f6025778272a6c53b02062b0d587d2923195c8dfa1fc269e` |
| `spare-choice-after-de861e8-first-results.json` | `a21d60fc939f1200bfe8896d146c176b4cbb7afa9cc2682d0113e8ab942267e2` |
| `spare-choice-after-de861e8-scroll-results.json` | `6dd54335a3ee4bb1fc36268cc0a0ea3b4109559d0da6a203e0df163b1d137257` |
| `spare-choice-after-a25a282-results.json` | `e8b4501c5794d82f227ef726e585fe2c2426f7ec21c0136d2f93af3ff34f0852` |
| `reload-error-a25a282-0.png` | `3f4bc85c3c0761b77faba9ade02cfcb2bbe24f57d6dd835226ac47b2432abb60` |
| `reload-error-a25a282-1.png` | `a0762a64b2b8f85c8c313bb699cd91bd1e8bde103b0f23ab5534343e41469b3f` |
| `sheet-matrix-a25a282-results.json` | `d67b63d966ccc89d741c7f3297d5081ba91fb5cdffd07a9351310ebbcfe05ffb` |
| `matrix-verification-a25a282.json` | `19aaf6957ec34b50dd850333f85773358188c82e0ae27cefab39106da0953820` |
| `matrix-cleanup-a25a282.json` | `d0adcff3d2804dc1cdbd909f5be79e3e3dcad09c9934e78cdf344fc2cdb70989` |

This does not supply live gameplay outcomes, complete sequential keyboard,
browser zoom, other-browser, human/AT, source-conformance, during-write conflict
or durable recovery evidence. P0/P1/P2/P3 and overall acceptance remain open.
