# Vehicle attack admission before handling refresh

The alpha previously refreshed derived handling before checking the complete
requested volley. An initially invalid weapon, target, resource or firing input
could therefore change handling even though the attack failed without rolling.
This increment moves the existing read-only volley admission ahead of that write.
It adds no new combat formula, eligibility rule, roll or source-conformance claim.

`prepareAttackVolley` privately resolves the selected weapon or explicit/legacy
link, crew, energy, aiming and any fixed-line automatic solutions. Its existing
`validateOnly` paths return before document, Drawing, encounter or dice effects.
The service discards this first result. After the asynchronous handling refresh,
it prepares the entire volley again and uses only that later result for execution.
It must not retain an earlier linked-member list, aiming scalar or automatic plan.

Valid alpha behavior remains characterized separately: admitted single/same-type/
legacy/mixed/dropped volleys keep their rolls, ammunition/power, shared crew action
and queued or field outcomes. An over-range aimed shot remains a fired miss;
an unaimed shot with no crossing or a modeled blocked line remains admitted
expenditure. Dropped-only groups do not acquire aimed-only target/modifier inputs.
These descriptions preserve existing alpha behavior, not independent source truth.

The zero-mutation boundary is initially invalid admission in a stable fixture.
Inputs can change during refresh; a later rejection may follow that derived write
and the intervening writer's own changes. Rebuilding afterward protects against
using the earlier plan, but supplies no general asynchronous read-set, phase,
ownership, mid-volley, transaction, fencing or recovery guarantee. Other command
paths remain outside this change. Source contracts and P2 gates remain open.

Verification must retain initial full-state/attempt/dice rejection windows, legal
characterizations and refresh-hook cases that change ammunition, aiming or fixed
line geometry. Test actual archive requests from GM/owner clients, persistence
and clean restoration separately from mocked adapters. Do not count this ordering
correction as a newly verified Classic procedure or a privacy/recovery capability.
