# Native movement constraint admission

The installed candidate is `df14726a2452ca070f4d0722fa28412d2c6f1fe5`.
This bounded P0 increment rejects ordinary movement when Foundry's native API
would constrain its endpoint. It uses the isolated `complete-plan` / `ba-p0-lab`
runtime, Foundry 14.370, Node 24.22.3 and Chromium 159.0.8154.6. No game-rule
formula, persisted schema, profile, version or release channel changes.

## Deliberately limited native context

The first guard requires the Token rendered in the current ready scene, the
standard placeable class and unchanged instance implementations of four queried
movement methods. It admits the standard measured, nonteleporting `walk` action
with movement-wall restrictions and no custom terrain derivation. It checks
integer source/target positions, finite dimensions, native shape membership and
a valid existing scene-level identity.

At this candidate, every native Region is excluded, including hidden or inert
Regions. The [subsequent inert-Region increment](inert-regions-verification.md)
relaxes that policy for checked annotations. Native
recorded history, a started core combat involving this Token,
paused/ongoing/pending movement and
unsupported Token/action configuration also reject. These are new compatibility
restrictions, not claims that all previous contexts are unchanged. Existing
system Drawing hazards remain separate. Region/history/continuation support
requires further work; no native terrain/cost-feature support follows here.

The query builds fresh origin/destination copies using all eight native position
fields and the prepared movement action. It models the single straight chord
inferred by the existing default API update, not the system's sampled bend or
swerve trace. Rotation remains under the separate scalar guard; API auto-rotation
is not enabled. Public terrain-path and constraint calls use `preview:false`, an
origin history bridge with zero cost and default measurement options. A constraint,
malformed result, extra segment or changed origin/destination/action rejects.
Movement is never silently shortened or charged as a partial path.

This runs during preparation, again before initial handling refresh, at Preview
consumption and immediately before the final ordinary allowance write. The
installed native methods calculate paths without document updates in the tested
stock context. They still invoke configurable providers. Instance overrides are
checked, but pre-existing global prototype/configuration/callback changes are
not authenticated or sandboxed. This is not a general plugin purity guarantee.

Foundry performs private Region checkpoint splitting before these public calls.
Excluding Regions avoids claiming that the query implements that private stage.
Bounds use native movement-origin containment, not full vehicle-footprint
containment. Native hooks, operation processing, server validation and the await
after the Actor allowance update can still change or veto movement. The guard
does not supply atomicity, rollback, during-write fencing or full native parity.

## Source checks

Forty-seven focused adapter tests cover exact chord/options/copies, context and
normalization rejection, malformed/changed native results, exceptions, initial
zero-effect refusal, constraints after handling refresh, a fresh final-consumer
check, Preview refusal and healthy outcomes. Test doubles explicitly supply
native-shaped placeables, Region counts and levels; they are not native or rule
oracles. The saved-geometry regression now retains a full source DTO. All 2,136
tests and required source, installed-core and external prose checks pass.

Independent engineering and native-motion reviewers checked the installed
workflow and identified level membership, shape/integer source admission,
Region-collection shape and returned-origin gaps before packaging. The corrected
source retains the intended four checkpoints. Its API query does not modify
the pure planner, normalize unsupported data into success or bypass walls/costs.

## Native before/after and later checks

The `a25a282` baseline has six actual request-pipeline cases: GM/owner × clear,
wall and bounds. A clear planned Y=400 saves 400. At a wall it saves 421; an
out-of-bounds planned Y=-100 stays at zero. Both constrained requests report
complete and spend one inch. Public observations flag those constraints without
changing fixture sources. These are application/native-boundary observations,
not new source-derived movement rules.

The candidate has eight cases: the same three contexts plus an inert native
Region per actual GM/owner. Baselines record/assert the known users, GM status,
roles 4/1, disposable world and core version. Both clear requests preserve the
planned endpoint and spend one inch. Six initial refusals report failed with
zero Actor/Item/Token/Setting update attempts, no rolls and exact fixture Actor,
Scene and encounter sources unchanged. Chat request/status writes remain expected.
The inert Region's public path is unconstrained; rejection is deliberately the
unsupported-context policy rather than a false wall/cost observation.

Eight direct Preview API windows cover the same contexts. Two create a ready
graphic, then remove it; six reject without a graphic. All retain exact measured
sources with zero target-update attempts or rolls. This is browser API evidence,
not a new full keyboard workflow.

Two further actual requests introduce a wall after an acknowledged handling
refresh. Each retains exactly one prior derived Actor update, then refuses
allowance/Token/encounter effects. The snapshot immediately after wall creation
matches the final snapshot. These are real awaited refresh changes, distinct
from unit-only final-consumer injection and from a post-allowance write race.

Two consecutive-request sequences retain native completed state and empty
recorded history: each client's first/second move saves Y=400/300 and spends
one/two inches. Their recorded update arrays are cumulative within each sequence;
they are not independent fresh-write windows. The injected Actor update callback
has an explicit restoration comparison.

