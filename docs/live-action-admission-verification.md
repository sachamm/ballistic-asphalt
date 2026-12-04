# Live admission checkpoints: recorded verification

The [application contract](live-action-admission.md) rechecks live authority,
identity, supported metadata and the complete captured encounter at explicit
movement/attack boundaries. It adds no combat rule, durable fence or source credit.

## Source and automated checks

Source `c77c3e5b4b1344079e88a1dc83eb041a0136a4ae` has a byte-verified 97-file
internal install on Foundry 14.370, Node 24.22.3 and Chromium 159.0.8154.6 in
the reserved task runtime and disposable `ba-p0-lab` world.

- System ZIP SHA-256: `7577dc9228c64e974f08b6f3b3724d8812ac3f36eba991246f48368cc5289e11`.
- Matching-source ZIP SHA-256: `85873f24f411eebd93e0f8fb310e01972629fba7dfc4be329859c9fb5478da45`.

Ninety-two new checks bring the full suite to 1,132 passing tests. They inject
phase, same-phase pending/movement, primary-GM, requester, ownership, canonical
record and supported-context changes into early preparation, handling refresh,
post-refresh preparation and final firing lookups. They distinguish zero writes
before refresh from the retained handling write afterward. Controls preserve
normal movement, aimed and linked fire, first unaimed members with/without a
crossing, and existing pending changes made by the same command.

Independent review reproduced an omitted-source selection gap: the legacy
active-Token fallback could select a different Token after initial capture. The
correction pins its UUID in a private payload. Two regressions reverse Token
ordering after capture, verify one fallback selection and only the captured UUID
in later lookups, and check actual movement/firing and unchanged caller payload.
Both reviewers approved the corrected bounded source and callback routing.

The old `83b7428` service passes 22 and fails 70 of these 92 tests; the comparison
is retained in `live-admission-before-tests.txt`. These are application-policy
checks and alpha characterization, not rulebook-derived outcome oracles.
Required checks pass for six JSON files and 192 modules, along with installed-core
validation and the external prose check.

## Actual old/new requests

`live-action-native-before-5299ba3-results.json` reproduces two stale-state bugs
in the old exact archive. An owner move held in its early source lookup continues
after an external change to phase 2, moves and saves phase 1 again. An attack held
in its final target lookup continues after another writer adds same-phase pending
damage, rolls and replaces that pending entry with only its own damage. These
observed failures are not successful admission behavior.

`live-action-native-after-c77c3e5-results.json` records the corrected archive. It
compares all 97 installed bytes to the identified ZIP, reloads both clients with
HTTP cache disabled and rejects a controlling service worker before restoring
normal cache behavior. Actual owner requests are held in asynchronous lookups;
the GM client performs and awaits the external changes before releasing them.

| Cases | Recorded result |
| --- | --- |
| Four movement windows | Phase and same-phase pending changes during early and post-refresh preparation each reject with the encounter-changed explanation. |
| Seven attack windows | Early phase change, post-refresh pending change, final source phase change and final target lookup changes to pending damage, owner permission, target rules or source Token Actor association each reject for the intended reason. |
| One dropped window | A phase change in the final dropped source lookup rejects before Drawing creation or ammunition expenditure. |
| All twelve windows | Zero measured Actor/Item/Token/Setting/Drawing updates or Drawing creations occur after release, and no dice roll. Complete fixture Actor/embedded Item, Token, Drawing and encounter JSON equals the snapshot after the external change. All ammunition remains 20, crew actions remain unused and no field is created. |
| Earlier handling and external writes | Three early windows have no resolver gameplay write before injection. The other nine each retain exactly one derived handling update. Each window also records its external Setting, Actor or Token update. Overall before/after equality is therefore false; only the post-injection request window is unchanged. |
| Four healthy linked controls | Same-type, mixed aimed-first, no-solution unaimed-first and all-dropped volleys complete, spending both ammunition values to 19 with one shared crew action. Actual unforced dice use disclosed modifier +30. The no-solution report precedes the aimed report in its control. The dropped group creates two fields without dice. |
| Unlinked synthetic Actor | A new unlinked Token fires through its synthetic Actor UUID with a real handling refresh. Synthetic HC becomes 4 and ammunition 19 while the base Actor stays HC 3/ammunition 20. Owner reload retains the complete message status, synthetic HC 4 and ammunition 19. This checks the native ActorDelta identity path independently of ordinary Actor mocks. |
| Final owner reload | The last dropped control's complete message status, ammunition 19 on both weapons and two fields survive reload. Report text is not separately checked in this observation. |

The final run has zero page errors. Both clients' original Actor JSON, encounter,
viewed/active scene and pause state match their baselines; probe Actor, scene and
global absence is asserted. The awaited cleanup routine also deletes its messages
and restores/removes trace hooks and temporary dice/UUID wrappers; these latter
identities/absences are not separately asserted afterward. No campaign data,
reference material or raw runtime artifacts enter Git.

The old raw record SHA-256 is
`89830f4f8778426c53423be24c55eb2b5c4741a481b1d7d83eab347a7e8d9955`;
the final raw record SHA-256 is
`c50c7011251afb8ccfeb5636e806f3dc9b75ca76694054cd56b137a2285871bc`.

## Probe corrections and remaining boundaries

`live-action-native-5299ba3-before-token-association-fix.json` retains an incomplete
baseline setup. Returned Token creation order differed from input order, assigning
the target Actor's Token to the source variable. The explicit readiness assertion
timed out before requests; both clients' original baselines were restored. The
new harness selects created Tokens by Actor ID. The same discovered fixture cause
is clarified in the preceding [attack evidence](attack-admission-verification.md).
No gameplay source change was needed for this fixture correction.

Native tests cover actual owner requests and the listed external changes. Primary
GM loss, requester deletion, canonical replacements, fallback ordering and the
full checkpoint combinations remain adapter-attributed. No real GM handoff,
server write exclusion, complete input revision/read set, mid-volley stop,
interrupted persistence, rollback, private delivery or human/AT result is inferred.
Changes after the first effect can still race with writes. P2 and all complete
source contracts remain open; inventory/mapping counts stay unchanged.
