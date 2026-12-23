# Active campaign authority routes

This is a bounded source audit at `c5c087d`, before any candidate authority
conversion. It traces the current Driver campaign and vehicle-service fields,
their named services and their skill-dependent consumers. It is not a complete
runtime writer-origin inventory, migration, source-conformance signoff or proof
of a single writer. Imports, supported macros, external modules and direct native
document changes retain the broad ownership boundary in
[the delivery record](data-visibility.md).

## Distinct stores and meanings

| Store | Current meaning / access |
| --- | --- |
| Driver `system.driving`, `system.gunnery`, `system.mechanic` | Three active scalar skill fields. Character services and permitted record fields write them. The pure `characterSkill` resolver reads them. |
| Driver `system.campaign.skills` | Other skill levels, read through `characterSkill`; starting allocation and improvement write the array. |
| Driver `system.campaign.general`, `skillPoints`, `months`, `prestige`, `log` | Number-based personal resources and legacy history. Named writers below and native owner/GM updates can change them. |
| Driver `system.campaign.fundsBase`, `ledger`, `ledgerVersion` | Personal campaign funds as an opening base plus keyed ledger entries ([architecture](architecture.md#keyed-funds-ledger)). Services change them only through `applyFundsTransaction`; native owner/GM updates can still edit them. |
| Vehicle `system.service.fundsBase`, `ledger`, `ledgerVersion`, `minutes`, `log`, `salvaged`, `replacements` | A separate vehicle service budget (keyed ledger, as above), work record and stock/replacement state. It is not the Driver's personal cash account. |
| World encounter Setting | Current encounter identity, turn/phase and activity. Driver campaign months do not supply a campaign calendar or completed-work intervals. |
| Candidate User-store resource/work/settlement entries | Explicit public/paused declarations, separate from all active Actor stores above. The review menu reads these; the bounded writer has no registered caller. |

The candidate store admits Driver entries only. It cannot silently adopt vehicle
service balances or reinterpret the legacy generic month bank as authenticated
completed employment. Its exact dollar strings and retained settlement records
do not automatically change combat skill reads, legacy Number balances or Item
effects. Those need explicit conversion and complete procedure routing.

## Observed named writers

| Path | Saved fields and persistence boundaries |
| --- | --- |
| Native Actor creation, model defaults, copy/import and practice setup | Driver and vehicle schemas supply initial resources. `gameplay.createPractice` creates default Drivers; imported/duplicated documents can carry existing values/history. These are distinct from authenticated advancement. |
| `characters.characterAction`: `startingSkills` | Core scalar levels plus whole campaign skills/log in one Actor update. Requires GM and the existing new-character guards. |
| `recordCampaign`, `campaignTransaction`, `improveSkill` | Whole Driver campaign; improvement may also update a core scalar skill. Awards/transactions require GM; the surrounding function checks requester ownership. These remain legacy Alpha arithmetic/training behavior. |
| `medical.medicalAction`: first aid | Updates patient medical state, then may add two Paramedic-specific points/history to the helper's whole campaign. Distinct Actor effects are not one transaction. |
| `personal-equipment.personalEquipment` | Paid personal equipment/clip purchases and refill debit Driver funds/log before the subsequent Item create/update. Setup grants are separate paths without the paid debit. Recharge records a GM note/history entry. |
| `personal-blades.addArmorSpikes` with `paid` | Driver funds/log update precedes armor Item mutation; the setup variant is distinct. |
| `portable-extinguishers.refillPortableExtinguisher` | Driver funds/log debit precedes Item charges update. |
| `personal-vision` cleaning | Item paint state changes, then Driver history records the GM note; no cash debit is inferred. |
| `maintenance.performService` | Clone/save whole vehicle service state; may separately update tires, handling, embedded Items, removal/replacement state and derived construction. Mechanic choice refers to a Driver, while costs use the vehicle account. |
| `inventory-service.inventoryService` | Follows the hit-progress pattern (steps in the module header). Entries with a missing id get lasting ids first, in one write read back whole. One snapshot covers everything the plan reads (vehicle record, items, entry, service record, payment, balance, mechanic and tools). The step record saves the token, every die and a seal of snapshot, token and dice, read back with the whole parts inventory; an altered record is never replayed. The Item is created with the token as its id and must hold every planned field before the entry is released. The commit is one funds-ledger update with a planned ledger id; every path is read back whole: all as planned is done, all as before allows a retry, anything else stops for the GM. The mechanic's ability and the entry's live installation record are rechecked before creation and the commit. A purchased part needs its own receipt: a purchase ledger entry for its price whose purchase record names the entry, shared by no other entry; an entry a purchase record names without a receipt stops for the GM. Inputs changed after a step is saved stop for the GM. The snapshot includes the purchase records and other entries the receipt rests on, and the receipt is checked again before the step record, the item and the commit. A replay of the same command is refused by the command id its log entry saved with the effects. Costs use the vehicle account. |
| `purchases.purchaseWeapon` and `purchases.purchaseAccessory` | Saves paid vehicle funds, stock and log fields before attempting installation through inventory service. A failed installation can leave paid stock; it is not a failed purchase with an automatic refund. |
| `purchases.purchaseArmor` and `purchases.installArmor` | The purchase writes service funds, the paid armor stock, the service log and the original armor profile as field paths of one vehicle update, before the installation roll. Each installation snapshots its inputs (stock entry, design, armor, the vehicle's items, the mechanic's skill, wounds and items, the tools) and compares them after the roll, after its installing mark and synchronously before the commit. A successful roll saves an installing mark on the stock entry, re-checks stock, payment, installation log and design, then writes service minutes, the log (naming the stock entry and its payment), the stock without the mark and the facing armor values in one update; it never writes funds. Stock is usable only while its payment is in the ledger and its remaining points match the logged installations of that payment; an entry left marked is refused until the GM clears it. Every write is read back: all saved counts as saved (any error is shown), nothing saved can be retried, and a partial save names the changed fields for the GM. A failed installation leaves paid stock, not refunded. Paid armor is fitted only against a recorded original profile, checked before the roll, before the installing mark and synchronously before the commit: while the profile is distrusted or missing the stock stays, until a purchase, rebuild or encounter start records it from the armor as it is. Any read-back mismatch on any write halts the whole operation, never a warning and a next step, including when marking a corrupted profile unrecorded fails. The purchase writes the profile it priced from (a legacy snapshot, or the recorded one unchanged) and the installation commit writes back the profile and design read before the attempt, so both read-backs cover them; the installation log entry keeps that profile for recovery. A first build marks itself in its initialization write and tracks what its power unit creation added by id: every planned field (kind, location, durability) is checked, malformed creations are removed by id or, if that fails, recorded by id and removed before a retry creates anything, and a retry while still uninitialized replaces any power unit it left. Clearing the first-build marker is read back. Armor keeps no saved roll: after a cancelled commit the mark is cleared and installing again rolls again. A replay of the same command is refused by the command id its log entry saved with the effects. |
| `inventory-service.transferInventory` | A resumable saga keyed by a transfer token, each write read back whole; no step destroys the only copy of the part. The source's entries with a missing id get lasting ids first. (a) The source entry is marked outgoing with the token, the destination, the id the part will have there and a full copy; (a') the destination records a pending arrival (token, planned id, source) in its own field; (b) the destination takes the part under that id with the token and its source; (b') its arrival is logged; (c') the source logs the completion; (c) the source entry is removed by token; (d) the destination clears the part's marker and pending arrival in one write. A retry resumes: only one destination entry under the planned id carrying the token and matching the copy counts as delivered, an ambiguous one stops, and each log entry is written once per token. The copy and the part's own receipt are checked against the live source entry before delivery and before removal. A part with a marker or a pending arrival can't be installed, fitted or moved on until its source is found, holds nothing outgoing under its token or to it, and has logged a completion that names this vehicle and the source entry it moved, with that entry gone from the source; a source that can't be found stops for the GM. The claims checked are compared with the entry's live claims after the lookups and before every later write; a claim added meanwhile stops and is kept. After the source removal the delivery is read again; a delivered entry lost meanwhile keeps its pending arrival and the source's logged copy and stops for the GM. A purchased part returning to the vehicle that paid for it is checked against that vehicle's payment and purchase record before delivery and before release. An incoming id shaped as a legacy selector, or answering to an unkeyed entry's legacy selector, is replaced. If (d) is not saved the part is usable once released, and installing it clears its finished pending arrival in the installation commit; a partial (d) stops for the GM. The entry is read again after the arrival check, before anything is decided on it. A purchased part leaving the paying vehicle carries its receipt and the id its purchase record names; returning there it takes both back, or stops if that id is taken. Any other part arriving under an id the destination uses, reserves or names in a purchase record is given a fresh id. This transfers stock, not personal cash or an implicit merged fund pool. |
| Record-sheet form / native document APIs | Permitted core skill fields can save outside the GM command queue; vehicle service funds no longer have a form field and change through the GM `adjustServiceFunds` command. Ownership also allows broader native edits, imports and unsupported macros. UI locks are not a server-side per-field authority boundary. |

These rows identify observed code paths, not authenticated historical causation.
Whole-container saves and multi-document sequences can overwrite external edits
or stop after partial effects. Current local message-ID suppression supplies no
durable receipt for these effects. A candidate-store receipt cannot make an
unrouted legacy debit, helper award, stock creation or form save recoverable.
The observed campaign/service log appenders provide no active journal bound or
compaction policy here. Number-to-exact-dollar conversion and safe count bounds
also require explicit review rather than presumed lossless adoption.

## Skill-dependent read routes

`module/rules/characters.mjs` remains the pure fifteen-key resolver. It chooses
the three scalar fields or the campaign skill array and retains legacy missing
value defaults. Indirect consumers still matter to conversion:

- Vehicle driving uses `vehicles.drivingAbility` (Driving/Cyclist choice);
  vehicle fire uses `vehicleGunnery`.
- Personal fire and blade attacks use `personalGunnery`; grenade placement uses
  `grenadeSkill` (Handgunner).
- Pedestrian pace, movement precedence/target speed, melee budget and sheet speed
  projections use pedestrian helpers that depend on Running.
- Skill checks/advancement, first aid, martial-arts attacks and skill-list display
  call `characterSkill` with their selected key.
- At the `c5c087d` audit baseline, inventory installation/tire work, ordinary
  service and weapon purchase read the Driver's Mechanic scalar directly.

The service callers include `gameplay`, `characters`, `medical`, `melee`,
`personal-combat`, `grenades`, `pedestrians`, `maintenance`, `inventory-service`
and `purchases`; record-sheet presentation is another consumer. Pure helpers take
system data, not Actor identity or a protected-store token. Future admission must
bind the actual Actor and every used resource/permission/profile dependency before
preparing that data. Replacing only the advancement service leaves these combat,
service, movement and display paths on the legacy values.

## First consolidation

The three direct Mechanic reads now call existing
`characterSkill(person.system, "mechanic")`. Their position in argument evaluation
is preserved, including skill reads before asynchronous dice, wound reads after
dice, nullish fallback to -1, permission/profile checks, plans, update order and
failure paths.
This introduces no new rule, source profile, Actor-aware projection, readset,
fencing or recovery claim. Existing behavioral tests and installed/native service
evidence remain separate from a future candidate-store conversion.

Independent source review checked ten legacy values and evaluation ordering;
332 relevant existing tests passed at the baseline and the full 2,717 pass after
the three substitutions. Source, installed-core and external prose checks pass.
This refactor adds no new native workflow or source-conformance claim. It does
not resolve the earlier read's exposure to changes during an awaited roll.

Before conversion, resolve every account and indirect reader above, the editable
fields/native update boundary, authenticated action identity and complete read
sets, uncertain Item creation/deletion and cross-Actor effects, trusted storage
adoption/lifecycle, safe handoff, legacy export/conversion and archive policy.
Private workflows and complete human/AT acceptance remain separate open gates.
