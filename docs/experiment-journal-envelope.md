# Experimental replay envelope

This defines admission for the existing P0 experiment, not a
production command/recovery format or completed P2 contract. It preserves the
current version-one, unverified legacy representation and adds no runtime hook.
Unknown metadata stops automated admission, replay and saving while preserving
raw data for inspection/export.
Implementation and verification do not constitute production recovery acceptance.

## Version-one envelope

All accepted data first passes the experiment's finite ordinary-JSON encoder.
The journal must have exactly required `status` and `plan`, plus optional string
`reason`. Status is prepared, recovery-required, blocked or complete. This contract
does not define a monotonic transition protocol or require a reason for every
status; those remain separate recovery work.

The plan must have exactly `version`, `id`, `profile`, `effects`, `random`,
`initial` and `result`. Version is one, profile is `legacy-alpha-unverified` and ID
is a nonempty string matching the caller's requested identity. No trimming or
automatic profile/version conversion occurs. `initial` is a plain JSON dictionary
of target baselines. `effects` and `random` are ordinary dense arrays. Result and
baseline values remain finite ordinary JSON data.

Each effect must have exactly `id`, `target`, `before` and `after`. Effect IDs are
the plan ID plus a colon and zero-based sequence index. Target is a nonempty
string. Its initial baseline must be an own property of the baseline dictionary.
For the first effect on a target, before must equal that baseline; later effects
must start from the preceding after value. Canonical JSON comparison is used.
The memory experiment permits general finite state; the Foundry adapter additionally
restricts each before/after value to its configured scalar field projection.

Generic target/baseline checks establish structure, not UUID validity or target
authorization. Each store remains responsible for allowed targets, field sets,
receipts and write authority.

No additional journal, plan or effect key may be silently ignored, including on
complete or blocked records. Validation precedes terminal-status returns and any
effect-target read/write or status-save attempt. Rejection preserves supplied state and
stored journal text. It is an unsupported-data stop, not automatic migration.

## Constructor and audit-data boundaries

The constructor accepts ID, effects, random transcript, initial baselines and
result. Existing matching version/profile may be supplied when constructing from
a current in-memory fixture; unsupported values or unknown constructor fields
reject. It assigns sequence IDs to supplied effects, including when the constructor
reindexes an unsaved fixture. Supplied input effect IDs must be nonempty strings;
they need not retain their former index. Input effect IDs are optional, but no other effect
metadata is discarded. Persisted plan admission never regenerates IDs.

The random transcript remains opaque finite JSON audit data in this prototype;
replay does not use it to generate new randomness. Full named-randomness/domain
and transcript-version contracts remain open. Additional untouched baseline targets
are retained fixture data, not a verified complete asynchronous read set. Unknown
keys inside these state/audit payloads are data; executable instructions are not
interpreted from them. This distinction does not certify a production payload schema.

The contract adds no requester/permission binding, effect authorization, semantic
rule validation, receipt authenticity, conflict fencing, durable uncertainty,
handoff, archival or private-store guarantee. The native stale-write and batch
findings still apply. It must not promote the prototype into gameplay runtime.

## Required verification

Exercise unknown and missing fields at every envelope level, supported version/
profile/identity, effect ordering/continuity and own-baseline membership. A custom
store must not bypass admission merely by returning a complete or blocked journal.
Test both raw-load and save rejection without target/status writes and preserve
the original text for export. Retain existing valid replay/failure cases and test
the identified modules through transient native imports before integration.

## Recorded verification

Implementation commit `2179c8889e052c6c6bf544115be6dac3dd314bb7` shares one
`validateReplayJournal` guard between generic replay and the Foundry adapter.
The adapter retains its configured scalar-field restrictions and immutable-plan
comparison. Generic validation runs before all four status branches. Constructor
validation retains matching context and explicit unsaved reindexing without
discarding unknown metadata or accepting invalid supplied IDs.

The initial `journal-envelope-before-tests.txt` records 23 failures among 27
selected checks before the implementation. The final suite adds 30 generic
envelope checks and six Foundry save/load/replay checks, including supported
terminal records and retained opaque audit/baseline data. All 902 automated tests
pass, along with required source and external-prose checks. Independent review
approved the specification clarifications and implementation. These are metadata
and adapter checks, not rules conformance or an implemented-procedure count.

`journal-envelope-live-2179c88-results.json` records the completed native probe:
Foundry 14.370, Node 24.22.3 and Chromium 159.0.8154.6, separate GM/owner clients
in disposable `ba-p0-lab`. The exact 95-file installed runtime remains `7facba6`.
The two experiment modules are read from the identified Git commit and loaded
through transient browser data URLs; only the store's relative import specifier
is redirected to the pinned replay module. No installed file or automatic runtime
registration is added. Original and loaded hashes remain in the raw record:

| Committed module | SHA-256 |
| --- | --- |
| `experiments/architecture/effect-replay.mjs` | `412b5c95b64ecd64fab718c23f6b77fe9b4785dc75206f336d12da14bd5a56a2` |
| `experiments/architecture/foundry-receipt-store.mjs` | `09eac0d69aeb080783bdb4d48a71ccf0126d27dde8fb3e28fe6a87b7f469afd7` |

Sixteen variants run against empty and healthy journals: 32 cases, each testing
save rejection, raw-load rejection and replay rejection, for 96 rejecting calls.
They cover unknown envelope fields, missing values, identity/baseline/continuity,
all four status paths, reason type and future version/profile. Every measured
window has zero configured effect-target resolver calls, zero local Actor/Item/
Token/Setting/Journal update attempts and no dice. Full probe Actor/Journal JSON
is unchanged and unsupported raw text is preserved. Direct fixture text injection
and restoration happen outside these windows.

These native cases exercise Foundry-store admission. The generic custom-store
bypass and all-status branches are separately checked by unit tests; native
Foundry rejection alone is not proof of a custom store's behavior.

The healthy control still performs three measured updates: prepared Journal,
one Actor scalar plus receipt, and complete Journal. Health changes three to two,
one receipt remains and owner reload retains the exact healthy journal text and
measured state. There are no captured page errors. Both clients' original Actor
JSON, encounter, viewed/active scene and pause state match after probe deletion;
temporary callbacks and the probe global are removed. All cleanup flags pass.

This verifies the declared experimental envelope only. Complete randomness and
command schemas, target authorization, receipt authenticity, monotonic/durable
status rules, writer barriers, recovery handoff, migration/archive, private
storage and full-plan acceptance remain open. No runtime promotion, procedure
mapping, release or compatibility claim follows.
