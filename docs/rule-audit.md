# Procedure audit starting point

The reviewed plan requires complete enumeration and independent source checking.
This file records the first bounded author pass. It does not freeze the full
Classic denominator or certify the profile. The existing external publication
ledger remains canonical; no replacement book inventory is introduced here.

## Source identity

The local Classic PDF has SHA-256
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`.
Its 64 PDF pages have been structurally accounted for in the external library.
Rendered pages 7, 8 and 14 show matching printed page numbers. The publication
is identified as Classic 2014; its copyright page also lists 2015. That is a
printing-identification qualification, not evidence of a separate rules edition.
Physical printing reconciliation remains open.

The [candidate source manifest](classic-source-manifest.json) now identifies the
publisher-linked [Classic errata](https://www.sjgames.com/car-wars/errata/classic.html),
declared revision April 2, 2015, and the exact response checksum/retrieval times.
An independent reviewer checked the saved publisher link and errata artifact.
All nine listed corrections already appear in the selected PDF; the 170 mph
phase-one correction also agrees with the existing independent fixture. The armor
correction spans selected pages 48–49, with its general limitation on page 49.
Passage agreement does not certify runtime procedures, whole-printing identity or
future corrections. This revision resolves neither the braking physical-timing nor the
driver/gunner interpretation described below. Reference responses and retrieval
records remain in the central external library.

## Candidate procedure records

| Stable ID | Inputs, choices and timing | Evidence / outstanding work |
| --- | --- | --- |
| `movement.phase-distance` | Speed magnitude, turn and phase; no die or discretionary phase choice. Distances use tabletop inches. | All 61 printed five-mph rows independently checked against p. 7; 30 intermediate cases replace an explicit half-entry with a quarter. The other 30 intermediate cases retain a documented interpolation interpretation pending source clarification. |
| `collision.ram-dice` | Nonnegative relative collision speed; produces a damage formula before the actual damage roll. | All 61 printed p. 7 ram entries independently checked against the helper. Above-300 relative speeds and exact in-between collision-speed selection need their own p. 19 oracle. |
| `movement.reverse-eligibility` | Family, signed speed, powered limit, prior direction and completed stop interval; player declares speed before motion. | p. 14 author pass distinguishes clock magnitude from powered eligibility and cycle pushing. Existing schedule tests do not complete this workflow's certification. |
| `movement.phase-order` | Participating vehicles/pedestrians, current speed, reflex information, unspent increments and the entitled player's timing choice. | p. 8 grants a timing choice on equal vehicle speeds to the higher-reflex driver and permits alternating one-inch increments. The choice at equal speeds is enforced since Sacha's ruling of December 25, 2026: the better reflex roll moves, or lets the others go first. Faster-car completion still needs source-derived interrupt fixtures. Do not replace discretion with an unconditional higher-reflex-first rule. |
| `handling.control-threshold` | Speed band, post-difficulty handling floored at −6; no die for safe/automatic loss, one actual d6 for a numeric threshold. | All 420 printed p. 10 cells independently approved. Service previously consumed an unnecessary control die for safe and automatic loss; corrected after the oracle was agreed. Below-five and between-band speed extensions remain interpretation domains. |
| `handling.reflex-result` | Actual encounter-start d6, applied modifier, adjusted result and separate handling-class bonus. | Eighteen p. 9 positive skill cases independently approved; new rolls retain their evidence. Full eligibility, personal/family modifiers and movement-order authority remain separate. |
| `handling.crash-speed-modifier` | Current speed; signed additive modifier supplied to a separately rolled crash procedure. | All 30 printed p. 10 modifiers independently approved at both band edges. This does not certify crash outcome mapping or speed quantization outside the bands. |
| `collision.mass-modifier` | Vehicle trip-start weight; deterministic mass band, then +1 per additional 4,000 lb. | Seven printed p. 19 bands and seven derived extension samples independently checked. Pedestrian mass modifier is separate from the vehicle helper. |
| `collision.temporary-speed` | Original speed and own/opposing vehicle mass modifiers; table factor followed by rounding upward to five mph. | All 484 p. 21 factors independently approved. Six approximation errors corrected; modifiers outside the printed matrix require adjudication. Full post-impact procedures remain open. |
| `handling.crash-classification` | Crash table, actual 2d6, effective difficulty, speed modifier, skill and entitled extra modifiers. | Selected p. 17–18 numeric bands independently checked; low table-two totals and geometric representation remain qualified. |
| `handling.crash-followup` | Named initial/follow-up outcomes, remaining-turn fire restriction and subsequent movement allowance. | Minor fishtail classification, surviving table-two fire prohibition and severe-to-minor slowdown corrected for new outcomes; full timing/interrupt/worst-result handling remains open. |
| `movement.braking-difficulty` | Declared speed reduction; printed difficulty and per-tire damage before special equipment. | All printed 15–45 mph amounts and normal 0/5/10 samples independently approved. Fractional unprinted amounts and special devices remain separate. |
| `movement.braking-declaration` | One declaration per turn at phase start; original-speed control, immediate new speed and rapid-braking maneuver use. | Maneuver-slot omission corrected. A crash the braking causes takes effect in the same phase (Sacha's ruling of December 25, 2026, choosing p. 8 over p. 17). |
| `combat.single-braking-maneuver-modifier` | One rapid-braking event, effective weather/oil/ABS difficulty and the driver firing in the same phase. | Single-event driver contribution independently approved; multiple-event aggregation and gunner treatment remain open. |
| `construction.car-body-values` | Car body identifier; base price/weight, load/interior/cargo limits and ordinary armor units. | All nine p. 48 rows independently checked. |
| `construction.car-power-values` | Selected car electric unit; cost/weight/space/durability/power and capacity relationship. | Six p. 49 rows and selected p. 50 capacity example checked; full range/energy workflows remain open. |
| `construction.tire-values` | Tire type and ordered steel/radial/offroad/fireproof selections. | Four p. 50 rows and ten modification cases independently checked; fractional per-tire results are unrounded intermediates. |
| `construction.chassis-suspension` | Original body, chassis, suspension and loaded weight. | Four chassis and twelve suspension cases plus strict pickup-over-5,500 threshold checked; broader build/refit restrictions remain open. |
| `construction.loaded-design` | Explicit installed/cargo loads, crew and armor; capacity-weighted blueprint. | Twelve selected designs and the full-interior cargo-spare case independently checked. Packed-magazine space allocation corrected; no remote cargo feed is certified. |
| `construction.electric-performance` | Electric power factors and positive weight; acceleration bracket and top-speed rounding. | Sixteen exact-rational threshold/rounding cases independently checked; fractional-weight ordering and full propulsion behavior remain open. |

The original numeric fixture is `tests/fixtures/classic-2014-motion.mjs`.
`tests/classic-motion-oracle.test.mjs` is separate from the alpha-characterization
suite. Its metadata includes profile, source hash/pages, harness version,
initial timing/units, absence of decisions/randomness, author check and independent
review identity. The independent review agent approved all 61 printed numeric
rows on December 3, 2026 with the stated matching PDF hash. It separately confirmed
the signed schedule property for all 121 supported magnitudes. This is an agent
review, not a human referee or gameplay session. The reviewer qualified the
intermediate-speed interpretation; tests now separate the 30 clear half-entry
cases from 30 interpolation cases. Those unresolved cases block an unqualified
whole-procedure conformance claim.
No production rule was modified to force this fixture to pass.

Phase-distance interactions selected for further review: speed changes at phase
boundaries, reverse travel, fractional moves, one-maneuver allowance, pending
crashes, equal-speed choices and high-speed alternating increments. Ram-dice
interactions: collision type, mass bands, speed rounding, opposing ram faces,
shared interior damage and control hazards. These lists are audit obligations,
not tests already run for every interaction.

## Coverage accounting

The vehicle-accessory pass adds 22 independently reviewed source-fact candidates
from pages 57–59 and extends ramplate/link records, for 356 unfrozen entries,
fourteen partial mappings and eight exact related-ID gaps. All 24 added/amended
selected fact sets were approved without further correction. New entries and the
link amendment remain pending/unmapped with empty evidence; the ramplate retains
only its earlier bounded contact mapping/evidence. No new equipment, construction,
lifecycle or command coverage is inferred. Complete contracts, role/family eligibility,
geometry/timing, full fixtures/enumeration, grouping and the denominator remain open.

The vehicle-weapon pass adds eleven independently reviewed source-fact candidates
from pages 55–56, for 334 unfrozen entries, fourteen partial mappings and seventeen
exact related-ID gaps. All additions remain pending/unmapped with empty evidence.
Review corrected smoke capacity to ten, qualified explicitly tagged burst rockets
and moved mandatory weapon disclosure out of choices. The existing smoke preset
already had ten shots. Twenty-six base entries and an infrared option are identified
with only selected numeric values; full fixtures/catalogue assessment, tag inheritance,
geometry/damage/timing, complete contracts/enumeration and the denominator remain open.

The cycle/sidecar/trike pass adds 17 independently reviewed source-fact candidates
from pages 52–54, for 323 unfrozen entries, fourteen partial mappings and 16 exact
related-ID gaps. All additions remain pending/unmapped with empty evidence. Review
removed an unsupported maximum wheelguard count, preserving the source’s statement
that one guard is needed per tire and leaving redundant-guard legality unresolved.
Complete family workflows, material/no-top interpretation, jettison timing, geometry,
numeric-fixture mapping, complete enumeration and the denominator remain open.

The car construction/energy/service pass adds 27 independently source-reviewed
candidates from pages 48–52, then totaling 306 unfrozen entries, fourteen partial mappings
and 19 exact related-ID gaps. All additions remain unmapped with pending contracts
and empty behavioral/workflow evidence. Review clarified the unconditional van
versus strict pickup-weight handling reduction and fireproof armor’s internal-damage
condition. Existing construction fixtures/runtime values were not changed or
remapped. Energy-formula interpretation, rounding stages, family eligibility,
refit/service contracts, full chapter/book enumeration and the denominator remain open.

The selected portable-extinguisher oracle independently covers all twelve
die/category outcomes on page 46: ordinary vehicle fire succeeds on one/two,
gas-burner fire only on one. This corrects the earlier electric/gasoline command
categories. Explicit category validation rejects missing or old fuel labels before
rolling or spending a use; that rejection is implementation policy. The fixture
does not certify source identification, reach/action timing, interruptions, durable
writes, historical migrations or the complete equipment workflow.

The selected fire-source correction has a partial implementation mapping, bringing
the then-current worksheet to fourteen partial mappings across 279 candidates. The
remaining contracts and denominator are still open; see the bounded
[archive observation](#portable-extinguisher-fire-source).

The pedestrian/personal-equipment pass adds 43 independently reviewed source-fact
candidates from pages 43–47 and extends the earlier movement entry. The worksheet
then had 279 unfrozen candidates, thirteen partial mappings and 23 exact related-ID
gaps. At that enumeration signoff, the 43 additions and amendment were
pending/unmapped with empty evidence.
Review retained the specific gas-burner extinguisher category and removed a
spurious oil-threshold uncertainty. Nineteen weapon entries are identified with
only selected ordinary values; full numeric/catalogue treatment, physical timing,
family/role eligibility, complete enumeration and runtime verification remain open.

The character/campaign pass adds 35 independently reviewed source-fact candidates
from pages 38–43. The worksheet then had 236 unfrozen candidates, thirteen partial
mappings and 36 exact related-ID gaps. All additions remain pending/unmapped
with empty behavioral/workflow evidence. Review clarified milestone participation,
the both-move-and-fire departure condition and the listed rescue-award scope,
and reused the existing handling-recovery ID. Numeric repair thresholds and
selected skill/medical/campaign amounts were independently checked; complete
contracts, interpretation gates and runtime verification remain open.

The weapons/effects pass adds 45 independently reviewed source-fact candidates
from pages 31–37 and extends the earlier building-breach record. The worksheet
then had 201 unfrozen candidates, thirteen partial mappings and 35 exact known
related-ID gaps. The 45 additions and amendment retain pending contracts,
unmapped implementation and empty behavioral/workflow evidence. Review corrected
adjacent spike/mine vehicle-trigger wording and cover-modified concussion lookup.
Spike-tire identity, grenade damage precedence/rounding, fuse timing, physical
geometry and complete chapter/book enumeration remain open. This is source-fact
review only; no runtime rule, fixture, profile or denominator was promoted.

The earlier combat-resolution pass added 43 independently reviewed source-fact
candidates from pages 25–31. That pass brought the worksheet to 156 unfrozen candidates,
thirteen partial mappings and 47 known related-ID gaps. Every new record remains
unmapped with pending contracts and empty behavioral/workflow evidence. Review
corrected a draft medium-laser rating, the specific phosphorus subtype, the cycle
driver location label and per-weapon versus linked-character fire limits. This
does not resolve the recorded grenade, crew/location, fire timing/overlap,
diagram or relative-speed interpretation gates. No runtime data was changed.

The earlier selected movement/contact pass added 44 independently reviewed
source-fact candidates from pages 15–24: jump/fall/edge support, physical crash
continuation, contact/collision procedures, debris/obstacles and off-road terrain.
That pass brought the worksheet to 113 unfrozen entries, thirteen partial mappings and
29 known related-ID gaps. These are enumeration counts, not verified/implemented
procedure counts. All new records remain unmapped with empty behavioral/workflow
evidence and pending complete contracts. Review corrected five wording/domain
issues before acceptance, including DM comparison, roll travel direction,
edge-loss trigger, mandatory debris placement and pedestrian applicability.
The exact-twenty-mph ditch gap and water/off-road interaction remain unresolved.
Existing bounded numerical fixtures were neither regenerated nor promoted by
these records. See [the inventory](classic-inventory.md).

The candidate set above is not the denominator for Classic or any chapter.
Certified procedures: none claimed by this pass. Recorded bounded numeric
fixtures have independent agent signoff; procedure-wide domains, eligibility,
timing interactions and applicable interpretations remain separate open gates.
Publication-section review and playable procedure coverage remain separate.
Unacquired publications remain unresolved-source buckets without invented counts.

## Selected ramplate contact

The p. 57 rule conditions the plate's damage benefit on involvement in the impact,
with mounting restricted to the physical front. P. 51 distinguishes cargo from
installed equipment; p. 58 supplies the front-armor destruction dependency. P. 18's
collision-role “effective front” during special movement does not move equipment
to another body facing. The selected fixture supplies working/destroyed markers;
it does not certify that dependency's complete lifecycle.

Independent source review approved twelve contact/installation cases and three
even-damage examples before changing production flags. For normal six/six damage
at mass modifier one, a sole involved plate on A gives three/twelve; a sole plate
on B gives twelve/three. Cargo, another physical facing, or a destroyed marker
gives no plate effect. Invalid rear mounting is a fail-closed implementation policy
for the front-only restriction, not a newly authorized rear-plate procedure.

The command previously activated any surviving plate Item, including cargo or a
physically uninvolved plate. The new pure `ramplateAtContact` helper requires front
contact, front mounting, installed status and a positive working marker. Both
participants use their independently adjudicated physical facing. Twenty-four
mocked adapter cases cover both participant positions and saved armor; sixteen
failed on the old flags. A separate no-contact probe rejects before impact dice
and leaves saved records unchanged. The impact arithmetic itself is unchanged.

The source fixture is `tests/fixtures/classic-2014-ramplate.mjs`; pure comparison
and mocked workflow checks are separate test files. No complete family eligibility,
special-pose or swept geometry, fake plate, both-plated rounding, continuous-contact
episode, historical replay or P2 durability approval is implied.

The exact `05f2c997a5128ccbdc2f535bf5ff5b6d7d139902` internal archive was installed
and all 88 files byte-checked. System ZIP SHA-256:
`9fda97a095bfbfb9f2a642a5e387e38c5876e16ba0ee1c584ea809419f783ba6`;
matching source ZIP:
`37e7707d55cd241e83a5a80be66fb03e11dc9a13d159f92ae9978090ea5a4b42`.
Archive identity, source, notices and checksums passed the release checker;
this is an internal test package, with no publication or channel/version change.

Foundry 14.370 ran ten fresh collision commands with ordinary dice: installed
physical front, left contact labeled head-on, cargo, destroyed marker and invalid
rear mounting, each in both participant positions. Only installed front contact
changed damage: A's die two gave one/four and B's die six gave twelve/three.
The other eight cases retained the ordinary impact on both cars. The recording
wrapper called the original die evaluator and observed results without replacing
dice. A separate distant-contact command with inactive plate inputs failed with
no dice and unchanged Actor/Item/Token/encounter records; the mocked distant case
separately covers an active front plate.

An identified non-GM player reconnect retained every completed report and the
final Actor/Item state. Original Actors stayed unchanged. Post-cleanup readbacks
verified the exact original encounter and active/viewed scene on both clients,
with no probe Actors, Scenes or global left. These were prepared fixtures with
supplied body facings, not ordinary play or verified physical contact geometry.
An initial fixture exceeded its standard chassis load and stopped at build before
any collision; a fresh valid extra-heavy-chassis fixture produced the completed
observations. Raw task records: `ramplate-live-results.json`,
`ramplate-live-results-build-rejected.json` and `internal-05f2c99-install.json`.

## Conditional control-dice correction

The second independent oracle covers p. 10's complete printed handling grid and
speed modifier column. The fixture predates the production correction and uses
complete rows entered from the rendered page, independently of the compressed
production table. An independent source reviewer approved all 420 cells, all 30
band bounds and all 30 modifiers. An engineering reviewer then approved the small
requirement/check extraction and conditional service roll; 311 focused rules and
workflow tests passed independently.

`controlRequirement` returns the deterministic handling/threshold before any die
request. Safe and unavoidable-loss cells no longer consume a fictitious control
die. Numeric cells consume one d6; crashes, follow-ups and direction remain their
own required decisions. The feedback test formerly expecting a control die in an
automatic-loss case was intentionally corrected to the source-derived behavior.
Numeric thresholds and persisted condition values are unchanged. Newly resolved
actions have corrected random transcripts; old outcomes are not rerolled, and no
historical deterministic replay guarantee is introduced by this change.

Actual Foundry 14.370 rolls in the disposable world produced: safe `[]`; numeric
`[1d6=5]`; unavoidable loss `[2d6=10, 2d6=7, 1d6=6]` for crash, follow-up and
direction, with no preceding control die. These were observed dice, not prescribed
successes. Raw transcript: task runtime `control-dice-live-results.json`.

## Collision numeric correction

The separately prepared p. 19/p. 21 fixture was approved before changing the
production approximation. The source reviewer checked all 484 factors, seven
printed mass bands and seven extension outcomes derived from the mass increment
instruction. The derived outcomes are not printed examples. Own modifier selects
the row; the opposing modifier selects the column. Multiply first, then round
upward to a multiple of five mph.

| Own modifier | Opposing modifier | Printed factor | Previous factor |
| ---: | ---: | ---: | ---: |
| 2 | 14 | 0 | ¼ |
| 3 | 5 | ¼ | ½ |
| 6 | 10 | ¼ | ½ |
| 7 | 1 | ¾ | 1 |
| 9 | 15 | ¼ | ½ |
| 12 | 20 | ¼ | ½ |

Production uses compressed exact rows, checked against the independent complete
matrix at eight speeds per cell. Pedestrian modifier ⅕ and vehicle modifiers
above 20 have no printed row/column in this matrix; temporary-speed resolution
rejects those inputs. The command preflight test verifies zero dice and zero
participant/setting writes for an unsupported modifier, including a stale
equipment-handling bonus that would otherwise cause an early derived write.
Sideswipes retain actual speeds and do not consult this table. This does not
certify collision geometry, final direction, conforming motion, concussion, damage
or hazards. Existing saved records/outcomes are preserved; newly resolved
collisions use corrected factors.

Actual Foundry 14.370 served the six corrected factors at 100 mph as
`0, 25, 25, 75, 25, 25`. A GM command against an external heavy probe failed with
the domain explanation, no dice, identical source/target records and identical
encounter state, including the stale handling bonus. The disposable probe was
removed and the original bonus restored. Task evidence: `collision-live-results.json`.

## Selected crash outcomes

The source reviewer checked eight table-one rows' selected mechanical fields,
five table-two bands and nine modifier-arithmetic cases against rendered pp. 17–18
before production changes. Tests sample table one from −10 through 30 and table
two from 1 through 30, covering every printed boundary and the open final band.
Additional-modifier samples check arithmetic only; they establish no entitlement
to an otherwise unavailable modifier. Table-two totals below one are an unresolved
interpretation domain. Selected numeric approval is not complete crash conformance.

The fixture identified three source disagreements. New table-two totals 9–10
select the minor fishtail before the table-one follow-up. Table-two totals 9+
preserve their remaining-turn firing prohibition even when that follow-up is
mild. New severe-skid outcomes explicitly store `followupDeceleration: 5` for the
minor skid on the next move; tire wear is not repeated. Moderate follow-ups record
zero. Already queued crashes keep their stored angle and penalty, and a historical
skid without the new explicit field keeps its old zero follow-up slowdown. This
preserves recorded alpha queues; it does not certify those historical outcomes or
offer a migration/replay service.

The source specifies fishtail rear-corner displacement in quarter-inch squares.
A subsequent p. 15 review confirmed an alternative turning-key method with
15 degrees for a quarter-inch fishtail and 30 for a half-inch fishtail. Those angle
choices have source support; counter pose, pivot placement, grid correspondence
and the complete implementation geometry still need separate fixtures. Additional
open interactions include loss timing, half-move limits, hazard interrupts,
worst-result selection, turn-long penalties, recovery, roll/vault continuation,
landing geometry and per-turn deceleration.

Independent engineering review passed 322 focused tests. Actual Foundry 14.370
hazard rolls reached the minor-fishtail/mild-follow-up boundary on attempt 15;
the queued follow-up was a minor skid with the 15-degree convention and retained
the firing prohibition. All attempts and real dice are retained. A separately
seeded severe queue progressed 60 → 40 → 35 mph and ended with no pending crash,
no repeated tire damage and the firing prohibition retained. That queue is an
explicit fixed-input continuation probe, not ordinary-play evidence. Original
records, pose and encounter state were restored. Raw task evidence:
`crash-live-results.json`.

## Plain-skid direction selector

P. 17's selected plain skid outcomes follow the prior travel path. The current
resolver never reads their direction property, yet both control-loss and wheel-loss
queue producers previously allocated a random side with one d6. Independent source
review approved four vectors before correction: at 90 mph/handling minus six/D1,
the printed control cell requires no die and the crash modifiers cancel. Fixed
2d6 pairs give totals two/four/six/eight and distances quarter/half/three-quarter/
one inch. These are queue-only expectations, not physical-continuation transcripts.

The shared pure `isPlainSkid` predicate excludes skids with a fishtail component.
Both producers now omit only the plain skid's unused direction draw. Fishtail
composition, other kinds, vault-distance draws and their ordering retain the
existing alpha policy; their complete direction entitlement is not newly approved.
The new queue omits an unused field as an implementation choice. Existing
ForcedReplacement clears an obsolete direction when selecting a new replacement;
retained historical queues and their spread follow-ups preserve their fields.
New random transcripts change intentionally; old outcomes are not rerolled and
no deterministic replay or P2 journal guarantee is introduced.

All five new mocked queue cases reproduced the old extra d6 before correction.
Four use independently checked fixed source vectors; the wheel-loss case is
explicit adapter characterization, without certifying its trigger, timing, family
or D6 entitlement. A separate pure oracle checks the selected domain, the existing
table-two composition retains its direction draw, and the historical queue probe
retains its recorded direction.

The isolated Foundry 14.370 check installed the exact archive for
`0be72348665332d4a77afbeed58887b442938938` (89 runtime files). Its system SHA-256 is
`1ca544efb3ac623c07de77ab4df94a030a16c064fd21e50278802c42becbcbdb`;
the matching source archive is
`cc0cb62378913ad76b676fb23bf82af062a2cfe1b5b084f72f7cf775421fa812`.
The original Foundry evaluator was observed without substituting dice. A prepared
maneuver produced a plain skid with only 2d6 (three plus three). The first fresh
wheel-loss case produced a spin with 2d6 and its retained direction d6; the second
produced a plain skid with only 2d6 (four plus one, modified to six). Both fresh
plain queues omitted direction, including replacement of an old direction field.
Every attempt is retained; no additional control or direction die appeared in
either plain-skid transcript.

A separately and explicitly seeded historical queue retained direction minus one
through continuation: speed sixty became forty, the queued follow-up became half an
inch with deceleration zero, and only its four scalar tire-wear expressions
were evaluated. This is a saved-data compatibility probe, not ordinary play or a
migration/replay guarantee. The identified non-GM reconnected and read back the
saved queue and all four reports. Original Actors were unchanged; encounter,
Scene and pause state matched their initial values on both clients after cleanup,
with no probe Actors or Scenes remaining. Retained task artifacts are
`skid-direction-live.cjs`, `skid-direction-live-results.json` and
`internal-0be7234-install.json`. These prepared cases close only this increment's
archive gate, not the wheel-loss trigger, geometry, timing, family, other selector
entitlement or complete crash procedure.

## Braking and declaration bookkeeping

**Settled December 25, 2026.** Sacha chose p. 8: a crash caused by hard braking
takes effect in the braking phase, and crashes from other causes keep p. 17's
timing. See "Three movement rulings" in [the rules sources](rules-sources.md).
The rest of this section records the reviews made before that ruling.

The source reviewer approved all printed 15–45 mph difficulty/tire expressions
and normal 0/5/10 samples from pp. 8–9. Numeric braking required no correction.
Rapid braking counts as the phase's maneuver (p. 14) and its effective difficulty
contributes to the driver's firing modifier (p. 27). The service previously
omitted both pieces of bookkeeping. It now records current phase, normalized
spending, maneuver use and effective difficulty in the existing handling update.
Normal braking is unchanged. Prior-phase spending/difficulty cannot carry into
the new declaration, and weather/oil/working ABS adjustments are counted once.

The original-speed control probe uses 50 → 35 mph and initial handling −4. After
D1, handling is −5: the original 50 mph threshold is four, while 35 mph needs
three. The fixed three therefore loses control only under the original speed.
The resulting fixed crash total is five. This replaces an initial 90 → 75 probe
whose speed bands did not distinguish the behavior; original-speed control was
already implemented correctly.

Independent source review rejected an initial author assumption that physical
braking crashes must resolve immediately. P. 8 places Crash Table handling in the
declaration phase, while p. 17 places physical effects in the next moving phase;
classification now versus physical application later is plausible. The physical
exception, especially braking to zero, remains unresolved. No `notBefore` behavior
was changed. Its retained test is labeled legacy characterization.

A further bounded original-page review of pp. 8–9, 13–15 and 17–18, plus the
authenticated cached 2015-04-02 errata, leaves that conflict unresolved. The
voluntary declaration is optional and allowed at most once per turn. Declaring
zero does not remove required Table 1 classification after control loss, or the
selected result's restriction on further aimed fire. Two in-memory workflow
cases, 15/35→0 with a forced failed control die, check those branch obligations.
They assert no crash total, crash-speed input, wear/crash ordering or physical
start time. The T-stop's explicit original-speed crash modifiers remain separate;
they cannot supply the missing ordinary-braking crash-speed contract. No runtime
mechanic or complete-contract status changes in this review.

Another adjacent-source conflict remains: p. 27 singles out the driver for the
firing penalty, while p. 11 broadly addresses vehicle weapons. The existing
all-crew projection is retained without a gunner-conformance claim. Multiple
hazard/maneuver aggregation also needs a separate contract. An authenticated
publisher erratum resolving either interpretation has not been established.

Selected interactions were independently checked: a single 15 mph brake gives
driver maneuver modifiers −1 on dry pavement, −3 in heavy rain, and −2 in heavy
rain with working ABS. These are the maneuver component; visibility is separate.
Engineering review passed 320 focused tests. Actual Foundry 14.370 produced those
three components, rejected an additional bend without moving its counter, and
reset a prior phase's two inches/D3 to zero inches/D1 in a later declaration.
The probes used an explicitly prepared firing lane, actual shot rolls and a GM
movement waiver; they are not ordinary-play or full braking-procedure acceptance.
Source records, equipment, pilot, pose and encounter state were restored. Raw task
evidence: `braking-live-results.json`.

## Selected car construction and performance

The author prepared the fixture before changing allocation behavior. Independent
source review checked nine car-body rows, six electric-unit rows, four ordinary
tire rows and four nonmetal armor-factor rows: 113 printed/derived numerical
entries in these selected structures. It also checked four chassis cases,
twelve suspension cases, ten tire modifications, sixteen performance cases,
twelve selected loaded designs and the cargo-spare design. Independent arithmetic
used the source formula without importing production code. Pickup handling changes
strictly above 5,500 lb. Underpowered inputs assert lack of powered acceleration,
without certifying a usable positive top speed.

The selected spare case has seven installed one-space loads, a five-space unit
and a two-space driver in a fourteen-space wagon interior. An eighth loaded weapon
and its extra magazine are explicitly packed in cargo. Source pp. 51, 55 and 57
give that assembly two cargo spaces. The old code instead charged one magazine
space to the interior, rejecting the otherwise valid design. Cargo magazine
space now follows its packed weapon; installed/turret magazines retain interior
allocation. Counts still scale with quantity. No cargo-to-installed remote feed
or ready-to-fire packed weapon is introduced.

Checked design totals are 4,635 lb, $15,550, fourteen interior and two cargo
spaces, acceleration five and top speed 107.5 mph. Weight/cost and Item resources
are unchanged by the correction; a previously rejected blueprint can now pass
space validation. The build/recalculation adapter test preserves the spare and
creates one power unit. Engineering review independently passed 340 tests and
additional quantity/turret-allocation checks.

The per-tire fractional values in the fixture are unrounded intermediate factor
results. P. 52 requires whole-dollar/pound rounding but does not uniquely establish
every stage; fractional-weight performance ordering remains unverified. Other
families, passenger seating, refits, polished metal, range/overspeed and all
equipment interactions require separate contracts. These selected values and
designs do not certify complete construction or a catalogue/family workflow.

Actual Foundry 14.370 created, built and recalculated the checked wagon. A separate
player reconnect retained the same valid totals, derived acceleration/top speed,
and full twenty-round primary/extra magazines. The packed Item stayed unchanged,
and only one power unit existed after two builds. The original encounter setting
was restored and the probe records removed. Raw task evidence:
`construction-live-results.json`.

## Selected armor and internal damage

Independent source review checked seventeen armor cases, three layered reflection
cases, five routing arithmetic examples, the exterior collision barrier and two
single-receiver cage-stage cases against selected Classic pp. 28–30, 48–49 and 58.
The fixture is `tests/fixtures/classic-2014-damage.mjs`. Two routing examples use
the existing first-listed odd-point convention; that assignment is not certified.
Plain metal now absorbs before reflective nonmetal halves the remaining laser
damage. An absent reflective layer supplies no protection. Cage protection now
follows exposed near weapons: incoming ram nine destroys an outside DP-three
weapon, leaving six inward damage halved to three against the single DP-eight
plant (five remaining). A roll destroys the same weapon but leaves the plant eight.

P. 29 prevents collision damage entering while an outside component survives.
The current sharing algorithm can leave excess on a destroyed outside component
while another survives. No checked source establishes how that excess should be
discarded or reassigned. The two-vehicle collision command now prepares both
participants before equipment refresh or damage writes and blocks this case for
GM adjudication. Its public chat decision retains the actual formula, dice, total,
planned damage, participants and component shares; it explicitly warns against
repeating the command. Linked counters for one Actor, shared crew/equipment and
invalid facings reject before rolling. Collision sharing consumes no unused random
component/location selectors. Internal collision overflow remains a distinct case
and may continue past surviving internal companions.

These prepared plans are transient Foundry references, not immutable P2 plans or
durable receipts. A blocked command has no automatic adjudication/resume workflow;
the GM must retain its impact numbers for manual resolution. Legacy direct damage,
roll/vault and other callers do not opt into this new exterior decision because
some have already moved a counter before damage. Their complete preflight remains
open. Asynchronous write failure, GM handoff and external edits still require P2.
Multi-component cage allocation, odd rounding, empty locations, far weapons,
turret order, owner-selected compartment layouts, personal protection, fire and
family exceptions remain unverified. Polished metal is not represented by the
reflective nonmetal flag. No historical damage is rerolled; existing pending hits
require an explicit migration/reconciliation contract before an upgrade claim.

Engineering review independently passed 342 focused tests. All 583 tests, source,
installed-core and external-prose checks passed. Actual Foundry 14.370 saved both
layered reflection outcomes and both cage-stage examples. Ordinary impact rolls
of three and four reached exterior decisions on the first and second participant,
respectively. Actor/Item/Token/encounter snapshots stayed unchanged and no update
events occurred. Separate player reconnect retained both public decisions. These
are controlled probes, not ordinary-play acceptance. One initial harness attempt
omitted the required phase stamp and was rejected; corrected fresh commands
supplied it. Probe records were removed and the encounter restored. Raw task
evidence: `damage-live-results.json`.

## Selected reflex evidence

P. 9's numeric relation was already implemented correctly: the adjusted d6
result gives no handling bonus below five, one at five and two at six or more.
Independent source review approved eighteen die-one-through-six cases with
skill modifiers zero, one and two before implementation. Setup previously kept
only that handling bonus, losing distinctions such as rolls two and four, both
of which yield zero bonus. New setup now retains a version-one
`turnState.reflexCheck`: actual die/dice/formula, skill and personal-penalty
components, applied modifier, total, bonus, driver and encounter identity.
It consumes the same existing die and applies the same handling result. A
driver-unavailable marker distinguishes an actual absence of a roll from zero.

Reports and sheets show this saved evidence. The presenter checks consistency
using the shared pure result helper and rejects unreadable/inconsistent formats;
it never reconstructs missing historical dice. Existing active encounters retain
their bonus and missing-evidence state. Normal phase changes retain the record;
the next new encounter replaces it with its new check. Installed-core checks
preserve both the current payload and unknown future payloads through model
round-trips. This is encounter evidence, not a durable P2 journal or recovery
transcript; setup still has the alpha's sequential-write interruption limits.

P. 8 grants timing discretion to the faster-reflex driver at equal vehicle
speeds and permits alternating one-inch movement. Alternation is discretionary,
not a mandatory automatic interleaving correction. The retained higher-speed
blocking does not implement that mode or establish full timing conformance.
Sacha ruled on December 25, 2026 that the game enforces the choice, comparing the
whole adjusted roll and rolling ties again until one wins ("Three movement rulings" in
[the rules sources](rules-sources.md)). Before that ruling,
comparing raw versus adjusted reflexes, exact ties, duplicate driving assignments,
driver replacement, personal/family modifiers, fractional/interrupt scheduling
and their authority/UI contracts remain open. Neither the stored bonus nor the
new recorded total is silently used to impose an unapproved tie order.

All 592 tests, source/originality and installed-core checks passed. Engineering
review approved the unchanged roll mechanics and corrected a presenter validation
edge: inconsistent totals, bonuses or modifier components now use the unreadable
fallback. Actual Foundry 14.370 tested the exact `6d57131` archive with ordinary
dice. A fresh attributed run produced 2 + 0 = 2 / bonus zero and 5 + 2 = 7 / bonus
two; an unavailable driver had no die field. The check survived phase advancement
and a separately identified non-GM reconnect, including matching public chat.
Legacy bonus one retained absent dice, and an opaque version-two payload remained
unchanged. Original Actors were unchanged; post-cleanup readbacks verified the
exact original encounter and active/viewed scene on both clients, with no probe
Actors, Scenes or global state left.

An earlier fresh fixture produced 3 + 0 and 6 + 2 with the expected bonuses; its
result file lacked explicit client-identity attribution and post-cleanup readback.
It remains separate as `reflex-live-results-initial.json`. The stronger complete
record is `reflex-live-results.json`; no historical command was retried or rerolled.
The source fixture and new presentation retain their narrow approval; sourcewide
movement scheduling and ordinary play remain open.

## Portable extinguisher fire source

Independent original-page review approved all twelve page-46 die/category outcomes
before implementation, then checked the literal fixture and pure helper. Ordinary
vehicular fire succeeds on one/two; gas-burner fire only on one. The previous
electric/gasoline prompt broadened the special category incorrectly. New commands
require an explicit supported source category; missing and legacy fuel labels
reject before rolling or gameplay writes. This admission policy neither rewrites
historical outcomes nor migrates a persisted fire-type field.

All 677 automated tests, source, installed-core and external-prose checks pass.
Eighteen selected new-policy cases failed against the old service; that output is
retained as `extinguisher-before-tests.txt`. Independent engineering review passed
332 combined pure/gameplay tests and approved the bounded correction.

Actual Foundry 14.370 tested the exact `142f1d3` internal archive, with 90 runtime
and notice files. Its system SHA-256 is
`37ae3845323b97400c1a6ed956eaf885877d1ca9e1d09115883838ccdb1ca269`;
matching corresponding-source SHA-256 is
`d93a74866ab1d98a329e7966ba92a89cd407860a7a8b117472e5f42519f83524`.
GM and non-GM owner each selected both categories with native keyboard input,
retained selection through partial/full renders and activated the command with
Space. The four unmodified d6 results were five/two for ordinary fire and four/four
for gas-burner fire. Every attempt spent one use and the firing action; only the
ordinary-fire two extinguished its target. No gas-burner success was observed in
these four probes; its complete die domain is covered by the fixed source oracle.

Three additional commands using electric, gasoline or omitted source failed with
zero observed dice and zero Actor/Item writes; Actor/Item/encounter snapshots stayed
identical. Those rejection probes deliberately reset the fixture to twenty uses,
burning and no spent action. A separately identified player reconnect matched that
final reset state and all seven reports. Cleanup removed only probe documents and
messages; both clients read back the original encounter, active/viewed scene and
pause state, and all original Actors were unchanged. Raw task artifacts are
`extinguisher-live-142f1d3-results.json` and `internal-142f1d3-install.json`.

These are prepared seated-occupant probes with a seeded target, not ordinary play,
on-foot reach certification or noncanvas target-selection evidence. Source
identification remains a GM/user choice; complete action/range/timing, durable
multi-document writes, interruption/recovery, family eligibility and human/AT
evidence remain open. Existing ordered-write failure limits are unchanged.

The final UI follow-up, `1b6ce8e`, associates the source help with its select using
a sheet-specific `aria-describedby` target. Its 90-file archive SHA-256 is
`ffa7a2d1623cec34c1553735628daa89e403e40ba13993aa3ab11b8355ceb580`;
matching corresponding-source SHA-256 is
`86cd95915aa53a3e547d4eff0f3427f9ca53ef8ee5e8740d4bfc0f5574232c86`.
The unchanged command mechanics received four fresh GM/player keyboard probes:
ordinary-fire dice five/six and gas-burner five/three, all correctly unsuccessful.
No successful outcome is claimed from this final run. Each source choice survived
partial/full renders, with eight checks confirming a unique help target in the
same sheet. The three invalid-input probes, identified reconnect to the reset
state with all seven reports, and both-client cleanup checks passed again.
This run is retained separately as `extinguisher-live-1b6ce8e-results.json`, with
`internal-1b6ce8e-install.json`; the earlier successful ordinary-fire two remains
attributed to the `142f1d3` run. DOM association and native keyboard observations
do not supply screen-reader or human-play evidence.

## Paired-wheel loss

Classic PDF pages 9, 15 and 59, selected SHA-256
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`,
were reread and independently checked. The old helper gave no HC penalty while
one whole wheel of a pair was lost and its mate retained a tire. The corrected
per-corner coefficient is three for ordinary whole-wheel loss, two with working
active suspension, otherwise two for complete tire depletion or zero. This does
not stack tire and wheel penalties at one corner. A new whole-wheel loss with
active suspension uses D6 even while its mate survives; a first tire-only loss
remains D2. Active suspension's separate on-road bonus is outside the coefficient.

