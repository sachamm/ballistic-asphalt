# P0 client delivery and public-information boundary

Tested December 3, 2026 on Foundry 14.370 with Chromium 159.0.8154.6, Windows x64.
The disposable world `ba-p0-lab` runs on loopback port 30146 under the
`complete-plan` task's reserved runtime. No campaign worlds were used.

## Actual non-GM observations

A GM created a harmless canary string in a NONE-owned Actor's flags, a
NONE-owned JournalEntry's flags and text page, a GM-whispered ChatMessage's
flags and content, and a GM user-scoped setting. A separate non-GM browser
session joined, inspected received document data, reloaded and inspected again.

| Representation | Non-GM observation on login and reconnect |
| --- | --- |
| Actor with permission NONE | Actor exists in collection; serialized flags contain the canary. |
| JournalEntry with permission NONE | Entry exists in collection; serialized flags and page text contain the canary. |
| GM-whispered ChatMessage | `visible` is false; serialized flags and content still contain the canary. |
| GM user-scoped Setting | World settings collection contains the GM's record and its canary value. |
| Initial delivered world data | Contains the canary. |
| Received WebSocket data | Canary observed in received frames, including reconnect. |

These results describe this exact installed build and tested representations.
They do not establish every Foundry document's delivery behavior. They do rule out
these tested locations as plaintext private action-journal stores in this system.
Document ownership, whisper rendering and user scope must not be described as
server-side confidentiality boundaries on this evidence.

Raw results and the disposable probe remain in the task runtime as
`privacy-results.json`, `render-results*.json` and `draft-resolution-results.json`.
The strings are synthetic test markers, not user information. The probe created
no public content and sent no user information to a third-party service.

## Selected first recovery mode

The optional departure-mass record has a public audience in this mode:
`Actor.system.tripMass` contains its version, reference ID, mass and rules context;
ordinary-collision reports state the mass and its source. The authenticated GM is
the intended writer through the record command. GM-only entry controls express
authority and do not supply confidentiality. This is a field/audience decision,
not a new private-delivery result or an action journal.

Use explicit **public-information play** for the first recovery adapter. Its
plans, resources, dice and effects must all be suitable for delivery to every
participant. This is an implementation boundary, not authorization to reveal
information from an existing private game. Existing alpha play already uses
shared world state; do not retrofit a privacy claim onto it.

Private plans, private rolls, hidden equipment and secret information workflows
remain unavailable in the new adapter until a different storage boundary passes
collection, serialization, network and reconnect tests. A later private-store
design must also establish key/access handoff, backup, restoration and archival
semantics. Merely moving plaintext to a restricted Journal or whisper is rejected.

## Field inventory for the next adapter

| Fields / representation | Authoritative store and current writer | Intended new public-mode audience / retention |
| --- | --- | --- |
| Vehicle `system.*`: motion, handling, design, armor, power, tires, crew, conditions, doors, ignition, turn state, service funds/stock/log, original construction/weapons, notes | Actor or synthetic Actor; GM gameplay services; owner/GM direct form edits outside their locks | All participants; document lifetime, explicit service/history policies still required. |
| Driver `system.*`: skills/campaign, health/medical, armor/suits, personal equipment operations/effects/logs, location/posture/boarding, firing use and notes | Actor or synthetic Actor; GM services and permitted owner/GM form edits | All participants; document lifetime and existing bounded logs. No private campaign/medical-note promise. |
| Weapon/component `system.*`: construction, condition, ammunition, power, personal gear, magazines, links, assignments, mounts, deployment, provenance flags and notes | Embedded Item or world Item; GM services and permitted owner/GM form edits | All participants; installed values preserved until an explicit service/conversion. |
| Token pose, dimensions, identity, visibility and synthetic Actor data | Token/Scene documents; GM services; direct dragging is currently external input | Public-mode physical state; scene lifetime. Hidden-state admission must be gated in the new adapter. |
| Scene walls, grid and Drawing hazard flags | Scene/Wall/Drawing documents; GM scene tools and gameplay services | Public-mode geometry and hazards; timed hazard removal. Uncertain create/delete needs retained receipts. |
| Encounter setting: identity, phase, participants, queued hits, grenades/history, night mode | World Setting; GM services | All participants; encounter plus bounded history. Never store private plans here. |
| Requests, status, result/error text and associated flags | ChatMessage; requester creates, active GM resolves | Public-mode participants; chat retention is not sufficient durable deduplication. |
| Attempted message IDs | Resolver browser local storage; command gate | Resolver-local, 256 IDs; diagnostic duplicate suppression only. Not recovery evidence. |
| New intended plans, dice, absolute writes and receipts | Candidate storage not yet connected | Public-mode only until proven otherwise; unresolved intent and durable deduplication cannot be compacted away. |
| Form drafts and original field baselines | Sheet-local memory; current user | Local session only; not an authoritative document or durable recovery journal. |

