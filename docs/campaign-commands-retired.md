# Campaign command modules: retired

Sacha decided on 2026-12-25 to retire the paused campaign command modules
(issue #35). They were built for an earlier journal-and-replay design that the
system plan no longer intends to build. Nothing in play wrote through them;
the only part a user could reach was a read-only "Campaign record review"
entry in the system settings.

## What was removed

- The "Campaign record review" settings entry, its window and its template.
- `module/services/campaign-*.mjs`, `module/data-models/campaign-*.mjs` and
  `module/services/paused-store-capture.mjs`.
- Their tests and test fixtures.

Campaign play is unaffected: funds, repairs, purchases and the campaign log
go through the keyed funds ledger and the record sheets as before (see
[architecture](architecture.md)).

## Records a world may already hold

The retired code kept its records as text in flags, never in a typed field:

- `flags.ballistic-asphalt.campaignUserStoreCandidate` and
  `flags.ballistic-asphalt.campaignCommandStoreCandidate` on a GM's User;
- `flags.ballistic-asphalt.campaignCommandRequestCandidate` on some chat
  messages.

Foundry keeps flags it has no code for. A world that holds these records
loads as before, and nothing in the system reads, changes or deletes them, so
no migration is needed. They can no longer be reviewed from the interface. A
GM who wants one can still read it from the User document (for example
`game.user.getFlag("ballistic-asphalt","campaignUserStoreCandidate")` in the
console).

## History

The earlier design, contract and verification notes named
`docs/campaign-*.md` (all but this record) describe the retired code as it was when each was written. They are kept as a
record and are no longer maintained. The removed files are in the Git history
before this change.