`tests/fixtures/classic-2014-tire-loss.mjs` records fourteen static expectations
and ten single-loss transitions, signed before production changes. Paired active
states and corner sums are explicit cross-page derivations. The original helper
failed ten of those 24 expectations; its raw failure record remains external as
`paired-wheel-before-tests.txt`. Seven adapter regressions also failed before the
fix (`paired-wheel-before-gameplay-tests.txt`) and now pass. They exercise first,
second and repeated losses, wheel restoration without restoring tires, repeated
recalculation, active-system changes and a final enemy hit at phase end. The
current full source passes 745 tests, source/core and external-prose checks.

Existing `bare`, all-wheels-lost, immobilization and direct-handling-loss expressions
are preserved, without new source approval for their complete semantics. Batch
hazard multiplicity, a wheel lost after earlier complete tire depletion, full
family eligibility and HC next-turn versus current-status timing remain open.
The active-system toggle example is an on-road car with base HC three and no
other modifiers/caps: ordinary paired loss leaves HC zero; the working controller
leaves HC two, a two-point difference including its separate bonus. It is not a
universal off-road or capped-family result.

No load-time HC subtraction or historical replay is introduced. Unchanged saved
HC may contain the old undercharge or a GM correction; there is no stored
applied-penalty version to distinguish them. Existing unchanged-state delta
refresh leaves that value alone. Explicit build/recalculation and initialized
encounter startup recompute absolute present HC; repeated recalculation does not
subtract again. Uninitialized legacy records remain outside startup normalization.
This boundary requires GM review, and is not a complete migration or timing claim.

