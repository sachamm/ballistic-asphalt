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
| `inventory-service.inventoryService` | Follows the hit-progress pattern. First, if any parts entry is stored without an id (undefined, null or blank), every such entry gets a lasting id in one write, read back whole, before anything is selected or removed; the legacy-<index> selector is resolved to the new id. One snapshot is then taken of everything the plan reads: the vehicle record (all but its parts inventory, log and funds), its items (equipment, design compatibility, portable shop cases), the entry, the rest of the service record, the log length, the part's payment, the funds balance, the mechanic with their items, and the tools. Installing from the parts inventory rolls and saves a step record on the entry (an installation token, every die, and a seal: a fingerprint of the snapshot, the token and the dice), with the whole parts inventory read back, before anything is applied. A record altered after saving fails its seal and is never replayed. A part installed as an Item is created with the token as its id (`keepId`), so a retry finds it by that id; on the first try and on a retry the item must hold every planned field (name, type, all system data, flags and provenance) before the entry is released, and an item from the entry under another id is refused for the GM. The snapshot is compared synchronously before the step record, before item creation and before the commit. The commit is one update through the funds ledger with a planned ledger id and time: the entry released (or its step record cleared on a failed roll), the minutes, the log entry naming the token, any tire change and the token as marker. Every path of that planned update, the ledger entry included, is read back and compared with its value before the write: all as planned is done, all as before allows a retry that replays the saved dice, and anything else stops for the GM. A retry stops too if its snapshot fingerprint differs or its marker is already saved. Two entries answering to one selector are refused. Costs use the vehicle account. |
| `purchases.purchaseWeapon` and `purchases.purchaseAccessory` | Saves paid vehicle funds, stock and log fields before attempting installation through inventory service. A failed installation can leave paid stock; it is not a failed purchase with an automatic refund. |
| `purchases.purchaseArmor` and `purchases.installArmor` | The purchase writes service funds, the paid armor stock, the service log and the original armor profile as separate field paths in one vehicle update, before the installation roll. Each installation snapshots its inputs (the stock entry, design, armor, the vehicle's items, the mechanic's skill, wounds and items, and the tools) and compares them after the roll, after its installing mark and synchronously before the commit; it also re-reads and re-checks the stock after the roll. A successful roll first saves an installing mark on the stock entry, re-checks the stock, payment, installation log and design against the vehicle as it then is, and only then writes service minutes, the log (naming the stock entry and its payment), the stock without the mark and the facing armor values as field paths in one update; it never writes funds. Stock is usable only while its payment is in the ledger and its remaining points match the logged installations of that payment. An entry left with an installing mark (the final write failed and the mark could not be cleared, or a hook dropped fields) is refused until the GM checks the armor and service log and clears the mark. The intended fields are copied before the write and compared afterwards. If all of them were saved, the step counts as saved even if the save then reported an error, and that error is shown. If none changed, the step is reported as unsaved and can be retried. If only some changed, it is reported as a partial save naming the changed fields, and must be checked before anything is repeated. A failed installation leaves paid stock; it is not refunded. Paid armor is reported as still in stock only after the entry is re-read and found unchanged. |
| `inventory-service.transferInventory` | A resumable saga keyed by a transfer token, in which no step destroys the only copy of the part. The source's entries stored without an id (missing, null or blank) get lasting ids first. (a) The source entry is marked outgoing with the token, the destination and a full copy of the part, read back. (b) The destination, read live after (a), takes the part with the token as its `transferIn` marker, ids recomputed against what it holds now and entries or log written meanwhile kept, read back whole. (c) The source entry is removed by its token with a transfer log entry holding the part, read back whole. Transferring again resumes from the saved state. Only a destination entry carrying the token that matches the outgoing copy, or an item installed there from it (its `transferIn` flag), counts as delivered; a log entry alone does not, and (b) is done again. Each log entry is appended once per token. Anything else stops for the GM with the full part on one vehicle. This transfers stock, not personal cash or an implicit merged fund pool. |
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
