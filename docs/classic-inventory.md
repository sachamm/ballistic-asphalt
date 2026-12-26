# Classic source-scope inventory

The selected artifact is `classic-2014-originals/classic.pdf`, SHA-256
`6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`.
The canonical external `coverage/ledger.json` now stores a reviewed, **unfrozen**
`sourceScopeInventory` on its existing `classic-2014` publication. It does not
replace the bibliography or its overlapping implementation/audit records.
Start at the central library's `LIBRARY.html`; source files, rendered pages,
reference processing and review worksheets stay outside Git and Foundry.

## Candidate source ranges

The twelve buckets below account for every one of the 64 **PDF page indices**
once. These are not printed-page labels: some front/back pages are unnumbered.
Independent source review checked the major boundaries and retained the explicit
mechanics noted here. It did not certify complete page contents, numerical values,
filtering or a procedure denominator.

The [source manifest](classic-source-manifest.json) also records independently
checked literal page-one marks: copyright years 1990/2014/2015 and the number line
4 through 10. Physical-printing equivalence remains unreconciled; these
observations do not turn the source candidate into a certified runtime profile.

| Original scope ID | PDF pages | Retained scope / candidate disposition |
| --- | --- | --- |
| `classic.front-reference` | 1–2 | Credits, identity and navigation; supporting reference, not runtime content. |
| `classic.context` | 3–4 | Narrative and publisher support; exclude expressive material, retain provenance context. Compatibility prose does not establish equivalent procedures. |
| `classic.tabletop-foundation` | 5–6 | Dice/setup/record conventions and referee choices; also walls, shelters, barriers, race/pursuit forks, debris and shoulder effects. |
| `classic.motion-and-contact` | 7–24 | Timing, movement, handling, maneuvers, crashes, contact/collisions and terrain/foot interactions. |
| `classic.attacks-and-effects` | 25–37 | Eligibility, targeting and damage; fire, dropped/automatic/personal weapons, structures, cover and height. |
| `classic.characters-and-footplay` | 38–47 | Skills/advancement/resources, pedestrian workflows and personal equipment. |
| `classic.design-and-service` | 48–54 | Family construction, performance and service; retain trike combat/arcs on page 54. |
| `classic.vehicle-armament` | 55–56 | Necessary values, actions and restrictions require mechanical catalogue review. |
| `classic.vehicle-accessories` | 57–59 | Necessary values, operational rules and equipment dependencies require review. |
| `classic.design-examples` | 60–61 | Page 60 includes general redistribution/conversion/refit procedures; assess named blueprint compilations and artwork individually. |
| `classic.encounter-variants` | 62 | Setup, victory/resource conditions and map-associated terrain/hazard rules; assess narrative/map artwork separately. |
| `classic.back-reference` | 63–64 | Abbreviations and index as supporting reference; no new procedures found in the bounded structural pass. |

One source page has one bucket for accounting, while a procedure can cite several
buckets. It must keep one shared stable identity: pedestrian travel, armament
operations and vehicle modifications recur across chapters. Do not count those
references as independent verified procedures or mark them duplicates without
checking eligibility, outcomes, timing and choices.

## What is and is not counted

At this snapshot, the canonical record retains 76 overlapping implementation/audit
entries and 64 page-audit records. All previous statuses, notes and supporting
source records were preserved. The twelve candidate source ranges are separate;
they are not twelve verified mechanics or a frozen source-section denominator.
Full page review and procedure enumeration remain incomplete. No Classic runtime
profile or whole-book conformance was promoted by this inventory increment.

The external HTML index had fallen behind at 68 audit entries. The existing
external builder now supports `--index-only`, rendering the canonical ledger
without rewriting its JSON or source-validation record. A refresh checked all
46 publication rows against the ledger and corrected Classic to 76. The ledger's
SHA-256 stayed identical before/after that rendering. This mode does not recheck
all source PDFs; its reported source-check count is zero. Historical checksum
validation remains separate from index consistency and visual completeness.

## Where the facts are kept

The worksheet keeps each candidate's pages, summary, status, references and open
questions, sorted by candidate ID. The lists of recorded decisions, die rolls and
effects are in the external library, in `classic-worksheet/facts.json`. The
worksheet's `factRecord` pins that file by SHA-256 and names the candidates whose
facts mention an option. The project checks need only the repository. To check the
file itself, run

```sh
node scripts/check-classic-facts.mjs /path/to/classic-worksheet/facts.json
```

After changing a fact, update the pinned digest and, if needed, `optionMentions`,
then `inventorySha256` in the [pilot](classic-unit-pilot.json).