The wildcard rows include every current persisted model field, not just fields
displayed by a particular sheet. Owners retain broader document editing rights;
this remains trusted-owner play. Per-field write admission, synthetic Actor and
import delivery, tombstones, archive retention and migration checkpoints still
need executable verification before P2 acceptance.

The [persisted receipt experiment](receipt-storage-experiment.md) confirms that
the new public probe journal and target receipts also reach a player after
reconnect. They contain public synthetic data only. This closes a specific
delivery observation without adding a private-store claim.

## Declared model field enumeration

Run `node scripts/audit-data-fields.mjs <installed-Foundry-app-directory>` to
enumerate the actual installed-core model schemas. The original audit script
has no lifecycle registration or build dependency. Its ignored output,
`dist/audits/data-fields.json`, pins the source commit/dirty state and Foundry
build, and assigns a row to every declared scalar/array leaf and open object root.
It stops on a new unclassified field type. The original counts on 14.370 were:

| Model | Declared paths | Open object roots |
| --- | ---: | ---: |
| Vehicle | 79 | 7 |
| Driver | 35 | 7 |
| Weapon | 72 | 3 |
| Component | 63 | 5 |
| Total | 249 | 22 |

The current format-two audit distinguishes unrestricted raw-value fields from
open object roots. After adding departure mass and preserving rules metadata,
the schema has 250 paths: vehicle 80, driver 35, weapon 72 and component 63.
Eighteen are ObjectField roots and five are AnyField raw values (four `rules`
fields plus vehicle `tripMass`). Raw values include unsupported shapes, not just
objects; nested contents still require separate review. These current schema
counts do not extend the historical 249-pattern delivery probe below to new data.

These are schema paths, not a finished semantic or writer inventory. The output
explicitly excludes Foundry base fields, object contents, encounter/chat/journal
schemas and runtime extensions. Every row identifies the intended public
audience, actual broad owner/GM update capability, future queue boundary,
representations and unresolved writer/retention audit. It does not infer that
every field has a form control or that the current alpha enforces a single writer.

In the disposable world, three permission sets (NONE 0, OBSERVER 2, OWNER 3) each
covered a vehicle, driver, world weapon/component, embedded weapon/component and
hidden unlinked vehicle Actor: 21 records. Nonempty arrays and harmless object
markers exercised all 249 schema patterns, producing 1,389 leaf/root observations.
After a separate player's reconnect, all 21 records were present through raw
document access and their entire `system` data matched the GM source. The probe
used public synthetic data only. This includes hidden unlinked Actor data and
does not establish a privacy boundary for hidden counters.

Raw task evidence: `field-delivery-live-results.json` and
`field-pattern-coverage.json`. Write authorization, exports/imports, all dynamic
object keys, supported per-field writers, retention and DOM/AT projections remain
separate acceptance work. The tested broad delivery reinforces the public-mode
restriction; none of these results authorizes exposing existing private game data.

## Deluxe start-of-turn secret speeds

Before reveal, `lockSpeed` sends the choice to the active GM through a point-to-point
`User#query`. The active GM can also lock locally. Only a boolean lock marker
goes into the encounter. The choice is never replicated to non-GM clients in
journals, actors, messages or settings.

`module/services/secret-speed-store.mjs` keeps the choice in the active GM's
browser, scoped to world and GM user. With working `localStorage`, a reload in
that browser retains it. If storage is unavailable, only the current tab's
memory survives until reveal or the tab closes. A different browser or a
replacement GM cannot retrieve the choice. On reveal, missing choices are
reported and their locks cleared, leaving those vehicles at their current speed.
Local storage is accessible to anyone with access to that browser profile.

## Reflex evidence in the public alpha

New encounter setup writes `system.turnState.reflexCheck` on each vehicle. The
active GM command is its supported writer. The version-one payload records the
actual die/formula, applied modifier and its components, adjusted total, handling
bonus, driver UUID and encounter identity, or an explicit no-roll reason. It lives
inside an existing open object root, not a new declared schema leaf. Owner/GM
document capability remains broader than this supported writer convention.

This evidence is public: Actor serialization and encounter chat expose it, and
the sheet renders a checked summary. Normal phase changes retain it; a subsequent
new encounter replaces it. Exports retain its raw fields. Missing historical data
stays missing; unsupported formats remain saved and are shown as unreadable,
without deriving a new roll. It is not private storage, immutable evidence or
cross-document recovery. The full dynamic writer/retention inventory remains open.
