# Recorded departure mass contract

This bounded contract extends `collision.mass-modifier`; it adds no procedure
denominator unit or certified Classic profile. Original Classic PDF page 19,
SHA-256 `6e0944095a32dfda01e78759e8be63aa3f8242e0b7ef2e596cc1c55b65daec0f`,
defines trip-start weight and retaining its damage modifier as ammunition is
expended. An independent source reviewer checked that reading before implementation.
The existing checked mass bands remain authoritative for the selected calculation.

## Source facts and operational decisions

The source does not equate an encounter with a trip or define every major cargo
or crew change. Explicit GM recording/replacement, positive whole-pound admission
and record versioning are application policies. They do not certify the GM's mass
assessment. Construction's full-magazine design estimate is separate from a
confirmed departure mass, especially when starting with partial ammunition.

The [construction-precision reconciliation](https://github.com/sachamm/ballistic-asphalt/blob/830a5f6fe99baa59805e8cff8e02f950043f93ba/docs/mass-precision-audit.md) retains the
page-52 nearest-whole instruction under Modifying Vehicles and its unresolved
scope/stage/tie questions. The positive integer recording guard does not settle
those source questions. Legacy design fallback receives the construction helper's
rounded aggregate weight; its performance calculation uses the pre-round total.
These existing alpha choices are not source-precision approval.

An authenticated GM may record a new departure mass between encounters, provided
no maneuver/crash is pending for that vehicle. The command validates supported
Actor rules and any existing trip metadata first. A positive safe-integer mass
produces a version-one record with a bounded nonempty ID and complete supported
rules context. DM is derived, never an independent user choice. Recording spends
no game resource or random input. Its single Actor update replaces only the
current record; the command report identifies the recorded mass and derived DM.
The record and reports are public-information data. GM-only entry controls who
can request the change; it does not provide confidentiality.

The record lasts across encounters and ammunition/cargo changes until the GM
explicitly records another departure. That treatment of major load changes is
the application's declared boundary, rather than a universal source exemption.
Duplicating or importing a vehicle retains its recorded data; it does not create
a new trip. The GM must record a new departure when appropriate. The ID is a
reference label, not proof of origin, authority, uniqueness or resolver fencing.

## Admission and preservation

Absent metadata or the exact empty default object retains the qualified legacy
design-weight calculation. The new record requires every field and complete
context; an incomplete context cannot become valid through default merging.
Present malformed data, unknown fields/versions, invalid mass or mismatched rules
must stop the affected action before dice or gameplay writes. Preserve/export
unsupported records for GM review; never silently fall back or discard fields.
The raw metadata field must retain unknown values through model round trips.

Ordinary vehicle collisions resolve both participants' admitted masses before
impact dice, damage or derived handling writes. Recorded and legacy participants
may meet; each uses its own stated mass source. Unsupported temporary-speed
domains still stop explicitly. Read-only design validation still applies to both
participants before dice. Recorded mass does not change construction, performance,
load limits, physical geometry or old damage/rolls, and encounter startup does not
manufacture or replace a trip record.

This first increment covers ordinary collisions. The existing vault consumer is
on page 18; page 16 instead covers height-based falls. Vault queue association,
versioned captured mass, legacy-queue preservation and admission before movement/
tire rolls require a separate increment. Its landing formula, speed basis,
facing and complete procedure remain unverified. No old queue is rewritten here.

## Independently checked examples

The source reviewer checked the printed bands and derived extensions already
represented in `tests/fixtures/classic-2014-collision.mjs`. A selected new case
records 4,001 pounds (DM one). Later ammunition use or a current estimate of
4,000 pounds retains DM one; an explicit new record at 4,000 derives two-thirds.
Those workflow states are original examples, not publisher examples. Zero is
in the printed scalar band but is outside this positive-mass recording contract.

Acceptance checks must cover literal frozen/replaced outcomes, malformed source
and target records with zero dice/writes despite stale equipment, both legacy and
recorded participants, authority, pending-operation and encounter guards, model
round trips and unknown preservation, unchanged construction/performance and
native record/collision/reconnect behavior. Source contract approval does not
establish that those checks have run or that P2 provides durable recovery.