The records are moving into `classic-procedures.json` a slice at a time. Those not
moved yet, with their lists, are in
[classic-procedures-unsorted.json](classic-procedures-unsorted.json). The checks read
both files as one sorted worksheet, whose digest in the pilot stays the same until
the move is finished.

## Next enumeration gates

The first batch of the [original procedure worksheet](classic-procedures.json)
recorded 30 unfrozen candidate IDs from selected general rules on PDF pages 5–6
and 60–62, with supporting page 63 and a conflict locator on page 15. Source review
checked
the selected locators, numbers, decisions and constraints; it did not approve full
contracts or complete chapter/book enumeration. It corrected independent wall
configuration choices, forward debris scatter, player shoulder authority,
simultaneous/free novice entry, loaded stock-record conventions and other details.

The worksheet contains fourteen further selected movement,
handling, braking and collision records. This is a selective pass through earlier
audit scopes, not complete enumeration of pages 7–24. Twelve new records have
scoped implementation and evidence links; phase ordering and reverse eligibility
remain unmapped. All thirty first-batch records retain their unmapped status.
One further ramplate umbrella brought the worksheet to 45 candidates,
thirteen partially mapped. It covers selected physical-front contact, cargo and
working-marker facts on pages 18, 51 and 57–58; construction, family eligibility,
destruction timing, special poses and rounding remain open.
Another 24 timing, maneuver, handling and road-condition candidates brought the
reviewed worksheet to 69 entries. All 24 remain unmapped; thirteen earlier records
have partial mappings. This batch retains wheel-loss timing, controlled-skid
phase references, banked drift and driver/gunner interpretation gates. Empty
known-fact or evidence lists do not establish absence of a rule, choice or die.

A further pass adds 44 selected jump/fall, crash-continuation, collision,
debris/obstacle and off-road candidates from pages 15–24, bringing the worksheet
to 113 entries. Independent source review checked the selected statements against
all ten original rendered pages and the matching PDF checksum. All 44 remain
unmapped and without behavioral/workflow evidence; their approval covers only
the selected source-fact wording, not whole procedures or their execution.
This records new obligations, not 44 new implemented procedures. The pass retains
the unstated exact-twenty-mph case for a two-to-four-foot ditch and unresolved
water/off-road modifier interactions rather than inventing a result. Full
movement-chapter and book enumeration remain incomplete.

Review corrected damage-modifier versus raw-weight comparison in sideswipes,
the rolling travel vector, the explicitly described lateral edge-loss trigger,
mandatory debris placement versus discretionary choices, and pedestrian inclusion
as a collision-damage review obligation. Representation/umbrella entries and the
overlap with earlier crash records remain openly unfrozen. No runtime rules,
schemas, tests or Classic profile availability changed in this pass.

The next extension adds 43 selected combat-resolution candidates
from pages 25–31, for 156 entries. It covers declaration/targeting, normal damage,
crew/driver consequences and vehicle fire, including one rating representation
and one fire umbrella. Independent original-page review approved their selected
source-fact wording after four corrections: medium-laser fire rating one/zero,
white-phosphorus subtype, cycle driver rather than a generic rider, and separate
per-weapon versus linked-character firing limits. All 43 remain unmapped and
without behavioral/workflow evidence or completed contracts. The added combat
scope reference identifies the existing pages 25–37 bucket; it does not claim
that all those pages or the whole chapter have been enumerated.
Fire-mechanism overlap/expiration, passenger/crew/motor descriptions, grenade
damage interpretation, diagram geometry and the movement-accuracy oracle remain
open. No engine data was changed; its medium-laser rating was already one.

A further pass adds 45 automatic/dropped/link/hand/grenade/building candidates
from pages 31–37 and extends the existing breach entry with selected pages 36–37
facts. Independent source review approved the selected statements after correcting
adjacent spike/mine vehicle-trigger wording and the cover-modified concussion
lookup. The worksheet now contains 201 unfrozen candidates. All 45 new records and
the amendment remain unmapped, with pending contracts and empty behavioral/workflow
evidence. Affected spike-tire identity, grenade damage precedence/rounding, fuse
timing and physical geometry remain unresolved. Full chapter/book enumeration,
grouping and runtime approval remain open.

A further pass adds 35 selected character/skill, repair, medical and campaign
candidates from pages 38–43, bringing the worksheet to 236 unfrozen entries and
36 known related-ID gaps. Independent source review approved selected statements
after clarifying participation in ace milestones, both-move-and-fire departure
conditions and the teammate/friend rescue suggestion. Structural review replaced
a recovery alias with the existing stable ID. All additions remain unmapped,
with pending contracts and empty behavioral/workflow evidence. Repair/natural-two,
untrained-check modifiers, vehicle-skill and medical/campaign interpretations stay
open. The character scope identifies pages 38–47; pedestrian/personal-equipment
and full chapter/book enumeration remain incomplete.

