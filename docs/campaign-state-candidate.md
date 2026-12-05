# Public campaign state: candidate boundary

This prepares the next P0/P2 storage experiment. It is not an active campaign
schema, migration or command path. Current Actor fields remain authoritative for
the existing alpha. The new settlement planners need an independently identified,
exact resource snapshot and trusted history before they can replace that path.

## Proposed record and authority

Use a version-one JSON text record in a GM-controlled JournalEntry flag, with
explicit public-information mode. All participants may receive every field.
Journal ownership controls editing, not confidentiality. Private campaign data
is outside this candidate. An owner-editable Actor link or claimed requester ID
cannot select an authoritative store without trusted registry/binding checks.

The candidate is deliberately **paused only**. It has no action ledger, work
history, mutation queue or recovery admission. A well-formed record is not
permission to apply a plan. Revision is a bounded diagnostic value, not an
expected-state predicate or fencing token.

| Field | Candidate meaning / writer / audience |
| --- | --- |
| `version`, `kind`, `definitionVersion` | Explicit envelope/skill-definition identity. Unknown formats stop admission, retaining raw text for export. GM-controlled; public. |
| `binding.worldId`, `binding.namespaceId`, `binding.actorUuid` | Declared world, separately assigned namespace and world-local Actor identity. Must match expected caller context. This is consistency, not authentication or safe cloned-world import. GM-controlled; public. |
| `rules` | Exact supported legacy-alpha metadata, explicitly unverified. No Classic certification or implicit conversion. GM-controlled; public. |
| `informationMode`, `status`, `revision` | Public mode, paused state and safe nonnegative revision. No automatic opening, retry, leadership or CAS semantics. GM-controlled; public. |
| `resources.fundsDollars` | Canonical bounded exact dollar text; no implicit Number conversion or rounding. Proposed authoritative balance only after future explicit conversion. Public. |
| `resources.general`, `resources.skillPoints` | Whole-count general and per-skill balances. Every known skill appears once, including retained unverified/ineligible old balances for review. No award entitlement inferred. Public. |
| `resources.skills` | Explicit per-skill levels for the fixed candidate definition. No inferred learning/work history or normalization to source-compliant values. Public. |
| `resources.availableMonths`, `resources.prestige`, `resources.clock` | Declared existing balances/context, not completed training or elapsed work. Candidate whole-count/clock domain only. Public. |

All fields are GM-controlled in the proposed store. This declaration must be
tested against actual authenticated non-GM updates; hiding edit controls is
insufficient. Current Actor editing permissions are not changed by this proposal.
The initial candidate has no retention/compaction mechanism: retain the entire
record, and refuse unsupported data rather than dropping fields. A production
journal still needs durable intent/deduplication/receipts and archive policy.

## Data admission and representation

Require closed own-enumerable data fields and dense arrays, without supplied
accessor/coercion/serialization methods. Return detached, deeply frozen records
with fixed root/property and skill ordering. Canonical dollar grammar and bounds
are shared with the reviewed settlement helper. Levels use safe integers from
the model's untrained −1 encoding; other point/month counts are nonnegative safe
integers, prestige signed safe integer, and the retained clock has positive turn
and phase 1–5. These are technical paused-record limits, not source legality or
campaign chronology claims.
This is data admission, not a Proxy or globally modified API sandbox.

Admission/decoding require all five rules fields explicitly; the legacy rules
validator's default filling is not admission for this new envelope. The explicit
creation function constructs a new fixed legacy/public/paused envelope instead.
The complete prepared envelope
fixture fixes kind, definition version, public mode, paused status and revision.
Levels/balances admitted structurally remain unverified: a retained above-cap
Mechanic level or ineligible Running-specific balance is not normalized or
promoted to source legality.

Raw JSON must exactly equal the canonical encoding of the admitted record.
This intentionally refuses duplicate object keys, escaped-key aliases, alternate
numeric spellings, whitespace and different property/skill ordering on load.
Plain JSON parsing alone is insufficient because it silently erases earlier
duplicate values. Noncanonical or unknown stored text stays available unchanged
for export/review; it is not automatically rewritten. Explicit creation/encoding
from admitted data constructs canonical text separately.

Declare all fifteen current skill IDs exactly once, with explicit levels and
point balances. Preserve admitted unverified values; source eligibility and each
operation's caps belong to its rules contract. No inferred default, award,
currency conversion or automatic repair of a free skill is performed. Unknown
definitions/versions, private/ready state and binding mismatches refuse admission.
Decoding malformed/newer raw JSON must leave stored text untouched for review.

## Prepared native experiment

Use disposable public Actor/Journal fixtures only. Verify JSON round-trip through
the actual flag API, GM updates and both-client reload. An authenticated Actor
owner with observer access to the Journal must not gain Journal update authority;
attempt the native update path and inspect unchanged server-delivered state.
Separately demonstrate that an allowed legacy Actor edit does not change the
candidate Journal snapshot. The latter is a storage separation observation, not
proof that current services read the Journal.

Record actual users/roles, ownership, requests/responses where observable, source
and served bytes, callback restoration and original-world cleanup. Keep server
denial evidence distinct from client guards and visible controls. Test unknown
record preservation and exact declared values without claiming privacy, target
atomicity, CAS, work-history authentication or a production recovery barrier.

Before activation, the plan still requires a trusted world registry/namespace,
explicit preservation/conversion of legacy characters, complete financial and
skill writers/readers, actual-interval/payment history, authenticated versioned
intent, single supported resolver/queue, durable uncertainty, quiescence and
reconciliation, archival and accessible player/GM projections. The initial
paused record supplies none of those workflow guarantees by itself.
