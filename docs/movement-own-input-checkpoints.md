# Own movement-planner input checkpoints

After awaited participant gathering, ordinary movement captures one synchronous
frame of the vehicle values already consumed by the pure planner: speed, body,
normalized local turn state, conditions, ordered full Item `toObject()` data,
driver-available and driver-busy booleans, and wheel-disabled eligibility.
The same frame supplies the planner snapshot and a separate closed expected copy
in the adapter context. Normalized snapshot fields and pure formulas are unchanged.

Current own rules graphs and these values are rechecked after gathering and at
the existing ordinary Move/Preview consumption checkpoints, after source geometry
and participant checks. A mismatch asks for a fresh preview before initial
handling refresh, final movement-budget persistence or Preview drawing. Expected
values are not refreshed by verification. Acknowledged changes before a new
capture, including changes during handling refresh, can enter a fresh final plan.
The final prepared local state still supplies the Move replacement base.

Whole normalized local and whole Item data make this conservative: an item name, note,
metadata/statistics change or item order change can reject even when the planner
would calculate the same outcome. Actor notes are outside this frame. Driver
identity/skill, tire health and handling values can change without rejection when
the captured eligibility booleans and other admitted values remain equal. This
does not certify those inputs for subsequent control checks.
Existing phase normalization can also mask changes to reset fields from an older
phase. These checks compare normalized inputs, not raw Actor revisions.

## Working-data admission

The snapshot copier accepts ordinary or null-prototype records with own enumerable
data properties, ordinary dense arrays, and null/undefined/string/boolean/number
leaves. Undefined, nonfinite numbers and signed zero retain their distinctions;
they are not converted through JSON. Object key order is irrelevant; own-key
presence and array order/length are significant. Literal `__proto__`, `constructor`,
`equals` and `toJSON` keys are data, with safe own-property definition and no
delegated equality/serialization methods. Repeated acyclic values are copied
independently, with no source alias retained.

Accessors, functions, symbols, bigints, nonenumerable or symbol-keyed record data,
Dates/custom prototypes, sparse/extended arrays and cycles stop movement with an
unsupported-data error. Both operands are validated/copied before comparison or
identity shortcuts. This is exact structural working-data admission, not numeric
rule validation, a persistence codec, a proxy sandbox or historical-data
certification. It does not rewrite, sanitize or migrate unsupported loaded values.

Raw local data is admitted before phase normalization. Move skips its unused
older local capture, so that capture cannot invoke an accessor introduced during
refresh. Normal Foundry APIs and Item `toObject()` remain upstream read boundaries;
descriptor-only copying does not certify their internal handling of arbitrary
extension data or raw stored representations.

The Item DTO adapter has a narrow Foundry 14 compatibility exception. Native
`toObject()` adds nonenumerable configurable accessors alongside canonical source
data. Only reserved aliases at their exact Item/embedded ActiveEffect paths are
omitted: flags `exportSource`, effect `changes`, change `mode`, and duration
`seconds`, `rounds`, `turns`, `combat`, `startTime`, `startRound`, `startTurn`.
Each requires its native getter/setter descriptor shape and corresponding own
data fields in `_stats.exportSource`, `system.changes`, change `type`, duration
`value`/`units`, or effect `start`. Nullable start is admitted only for the three
start aliases. All canonical fields are copied and compared normally. No getter
or setter is invoked, and the source DTO is not changed. This recognizes a
reserved structural shape; it does not authenticate callback provenance or
certify ActiveEffect execution. Other accessors remain unsupported. Raw local
state and conditions use the strict generic copier without this exception.

## Evidence boundaries

See the [identified archive and recorded checks](movement-own-input-verification.md)
for source, native compatibility, fresh-input, regression and measurement evidence.

Queued post-capture changes are exercised by focused in-memory adapters. They
are not acknowledged native server writes. An update acknowledged while a later
participant lookup is held occurs before this own frame is captured and must be
treated as fresh input, not a post-capture rejection. Native fresh-capture controls,
normal regressions and fresh archive-bound measurements are separate evidence.

The checks do not detect change-and-revert histories or protect mutation after
the last checkpoint/during the Actor update. Obstacles, hazards, wider scene/native
constraints, complete control-check dependencies, durable revisions, atomicity,
recovery, privacy and source conformance remain open. Gather/draw exports remain
lower stages; their custom consumers need their own post-await admission.
