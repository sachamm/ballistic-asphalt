# Ruleset selection and legacy admission

## Choosing an edition

The world setting `ballistic-asphalt.ruleset` selects the mechanics used for
construction and new encounters. Both editions use a one-second turn.

| World value | Edition | Phases per turn | Vehicle ignition |
| --- | --- | ---: | --- |
| `deluxe-1985` (default) | Original (Deluxe 1985) | 10 | Flat check by default, optional cumulative table |
| `classic-2014` | Classic (2014) | 5 | Cumulative procedure |

An unset world starts with Deluxe. The hidden `rulesetConfigured` flag starts
false and records an explicit selection. It does not select the edition.
`deluxeFireTable` starts false and is exposed for Deluxe only. It is read at
turn end and has its own setting, outside the encounter snapshot. Choose it
before play to keep the procedure consistent throughout the encounter.

End the encounter before changing editions. During play the setting hooks
reject creation of the ruleset setting, a change of edition or an invalid
selection. Deletion is checked as a return to the default, so it cannot
switch an active Classic encounter to Deluxe. A same-edition update can pass
the hook. The explicit `applyWorldRuleset` helper rejects any active encounter.
These guards cover the edition key alone.

The active GM chooses in the Rules edition window (`RulesetSetup`). It opens on
ready while `rulesetConfigured` is false, and later from the system settings.
Before a change it lists the vehicles, characters and changed counters the other
edition would touch: options it does not have, figures a recalculation would
alter, and saved phase counters, whose numbers stay and then count at the new
length of a turn. The list only reads; the switch writes the two settings and no
record. A running encounter closes the choice. An encounter saved without an
edition is named to the GM on ready, since it follows the world's.

The selected edition supplies the base publication. Allowing extra books
expands the catalogue without changing the clock. Changing editions does
not convert installed equipment or certify a design. Check the design and
its sources again before using it under the new rules.

## Saved records

The existing alpha preserves a mix of partially implemented mechanics and explicit
numeric-completion rulings. It is not a certified Classic profile. Additive
`system.rules` metadata on the four document models now distinguishes that state:

| Field | Supported alpha value | Meaning |
| --- | --- | --- |
| `schemaVersion` | `1` | First explicit metadata contract. |
| `profileId` | `legacy-alpha` | Preserved alpha semantics, separate from the future checked Classic profile. |
| `profileVersion` | `1` | Supported legacy semantic version. |
| `conformance` | `unverified` | Preservation does not establish source conformance. |
| `equipmentVersion` | `0` | Existing installed values; no preset-version upgrade is inferred. |

The separate [Classic source manifest](classic-source-manifest.json) is a source
audit candidate only. Its authenticated errata identifiers and checked locators
do not authorize `classic-2014` as a document `profileId` or convert legacy data.

Missing historical metadata is admitted only as this unverified legacy state.
Native model initialization adds the metadata without recalculating armor, health,
ammunition, prices or installed equipment. Metadata uses a raw AnyField so present
malformed values and newer keys survive normalization and can be exported/reviewed.
Its `RawRulesField` subclass delegates supported legacy object patches to Foundry's
native ObjectField merge, retaining existing empty/partial object semantics.
Object patches against unsupported saved metadata stop without changing it:
merging opaque values could discard context or reinterpret literal dotted keys
and operators. Preserve/export it before an explicit whole-value replacement.
An explicit ForcedReplacement remains a whole-value replacement, not a certified
conversion; no automatic profile conversion is exposed by the application.
Only missing metadata receives the initial legacy context. Existing empty/partial
supported objects retain their declared legacy-default admission. Null, arrays,
strings, numbers and booleans reject rather than being silently cleaned to legacy.
Unknown schema, profile,
equipment or metadata fields reject before gameplay writes. A claimed certified
status also rejects. No conversion into `classic-2014` is exposed yet.

New encounters save the world selection in `state.rules.ruleset` alongside
the legacy context, empty `options` and `informationMode: public`. A stored
edition takes precedence in `activeRuleset`. Unknown nonempty identifiers
reject, as do private encounter contexts. For older encounters without an
edition, gameplay supplies the world selection (Original if unset) to
phase arithmetic and rollover on the working snapshot. Saving preserves
the missing edition and leaves pending stamps on their existing scale.
Standalone `validateEncounterRules` defaults the missing edition to Deluxe. Missing
metadata cannot identify the original clock. Review pending work with the
GM before restarting. No phase stamps are automatically converted or replayed.

New chat requests carry command version 1; unsupported versions reject before
gameplay. Historical versionless alpha requests retain their legacy admission.
Encounter start checks participants, embedded equipment, assigned crew and their
personal equipment before starting document updates. Active commands and previews
check supported context before proceeding. This is compatibility admission, not
a complete asynchronous read-set fingerprint, revision protocol or recovery journal.

Admission also covers additional targets/helpers, transfer destinations and
selected stored-part metadata, plus characters whose pending operations or timed
effects would be reset/advanced globally. An unsupported pending historical
operation can therefore block starting/advancing until the GM reviews it; it is
never cleared merely to make a new encounter start successfully.

Sheets label legacy records as unverified public-information play. An unsupported
record's controls are disabled, and its metadata remains available in Foundry's
document export for GM review. The sheet can close without submitting that record.
This is a conservative stop/export boundary, not a migration or rollback tool.

Earlier ObjectField storage preserved future-version objects but coerced present
malformed nonobjects into a supported legacy value. The raw field corrects future
loading and updates. It cannot recover the original value if older code already
coerced and saved it; retain backups/exports for any explicit historical review.

## Actual verification

Installed Foundry 14.370 validates and round-trips all four models. A future
schema/version object with an unknown nested field survives normalization unchanged.
In the disposable live world, an existing car retained front armor 20, power 250
and ammunition 20 across loading the additive schema. Ending/restarting the test
encounter saved the explicit context and a version-1 request completed normally.
An injury request against a schema-2 probe failed without changing its health of 2;
its unknown nested metadata survived, its sheet was disabled and it closed safely.
These observations cover these records and paths, not the full P2 migration matrix.

The later [raw-metadata verification](rules-metadata-verification.md) covers the
identified correction archive, malformed shapes, rejected opaque object patches,
safe sheet closing and selected owner reconnect data. It retains the earlier
future-object evidence as historical, without extending that original probe.