A further pass adds 43 selected pedestrian/personal-equipment candidates from
pages 43–47 and extends the earlier pedestrian-movement record with pages 43–44.
The worksheet now contains 279 unfrozen candidates and 23 known related-ID gaps.
Independent source review approved selected statements after retaining the specific
gas-burner extinguisher category; review also removed a spurious oil-threshold
uncertainty. At enumeration signoff the additions and amendment were unmapped with pending
contracts and empty behavioral/workflow evidence. The later selected extinguisher
fire-source correction adds a bounded partial mapping and evidence links, bringing
the then-current partial-mapping count to fourteen. The hand-weapon representation identifies
nineteen entries but records only selected ordinary values; full numeric fixtures,
catalogue assessment, complete chapter/book enumeration and runtime verification
remain open.

A further pass adds 27 car construction, electric-energy and service candidates
from pages 48–52, for 306 unfrozen entries and 19 known related-ID gaps. Independent
source review approved selected statements after clarifying unconditional van
versus weight-dependent pickup handling and the internal-damage condition for
fireproof armor. All 27 remain unmapped with pending contracts and empty evidence.
The design/service scope names pages 48–54; cycle/trike and full chapter/book
enumeration remain incomplete. Existing construction fixtures were not remapped
or promoted; rounding stages, travel-energy interpretation and refit/repair
contracts remain open.

A further pass adds 17 cycle/sidecar/trike candidates from pages 52–54, bringing
the worksheet to 323 unfrozen entries and 16 known related-ID gaps. Independent
source review approved selected statements after removing an unsupported maximum
wheelguard count; the source says one guard is needed per tire. All additions
remain unmapped with pending contracts and empty evidence. Family umbrellas and
numeric representations do not establish complete family workflows, geometry,
interaction contracts, full fixtures or chapter/book enumeration.

A further pass adds eleven selected vehicle-weapon candidates from pages 55–56,
for 334 unfrozen entries and seventeen known related-ID gaps. Independent source
review approved selected facts after correcting smoke capacity to ten, qualifying
explicit rocket burst tags and classifying mandatory disclosure as bookkeeping.
All additions remain unmapped with pending contracts and empty evidence. The
representations identify twenty-six base entries and an infrared option with only
selected values; full fixtures/catalogue assessment, tag inheritance, geometry,
timing, eligibility and complete chapter/book enumeration remain open.

A further pass adds 22 vehicle-accessory candidates from pages 57–59 and extends
existing ramplate/link facts, for 356 unfrozen entries and eight known related-ID
gaps. Independent source review approved all 24 selected fact sets without further
correction. The additions and link amendment remain unmapped; the ramplate retains
only its prior partial contact mapping/evidence, without new construction/lifecycle
coverage. Complete contracts, catalogue/fixture assessment, role/family eligibility,
geometry/timing, grouping and full chapter/book enumeration remain open.

A reconciliation of three independent whole-book discovery passes extends selected
facts in 26 existing records without adding candidate identities or promoting
their implementation/evidence. Reviewers inspected original pages 1–14, 15–37
and 38–64, including diagrams and the source checksum. This discovers omitted
constraints within existing candidates; it does not approve complete contracts
or freeze enumeration. Final independent wording review approved these selected
facts after correcting a page-seven locator, preserving bootlegger failure as
next-phase timing, and explicitly passing only weapon-damage excess through metal.

The former eight dangling identifiers have been classified: four are aliases
to existing candidate records, and four remain separately typed open source or
shared-lifecycle obligations. Vehicle recovery, temporary effects, vehicle radio
operation and personal falling damage remain open questions within stated source
bounds. Zero undeclared procedure references does not close those questions or
prove a complete inventory. Alias relations are untyped references, without
asserting equivalent complete procedures or a universal exit/explosion rule.

All entries retain `pending-complete-contract`. Family targets are review
obligations, not a proven
eligibility list. Umbrella setup records, concrete procedures, representation and
governance entries still need denominator classification; related IDs are untyped
references rather than a verified prerequisite graph. Four typed obligations
remain open, alongside grouping and completeness review. These are known questions
within this partial pass, not the total missing procedures. Do not sum all candidate entries into an independent-rule
denominator or treat an empty evidence list as a passing check.