The established movement-sheet/scalar regression also reruns against this archive:
23 input guards, eight accepted owner controls, five held handlers, four exact
position cases, two contact-boundary cases, the projected oil control, 24 error
renders and 48 retained-note renders pass. Existing conditional game outcomes in
that characterization harness are not promoted to independent rules oracles.

## Fresh performance evidence

The clean identified source/archive uses the existing opt-in benchmark: actual
GM/owner, 12 vehicles/100 known Drawing hazards and 48/400 stress, 1280 × 900,
20 unmeasured warm-ups and 200 raw samples per operation/mode. There are 5,600
samples total. The reference computer reports an Intel i7-14700KF, 28 logical
CPUs, 34,117,865,472 bytes RAM and Windows 10.0.26300. Full-preview CPU timing now
includes the added native query work. It excludes completed GPU display and
network latency; pure planner stages do not include those native calls.

| Fixture | Pure plan p95 | Pure preview result p95 | Full Preview CPU p95 | Gather p95 | Graphic submission p95 |
| --- | --- | --- | --- | --- | --- |
| 12 / 100 | 3.2 ms | 3.1 ms | 6.1 ms | 1.0 ms | 0.1 ms |
| 48 / 400 | 12.0 ms | 12.4 ms | 22.1 ms | 1.9 ms | 0.1 ms |

Each value is the worst p95 across tested audiences/modes, rounded to a tenth.
Raw p50/p95 and nearest-rank samples remain retained. Pure stages remain below
the proposed 50 ms budget for this public alpha fixture. No isolated native-query
cost or speedup is derived by subtracting independent samples. The GM/owner
normalized inputs agree within each fixture; all four observed plans retain
SHA-256 `094251e49b14bd6fc8b1bb5bad1008c9c441101e7604d1d9997f2209293c24a4`.
The benchmark checks 416 served-file observations and its source/fixture/harness
hashes, observer rejection, input immutability and scoped restoration. Errors
and cleanup error arrays are empty. Older timings retain their original sources.

## Restoration and retained diagnostics

The native probe restores/reloads both clients and compares seventeen captured
fields: actual identity/role/build, Actors, world Items, Journals, Scene IDs,
all original embedded Tokens/Walls/Regions/Drawings, encounter, active/viewed
scene, pause, targets, controlled Tokens and message IDs. This is not a complete
original Scene metadata comparison. Hook/Roll removal is source-reviewed cleanup
followed by reload, without a separate complete descriptor audit. The native
probe drains fixture chat animations before deleting messages. Other regression
and benchmark restoration checks retain their separately recorded scopes.

An initial extended harness expected a dotted key in a native hook patch, which
Foundry expands under `system`; its incomplete run/restoration remain retained.
Independent artifact review then caught a builder replacement affecting encounter
history instead of only the standalone constraint query. That completed run
contains spread URL-string characters in fixture history and a stray measurement
field. It is superseded diagnostic evidence. The corrected accepted run retains
ordinary encounter history, uses the exact intended query seam, and adds explicit
role/world assertions. No production-source correction was needed for either
harness problem. Basic and pre-role passes are separately retained.

## Identified artifacts

The 104-file runtime ZIP SHA-256 is
`c63cf2d634e6ab6687f550c09440897793797a51261256a24a3196d4af017322`.
Matching source has 342 entries / 321 files, SHA-256
`4f8ec20af897d74f1790ce59541a809c61920efb924b9c2e2904b87906774ca4`.
The native probe checks every installed file and 208 served observations.

The later quick-start compatibility paragraph is a documentation followup. It
was not in this measured ZIP and changes one notice in a future runtime package;
the executable source verified here remains the identified candidate above.

| External/generated artifact | SHA-256 |
| --- | --- |
| `native-path-boundary-a25a282-results.json` | `7e2adcc581ac1ae487dd8ad07aafac7b1ef8ed4b2f2aee926068e655173cb980` |
| `native-path-admission-df14726-results.json` | `229961ceb2eaddb6b588357534404bbe2a5bffbcb76d184e9372af23a2ec6b37` |
| `native-path-admission-df14726-first-extra-results.json` | `b963b151926b498f9277d9968fe93a7d26fc750fc75a41f495b2b506b2fc5ac0` |
| `native-path-admission-df14726-malformed-fixture-results.json` | `c2da20cde37bd21ba6bffc8877a5c6b5440a7e99c41806a6f6e64aa5789d5b75` |
| `token-position-live-after-df14726-results.json` | `2080bab2af2b8832232ac2fd152c81934780394a43c44cd412f87568e34875ec` |
| `dist/benchmarks/browser-movement-df14726.json` | `a5fd00abdcff1569c1a98794859901f721b96e3a667572175180230b378f23c0` |

Generated harnesses/records stay outside Git. These checks do not complete native
Region/history support, animation-on parity, other movement adapters, complete
Classic contracts, private projection, human/AT, command recovery or P0/P1/P3.
