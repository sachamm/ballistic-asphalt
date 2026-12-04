# Vehicle attack admission: recorded verification

The [service contract](attack-admission.md) moves existing complete-volley checks
before derived handling refresh and rebuilds the volley afterward. This preserves
existing alpha semantics; it adds no combat rule or source-conformance credit.

## Source and archive

Source `5299ba36ef055eefdc20f99f6ffd137bbf36fe2d` has a byte-verified 97-file
internal install on Foundry 14.370, Node 24.22.3 and Chromium 159.0.8154.6 in
the reserved task runtime. The system ZIP SHA-256 is
`92cb186e46f8298ba96f65e5806687e7ded36173ca452c0001031174880b3e41`.
The matching-source ZIP SHA-256 is
`472101be1e4022f759850cab306637cade41686de4d6bcc0b0a680010ce22461`.

Twenty-eight new adapter checks bring the full suite to 1,040 passing tests.
Eighteen initially invalid cases cover selection, crew, mount, resources, formula,
target, arc, wall, tire, numeric inputs, late linked members and dropped geometry.
Ten controls cover valid and refresh-hook behavior, including legacy links,
over-range fired misses, blocked automatic expenditure and changed aiming inputs.
Running these tests against the old service produces eighteen failures and ten
passes. The retained `attack-admission-before-tests.txt` records that comparison.

Independent engineering and motion/oracle reviewers compared the extracted checks
to the original source after indentation normalization and found identical logic.
They approved the bounded service change. Required source, installed-core and
external prose checks pass. These adapter expectations characterize existing alpha
behavior rather than independently establish rulebook outcomes.

## Actual requests and persistence

`attack-admission-native-before-6511619-results.json` records the old exact archive:
an owner request selecting a missing weapon fails without dice but updates derived
handling on the vehicle. The isolated fixture starts with equipment handling -1,
HC 3 and handling 3; the unwanted update produces 0, 4 and 4 respectively.
Its completed measurement records reproduction of a bug, not correct behavior.

`attack-admission-native-after-5299ba3-results.json` records the corrected archive.
It compares all 97 installed files to the source-identified archive and reloads
both clients with HTTP cache disabled before testing, rejecting a controlling
service worker. Normal cache behavior is then restored.
The final raw record SHA-256 is
`f547199c3e515f081a5a8e4bb672cf6857ba1d8002a9c4ff1b2181632b0a0e32`;
the old reproduction record is
`512ba9eac426a2f89e07370e7d66ae39e9be6884cfc0c96e3495b8bc5309e766`.

| Window | Observation |
| --- | --- |
| Twelve initial rejections | GM and owner each request missing weapon, empty weapon, modifier 31, rear-mounted weapon aimed forward, a link with an empty later member and dropped fire with an invalid source Token. Each reports the intended rejection, attempts zero measured Actor/Item/Token/Setting/Drawing writes or Drawing creations, rolls no dice and preserves full fixture Actor/embedded Item, Token, Drawing and encounter JSON. |
| Three admitted controls | Owner same-type link, GM mixed link with no automatic crossing and owner all-dropped link complete. Both weapons spend one shot and share one crew action. Handling refresh occurs. Aimed fire uses actual unforced dice with a disclosed +30 modifier; the mixed second shot spends ammunition without a target; the dropped group creates two Drawings without dice or aimed-only input validation. |
| Resource change during refresh | A hook empties the second weapon after the derived handling update. Rebuilt admission fails before any firing roll, first-weapon expenditure, crew action or damage queue entry. The handling write and injected Item write remain visible; this is not a zero-write or rollback guarantee. |
| Geometry change during refresh | A hook moves the target after refresh. The rebuilt automatic solution has no crossing and spends without a second attack roll; the aimed weapon still fires. The earlier automatic solution is not reused. |
| Aiming change during refresh | A hook changes the crew computer value to 3. Both same-type aimed reports use that later value. |
| Owner reload | The final message's complete status, both ammunition values of 19, HC 4 and computer value 3 survive owner reload. Report text is not separately retained in this reload observation. |

The final run has zero page errors. Both clients recover their original Actor
JSON, encounter, viewed and active scene and pause state. Probe Actor, scene and
global absence is asserted. The awaited cleanup routine also deletes its messages
and removes or restores trace hooks and temporary update/dice wrappers; their
absence or identity is not separately asserted afterward. All raw artifacts and
fixtures stay outside Git and campaign data.

## Failed probe and limits

`attack-admission-native-5299ba3-before-token-diagnostic.json` retains the first
incomplete run: several guards and the valid control encountered incorrect Token
actor association, and core emitted a notification page error. A diagnostic rerun
passed and is retained separately as `attack-admission-native-5299ba3-token-diagnostic-success.json`.
The final harness explicitly checks Token actor identity/permission on both
clients and verifies each intended rejection reason. Subsequent admission testing
identified the fixture cause: returned Token creation order was assumed to match
input order, pairing the target Actor's Token with the source UUID. The first
run's retained Token source confirms this mismatch; the accepted final record
has correct associations. The later harness selects created Tokens by Actor ID.
No gameplay source was changed to repair the fixture; the first run alone does not establish the
modifier or arc cases. All three runs restore both original client baselines.

Native checks do not repeat every adapter case or independently establish game
rules. Stable initially invalid requests are the measured zero-write boundary.
Refresh can admit concurrent changes; full phase/ownership/read-set validation,
mid-volley fencing, atomic effects, crash recovery and private delivery remain
unresolved. This slice does not close P2, a Classic contract, human/AT validation
or any full-plan acceptance gate.
