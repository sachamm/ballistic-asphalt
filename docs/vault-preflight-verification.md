# Legacy vault preflight

Commit `bc89da361ec9b92bb1e455a2c9594064b3ade6ff` moves existing legacy vault
input validation ahead of handling refresh, movement and damage. It introduces no
new vault mass/speed snapshot or formula. The [source audit](rules-sources.md#vault-audit-boundary)
leaves the own-modifier ground assumption and queue-versus-launch speed boundary
unresolved. The alpha's fixed top face, current-speed/current-design calculation,
flight orientation, launch tires and full occupant protection are not certified.

## Engineering regression

Two unsupported-body cases, with one/two inches of flight remaining and stale
equipment handling, previously attempted a handling update before rejection.
Their failures remain in `vault-preflight-before-tests.txt`. The final dispatcher
routes only a pending vault to its resolver before generic refresh. After normal
ownership/profile/encounter/phase admission, the resolver checks token, timing,
allowance, ram-dice input and design-derived modifier before effects. It then
refreshes handling before the same valid movement/damage sequence.

Four new behavioral checks bring the suite to 836 passing tests. Two assert
rejection before any gameplay update attempt or die. Two characterize the existing
valid landing/flight behavior, including ignored ordinary-collision departure
metadata and retained opaque historical queue fields. They are engineering
characterization, not new source oracles. No landing snapshot is retrofitted.
Independent engineering review checked that internal tire/control effects do not
change the cached design-mass/speed inputs. Concurrent external edits remain an
unfenced boundary; this change is not an asynchronous read-set protocol.
Required source, installed-core, external-prose and archive checks pass.

## Identified archive and native checks

The exact 95-file archive and matching source were packaged from the clean commit
above, installed byte for byte with no extra system files, and checked in the
reserved task-only Foundry runtime:

| Artifact | SHA-256 |
| --- | --- |
| `internal-bc89da3.zip` | `5a54e9fcd45bc38f10a25b69f0f88e9dc2bcbd692b2cd22d0525a9b11337c3f5` |
| `internal-bc89da3-source.zip` | `6853bfc1d9c4186c3a59c3823cb958a20aa99b132c80c66617ee4cfff1c111a3` |

`internal-bc89da3-install.json` and
`vault-preflight-live-bc89da3-results.json` record the installation and completed
native run: Foundry 14.370, Node 24.22.3, Chromium 159.0.8154.6, separate GM and
owner identities in disposable world `ba-p0-lab`.

An owner request with one inch remaining and a GM request with two inches
remaining both use real command chat transport. Each unsupported design fails
with zero locally observed Actor/Item/Token update attempts and no dice; probe
Actors, Token and encounter are unchanged. Failed chat receipts are expected and
are outside that zero-gameplay-update statement. Fixture setup/injection and
cleanup likewise are outside the measurement windows.

For a valid synthetic legacy queue, native Space activates Resolve next crash
movement. Its actual one-die result is five. The unchanged alpha calculation uses
the 2,670-pound current design's two-thirds modifier: top armor 20 becomes 17,
the occupant's health three becomes two and Token Y 500 becomes 400 pixels.
The queued continuation is a roll. A separately recorded ordinary-collision mass
of 4,001 pounds remains intact and is not silently applied to this legacy vault.
These observations characterize preserved behavior; they do not validate that
behavior against the complete vault source contract.

Owner reload retains armor, health, Token Y position, departure record, continuation and
completed receipt. The harness asserts no page errors and both clients' original
Actor JSON, encounter, viewed/active scene and pause state restored, with no probe
Actors/scenes left. All final assertions pass. Sheets, markup and layout are
unchanged; no new rendering-matrix, screen-reader or human-round result is claimed.

## Remaining work

The existing vault candidate stays unmapped with a pending complete contract.
All 356 candidate identities, sixteen partial mappings and four typed obligations
remain unchanged. Selecting ground interaction, initial-speed capture, launch and
landing geometry, occupant protections, versioned queue association and admission
before earlier damage/control caller writes needs a separate reviewed contract.
The current resolver fix does not establish zero writes for an entire earlier
command that generates a vault. P2 recovery, private storage, source conformance,
human/AT and complete-plan gates remain open. No public release or version/channel
change occurred.