Exact commit `43d577a` was packaged with 92 runtime/notice files and matching
corresponding source, then installed with every file byte-checked:

- System SHA-256: `5c6fc17cd609ef450b8e4e45a2da8b5af849dbf514be2f53a131f5adb39fcc09`.
- Source SHA-256: `6c7be062633fe8a5eec3b75868117acf6e6484a71831dc21cf0ad42215c96ff5`.

Actual Foundry 14.370 / Chromium 159.0.8154.6 at 1280 × 900 used two stationary
on-road six-wheel cars. Native GM Start supplied actual setup reflex rolls;
the measured four wheel-loss commands required no additional dice at zero speed's
safe control cells. Ordinary HC went three to zero on the first paired-wheel loss,
then stayed zero on the second. Active HC went four to two, then stayed two. The
first handling-status change was the actual baseline minus D2/D6 respectively,
without inventing an unconditional control die. Actor-state readback on the owner
client matched, and identified player reconnect retained both cases.

A repeated GM loss and a non-GM wheel request failed with zero additional
measured Actor/Item/Token writes or dice; their failed chat receipts still persist.
A deliberately seeded HC of three, representing an undercharge or GM adjustment,
survived reload with one wheel missing and its mate intact. Two native explicit
recalculations then produced HC zero both times, preserving wheel/tire state.
This verifies the stated current-value boundary, without proving a general
migration or certifying all timing. The GM's original-Actor snapshot comparison
found no changes. Both clients confirmed the restored encounter, active/viewed
scene and pause state, with probe Actors/scenes removed.

External artifacts: `paired-wheel-live.cjs`,
`paired-wheel-live-43d577a-results.json`, the separately retained basic run and
`internal-43d577a-install.json`. Independent source review approved the selected
fixture/policy and checked the native claim limits; independent engineering review
recomputed both hashes, all installed bytes and the native traces. The seeded
legacy case is current-state characterization, not an observed old-world migration.
These observations do not certify moving-vehicle crash dice, complete paired
immobilization, batch hazards, recovery, all equipment/family workflows or AT.

## Construction rounding and trip weights

The [precision reconciliation](mass-precision-audit.md) joins existing source
obligations at pages 19, 48, 49, 50 and 52. Fractional construction intermediates
and the page-52 nearest-whole instruction must be considered together. Placement
under Modifying Vehicles, original-build applicability, stage order, half ties
and the values consumed by load/performance/trip procedures remain unresolved.
The existing 112.5-pound tire fixture is explicitly intermediate. Scalar threshold
behavior is not a certified fractional DM rule; ordinary legacy collision fallback
already consumes a rounded aggregate design weight. Current performance uses the
pre-round aggregate. No arithmetic, runtime, profile or source policy changes.
