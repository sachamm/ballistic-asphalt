# Experimental replay envelope

This defines admission for the existing P0 experiment, not a
production command/recovery format or completed P2 contract. It preserves the
current version-one, unverified legacy representation and adds no runtime hook.
Unknown metadata must stop inspection/replay/save without rewriting the record.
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