The later selected paired-wheel coefficient/active-hazard correction adds two
bounded partial mappings, for sixteen total. Its fourteen static expectations,
ten single-loss transitions, seven adapter regressions and native archive cases
do not certify full wheel-loss or active-equipment procedures. Timing, batch and
immobilization counting remain open, as do full eligibility and stored-HC migration.
See [the exact scope](rule-audit.md#paired-wheel-loss). No identity or denominator
changed with these evidence links.

The worksheet keeps both printed curb values: PDF 15 lists curb contact as D3
while PDF 62 gives D1 for its described high curb. Sacha ruled on 2026-12-24 that
any curb is a D3 hazard, once per phase, with no tire damage
([#12](https://github.com/sachamm/ballistic-asphalt/issues/12#issuecomment-8052987405)).
The curb contracts stay pending. Exact-90-degree fork handling, physical-scatter translation and blueprint-versus-campaign-refit
scope remain contract gates, rather than silent runtime choices.

Evidence links distinguish bounded source oracles, alpha characterization, mocked
workflows and summaries of recorded live observations. Each reference states its
scope and limits. Movement's 61 printed schedules and thirty explicit half-entry
cases remain separate from thirty unresolved interpolation cases, even though
they share a test file. A complete control-table fixture does not establish the
control procedure's eligibility, timing or all interactions. Audit documents are
summaries; their external artifact names locate historical task records rather
than embedding those records or rerunning their probes.

`node scripts/check-procedure-inventory.mjs` checks metadata identity, unique IDs,
bounded locators, primary source references, explicit related-ID gaps, typed open
obligations with exact reverse references, source
conflict structure and the partial/unfrozen claim limits. The required source
check runs it too. Scoped references must use existing repository-relative paths;
supplied Markdown headings must exist. Live summaries must link an anchored
document and use external artifact basenames. The checker reads files as inert
text; it neither imports linked modules nor executes tests or live probes.
Existence and valid structure establish neither execution nor source signoff.
It does not read source PDFs, sign contracts or certify fidelity. The publication
manifest and external source ledger remain
separate from this original procedure worksheet.

Enumerate each applicable procedure with profile/options/family, authoritative
choices, units, named randomness, timing, costs, dependencies, effects, source
locators, implementation and behavioral/user-workflow evidence. Preserve unresolved
interpretations and acquisition buckets explicitly. Freeze source-section and
procedure denominators only after independent completeness review; additions then
require recorded scope changes. Existing bounded oracles in [the audit](rule-audit.md)
remain useful evidence, without replacing that enumeration.

The source buckets deliberately retain mechanics beside examples and setup
instructions. They do not authorize copying publisher prose, artwork, logos,
setting fiction or whole expressive compilations into the system. Use original
presentation and assess catalogue/example data individually.

## Procedure unit policy and provisional pilot

The reviewed [unit policy](classic-procedure-units.md) separates source-section,
playable-procedure and catalogue accounting. Its [structured pilot](classic-unit-pilot.json)
has eight review groups and seventeen facets, with all owners unresolved. These
are grouping-review records rather than new procedure identities or a complete
allocation of the referenced facts. Stable inventory records, sixteen partial
mappings, four open obligations and pending complete contracts remain unchanged.

Independent review corrected crash wording that could imply settled timing and
two facet locator omissions: ramplate transforms include page 57, and portable
tire-fire eligibility links the existing page-31 candidate. Source review covers
the policy and bounded pilot only. Engineering checks enforce typed references,
hash reconciliation and provisional/null claim limits; they cannot establish
source truth, equivalence, complete grouping or denominators.

The [construction/departure precision reconciliation](mass-precision-audit.md)
links five existing candidates without changing their known effects or evidence.
It retains page 52's nearest-whole instruction and its original-build/refit scope,
stage and half-tie questions, rather than inferring a universal mass rule. The
trip-mass values facet now also references `construction.rounding` at page 52;
eight groups, seventeen facets and null owners remain provisional. The inventory
hash is refreshed in the pilot, with no policy revision, new candidate, partial
mapping, completed contract, frozen denominator or coverage credit.

## Page reread

On 2026-12-24 Claude compared all 356 candidate records with PDF pages 5–62 of
the pinned source. The worksheet's `sourceReread` field stores the scope, limits
and changed records.

- **Corrected:** an off-road tire adds five pounds, not fifteen (page 50). A flash
  grenade's effect doubles for light-intensifier goggles, not infrared ones
  (page 36). The system code already used the printed values.
- **Added:** movement at speeds between chart rows (page 8), braking harder than
  45 mph (page 9), the remaining Crash Table 2 rows and the random fishtail side
  (page 18).
- **Disagreement found:** page 9 restores handling at the end of a turn, page 40
  at the beginning. Sacha ruled for page 40 on 2026-12-26.

The reread did not verify diagrams, large tables cell by cell, sample vehicles or
the wording of open questions. It is one review. It signs no contract, settles no
grouping or option list and freezes no denominator.
