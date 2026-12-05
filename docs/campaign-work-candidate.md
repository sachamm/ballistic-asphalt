# Declared campaign work register: candidate boundary

This prepares a paused public history register for the Mechanic stage candidate.
It adds no work authentication, payroll, active campaign command or recovery
barrier. The [paused resource snapshot](campaign-state-verification.md) and
[stage contract](contracts/mechanic-stage-settlement.md) remain separate.

## Proposed record

Use an explicit world/namespace/Actor binding, a declared calendar ID, safe
diagnostic revision, public mode, paused status and a bounded array of work
records. Each record retains its ID, issuer ID, character, from-level, years,
site/work/completion/accounting labels and an interval in that same calendar.
The explicit row kind is `mechanic-stage-claim`; other work types are not inferred.
Issuer metadata is not proof of a GM decision; trusted registry selection and
authenticated registration remain service obligations.

The interval is an ordered pair of safe nonnegative integer markers, `[start,end)`
with start strictly before end. It identifies actual chronology under the
declared calendar, not a universal day/month/year unit. It does not derive the
attested years or income. Adjacent intervals may meet at an endpoint; overlapping
intervals for this character/calendar require review. Cross-calendar comparisons
must not be invented. The GM/history service must establish actual interval and
stage facts before a settlement can rely on them.

Retain admitted historical labels such as prior/partial/uncertain payment and
non-current stages instead of treating them as eligible or rewriting them.
Structural storage is not source legality. The Mechanic planner still checks
current stage, exact years, workplace, full-time completion and unsettled income,
level award and net-income accounting.
Refusing an overlapping or incomplete claim does not assert that work earned no
wages. Other training/employment types need their own reviewed contracts.

## Registration and preservation

A matching repeat of an existing ID with identical declared content returns
the retained register unchanged, even with a stale numeric expected revision or
at capacity/revision limits. Validate the whole register, incoming record and
expected context first; malformed revision/context never bypasses admission.
Reusing that ID for different content refuses.
A new ID cannot conceal overlap with retained work. A new insertion must match
the expected diagnostic revision, remain within the bounded history capacity,
and increment revision without unsafe arithmetic. Capacity is 128 records. This is local data consistency,
not server compare-and-swap, authenticated idempotency or a cross-writer fence.

There is no deletion, pruning or compaction API. Preserve the whole register;
capacity exhaustion stops rather than discarding history. Canonical serialization
orders records by interval start, end, then ASCII ID and requires exact stored text on decode, refusing
duplicate keys/aliases instead of silently rewriting them. Every field/row is
explicit own data and output is detached/frozen. Unknown formats remain raw for
export/review; no source or campaign migration is implied.

An already-overlapping register fails admission and remains raw for review; no
sorting, dropping or merging repairs it. Paid, incomplete and uncertain retained
claims still block overlaps. Accounting/status changes require a separate future
transition; registration cannot replace a row or supersede it with another ID.

## Next evidence

The prepared fixture establishes one retained `[10,20)` claim at revision 1 for
interval cases, plus explicit retry, reuse, paid-overlap, stale-revision and limit
cases. These are policy expectations, not earned-income rule outcomes.
Then check exact native Journal text round-trip,
both-client reload and unchanged original-world state. This can establish the
tested register behavior while preserving the configured public editing boundary;
it cannot authenticate old work, detect erased/unregistered history, make revision
atomic, or establish a durable action ledger. Those remain necessary before
campaign command activation.
